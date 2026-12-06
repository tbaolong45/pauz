-- Schema v1 (web app). Mọi thao tác cộng điểm / đổi phút / chốt phiên học đều qua hàm security definer:
-- client chỉ đọc (RLS), không tự ghi điểm. Quy tắc nghiệp vụ: docs/DECISIONS.md.

create schema if not exists private;
grant usage on schema private to authenticated;

-- ===== Thời gian (giờ VN) =====
create function private.today() returns date language sql stable
as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;

create function private.week_start(d date) returns date language sql immutable
as $$ select d - (extract(isodow from d)::int - 1) $$;

-- ===== Hồ sơ =====
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default 'Bạn mới' check (char_length(display_name) between 1 and 40),
  avatar_color text not null default '#6C47FF' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  daily_limit_min int not null default 45 check (daily_limit_min between 5 and 90),
  interests text[] not null default '{}',
  goal text check (char_length(goal) <= 200),
  under16 boolean not null default false,
  parent_consent boolean not null default false,
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(split_part(new.email, '@', 1), ''),
    'Bạn mới'), 40));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ===== Thống kê theo ngày (ví điểm + bình về 0 lúc 00:00 vì mỗi ngày một dòng) =====
create table public.daily_stats (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  wallet int not null default 0,             -- điểm chưa đổi
  points int not null default 0,             -- tổng điểm kiếm trong ngày (streak, xếp hạng)
  quiz_points int not null default 0,        -- phần từ mini training (Top 1 x1.2)
  tank_seconds int not null default 0,       -- bình thời gian, tối đa 2700 (45 phút)
  minutes_converted int not null default 0,  -- tổng phút đã đổi hôm nay (giá bậc thang)
  study_seconds int not null default 0,      -- giây học đã tính điểm (trần 5 giờ)
  scroll_seconds int not null default 0,     -- extension/Android ghi sau
  giveups int not null default 0,
  restored boolean not null default false,
  primary key (user_id, day)
);

create function private.achieved(s public.daily_stats) returns boolean language sql immutable
as $$ select s.points >= 300 or s.restored $$;

create function private.ensure_today(uid uuid) returns void language sql
as $$ insert into public.daily_stats (user_id, day) values (uid, private.today()) on conflict do nothing $$;

create function private.credit(uid uuid, pts int, is_quiz boolean) returns void language sql
as $$
  insert into public.daily_stats (user_id, day, wallet, points, quiz_points)
  values (uid, private.today(), pts, pts, case when is_quiz then pts else 0 end)
  on conflict (user_id, day) do update set
    wallet = daily_stats.wallet + excluded.wallet,
    points = daily_stats.points + excluded.points,
    quiz_points = daily_stats.quiz_points + excluded.quiz_points
$$;

create table public.daily_tasks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  day date not null default private.today(),
  body text not null check (char_length(body) between 1 and 120),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.daily_tasks (user_id, day);

-- ===== Bộ câu hỏi =====
create table public.topics (
  slug text primary key,
  name text not null,
  grp int not null,
  kind text not null check (kind in ('bank', 'math', 'reflex')),
  sort int not null default 0
);

create table public.questions (
  id bigint generated always as identity primary key,
  topic text not null references public.topics on delete cascade,
  level int not null check (level between 1 and 4),
  prompt text not null,
  options jsonb not null,
  answer int not null,
  review text
);
create index on public.questions (topic, level);

-- ===== Mini training =====
create table public.quiz_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  topic text not null,
  combo int not null default 0,
  max_combo int not null default 0,
  correct int not null default 0,
  total_points int not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.quiz_rounds (user_id, created_at desc);

create table public.round_items (
  round_id uuid not null references public.quiz_rounds on delete cascade,
  idx int not null,
  topic text not null,
  level int not null,
  question_id bigint references public.questions on delete set null,
  prompt text not null,
  options jsonb not null,
  answer int not null,
  payload jsonb,
  served_at timestamptz,
  answered_at timestamptz,
  choice int,
  correct boolean,
  points int not null default 0,
  bonus int not null default 0,
  primary key (round_id, idx)
);
create index on public.round_items (question_id);

-- Điểm câu: gốc theo cấp x hệ số tốc độ (<=5s x1.5, <=10s x1.2, <=15s x1.0, quá 15s = 0)
create function private.quiz_points(p_level int, p_elapsed_ms int) returns int language sql immutable
as $$
  select case when p_elapsed_ms > 15000 then 0 else
    round((array[5, 10, 15, 20])[p_level] *
      case when p_elapsed_ms <= 5000 then 1.5 when p_elapsed_ms <= 10000 then 1.2 else 1.0 end)::int end
$$;

create function private.combo_bonus(p_combo int) returns int language sql immutable
as $$ select case p_combo when 3 then 5 when 5 then 10 when 10 then 20 else 0 end $$;

-- Xáo phương án; trả {options, answer}. Phương án phải khác nhau.
create function private.shuffle_options(opts jsonb, ans int) returns jsonb language plpgsql volatile
as $$
declare
  correct jsonb := opts -> ans;
  shuffled jsonb;
begin
  select jsonb_agg(v order by random()) into shuffled from jsonb_array_elements(opts) v;
  return jsonb_build_object('options', shuffled, 'answer',
    (select i - 1 from jsonb_array_elements(shuffled) with ordinality t(v, i) where v = correct limit 1));
end $$;

create function private.rand_int(lo int, hi int) returns int language sql volatile
as $$ select lo + floor(random() * (hi - lo + 1))::int $$;

-- Toán sinh tự động, cấp 1–4 (theo mô tả Chủ đề A trong tài liệu "Phân loại bộ câu hỏi")
create function private.gen_math(p_level int) returns jsonb language plpgsql volatile
as $$
declare
  a int; b int; c int; ans int; q text; d int;
  k int := private.rand_int(1, 3);
  opts int[];
begin
  if p_level = 1 then        -- 35+24, 90−45, 8×7, 120÷4
    a := private.rand_int(10, 99); b := private.rand_int(10, 99);
    if k = 1 then q := a || ' + ' || b; ans := a + b;
    elsif k = 2 then q := greatest(a, b) || ' − ' || least(a, b); ans := greatest(a, b) - least(a, b);
    elsif random() < 0.5 then a := private.rand_int(2, 9); b := private.rand_int(2, 9); q := a || ' × ' || b; ans := a * b;
    else a := private.rand_int(2, 9); b := private.rand_int(2, 15); q := (a * b) || ' ÷ ' || a; ans := b; end if;
  elsif p_level = 2 then     -- 65+78, 200−67, 15×6
    if k = 1 then a := private.rand_int(40, 199); b := private.rand_int(20, 99); q := a || ' + ' || b; ans := a + b;
    elsif k = 2 then a := private.rand_int(100, 500); b := private.rand_int(11, 99); q := a || ' − ' || b; ans := a - b;
    else a := private.rand_int(12, 49); b := private.rand_int(3, 9); q := a || ' × ' || b; ans := a * b; end if;
  elsif p_level = 3 then     -- 45×11, 15% của 160, 25×24
    if k = 1 then a := private.rand_int(12, 99); q := a || ' × 11'; ans := a * 11;
    elsif k = 2 then
      a := (array[5, 10, 15, 20, 25, 30, 40, 50, 75])[private.rand_int(1, 9)];
      b := 20 * private.rand_int(2, 20);
      q := a || '% của ' || b; ans := a * b / 100;
    else a := 4 * private.rand_int(3, 12); q := '25 × ' || a; ans := 25 * a; end if;
  else                       -- 36×25+45, 19×19
    if k = 3 then a := private.rand_int(11, 25); q := a || ' × ' || a; ans := a * a;
    else
      a := private.rand_int(12, 36); b := private.rand_int(11, 25); c := private.rand_int(10, 99);
      if k = 1 then q := a || ' × ' || b || ' + ' || c; ans := a * b + c;
      else q := a || ' × ' || b || ' − ' || c; ans := a * b - c; end if;
    end if;
  end if;

  -- phương án nhiễu gần đáp án (±1..±n, hoặc lệch 10)
  opts := array[ans];
  while cardinality(opts) < 4 loop
    d := ans + (case when random() < 0.5 then -1 else 1 end)
             * (case when random() < 0.3 then 10 else private.rand_int(1, greatest(4, abs(ans) / 20 + 2)) end);
    if d >= 0 and not d = any(opts) then opts := opts || d; end if;
  end loop;

  return jsonb_build_object('prompt', q || ' = ?', 'payload', null)
    || private.shuffle_options((select jsonb_agg(x::text) from unnest(opts) x), 0);
end $$;

-- "Tay nhanh hơn não": Stroop / Flanker / Go-No-go, hiển thị bằng màu thật ở client
create function private.gen_reflex(p_level int) returns jsonb language plpgsql volatile
as $$
declare
  names text[] := array['ĐỎ', 'XANH', 'VÀNG', 'TÍM'];
  hexes text[] := array['#E11D48', '#2563EB', '#CA8A04', '#7C3AED'];
  t int := private.rand_int(1, 3);
  w int; ink int; ask_ink boolean; ans int;
  center text; side text; n int;
  shape text; color text; go boolean;
begin
  if t = 1 then
    w := private.rand_int(1, 4);
    ink := case when p_level = 1 and random() < 0.5 then w else ((w + private.rand_int(0, 2)) % 4) + 1 end;
    ask_ink := p_level < 3 or random() < 0.5;
    ans := case when ask_ink then ink else w end;
    return jsonb_build_object(
      'prompt', case when ask_ink then 'Chữ này được TÔ màu gì?' else 'Chữ này GHI tên màu gì?' end,
      'payload', jsonb_build_object('type', 'stroop', 'word', names[w], 'color', hexes[ink]))
      || private.shuffle_options(to_jsonb(names), ans - 1);
  elsif t = 2 then
    center := case when random() < 0.5 then '←' else '→' end;
    side := case when p_level = 1 or random() < 0.3 then center when center = '←' then '→' else '←' end;
    n := case when p_level <= 2 then 2 when p_level = 3 then 3 else 4 end;
    return jsonb_build_object(
      'prompt', 'Mũi tên Ở GIỮA chỉ hướng nào?',
      'payload', jsonb_build_object('type', 'flanker', 'arrows', repeat(side, n) || center || repeat(side, n)),
      'options', '["Trái", "Phải"]'::jsonb,
      'answer', case when center = '←' then 0 else 1 end);
  else
    if random() < 0.5 then shape := 'circle'; color := 'blue';
    elsif p_level >= 3 then  -- cấp cao: mồi nhử gần giống (tròn đỏ, vuông xanh)
      if random() < 0.5 then shape := 'circle'; color := 'red'; else shape := 'square'; color := 'blue'; end if;
    else
      shape := (array['square', 'triangle'])[private.rand_int(1, 2)]; color := 'red';
    end if;
    go := shape = 'circle' and color = 'blue';
    return jsonb_build_object(
      'prompt', 'Chỉ BẤM khi thấy hình TRÒN màu XANH',
      'payload', jsonb_build_object('type', 'gonogo', 'shape', shape,
        'color', case when color = 'blue' then '#2563EB' else '#E11D48' end),
      'options', '["Bấm", "Không bấm"]'::jsonb,
      'answer', case when go then 0 else 1 end);
  end if;
end $$;

-- ===== Nhóm =====
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null unique references public.profiles on delete cascade, -- mỗi người 1 nhóm
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- ===== Study room =====
create table public.study_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  code text not null unique,
  created_by uuid references public.profiles on delete set null,
  session_start timestamptz,
  session_minutes int,
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.study_rooms on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index on public.room_members (user_id);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  room_id uuid references public.study_rooms on delete set null,
  planned_min int not null check (planned_min in (15, 25, 35, 45)),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  completed boolean,
  points int,
  group_bonus boolean not null default false
);
create unique index on public.study_sessions (user_id) where ended_at is null;  -- 1 phiên mở / người
create index on public.study_sessions (room_id, started_at);

-- ===== Chat (nhóm và phòng học) =====
create table public.messages (
  id bigint generated always as identity primary key,
  group_id uuid references public.groups on delete cascade,
  room_id uuid references public.study_rooms on delete cascade,
  user_id uuid default auth.uid() references public.profiles on delete set null,
  kind text not null default 'text' check (kind in ('text', 'system')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(group_id, room_id) = 1)
);
create index on public.messages (group_id, id);
create index on public.messages (room_id, id);

create table public.message_reactions (
  message_id bigint not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('heart', 'flame', 'thumbs', 'party')),
  primary key (message_id, user_id, kind)
);

-- ===== Hàm kiểm tra quyền (dùng trong RLS) =====
create function private.in_group(g uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.group_members where group_id = g and user_id = auth.uid()) $$;

create function private.in_room(r uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.room_members where room_id = r and user_id = auth.uid()) $$;

create function private.shares_space(other uuid) returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_members a join public.group_members b using (group_id)
                 where a.user_id = auth.uid() and b.user_id = other)
      or exists (select 1 from public.room_members a join public.room_members b using (room_id)
                 where a.user_id = auth.uid() and b.user_id = other)
$$;

create function private.can_see_message(m bigint) returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.messages x where x.id = m
    and ((x.group_id is not null and private.in_group(x.group_id)) or (x.room_id is not null and private.in_room(x.room_id))))
$$;

-- ===== RLS =====
alter table public.profiles enable row level security;
alter table public.daily_stats enable row level security;
alter table public.daily_tasks enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;      -- không policy: đáp án không lộ
alter table public.quiz_rounds enable row level security;
alter table public.round_items enable row level security;    -- không policy
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.study_rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.study_sessions enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

create policy "xem hồ sơ mình hoặc bạn cùng nhóm/phòng" on public.profiles for select to authenticated
  using (id = auth.uid() or private.shares_space(id));
create policy "sửa hồ sơ mình" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "xem thống kê mình" on public.daily_stats for select to authenticated using (user_id = auth.uid());

create policy "việc hôm nay của mình" on public.daily_tasks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "ai cũng xem chủ đề" on public.topics for select to authenticated using (true);

create policy "xem lượt chơi của mình" on public.quiz_rounds for select to authenticated using (user_id = auth.uid());

create policy "xem nhóm của mình" on public.groups for select to authenticated using (private.in_group(id));
create policy "xem thành viên nhóm mình" on public.group_members for select to authenticated using (private.in_group(group_id));

create policy "xem phòng của mình" on public.study_rooms for select to authenticated using (private.in_room(id));
create policy "xem thành viên phòng mình" on public.room_members for select to authenticated using (private.in_room(room_id));

create policy "xem phiên học của mình hoặc cùng phòng" on public.study_sessions for select to authenticated
  using (user_id = auth.uid() or (room_id is not null and private.in_room(room_id)));

create policy "đọc tin nhóm/phòng mình" on public.messages for select to authenticated
  using ((group_id is not null and private.in_group(group_id)) or (room_id is not null and private.in_room(room_id)));
create policy "gửi tin vào nhóm/phòng mình" on public.messages for insert to authenticated
  with check (user_id = auth.uid() and kind = 'text'
    and ((group_id is not null and private.in_group(group_id)) or (room_id is not null and private.in_room(room_id))));

create policy "xem cảm xúc" on public.message_reactions for select to authenticated using (private.can_see_message(message_id));
create policy "thả cảm xúc" on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and private.can_see_message(message_id));
create policy "gỡ cảm xúc" on public.message_reactions for delete to authenticated using (user_id = auth.uid());

-- ===== RPC: Mini training =====
create function public.start_round(p_topic text) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  rid uuid;
  levels int[] := array[1, 1, 1, 2, 2, 2, 3, 3, 4, 4];
  pool text[];
  t_slug text; t_kind text;
  q record; g jsonb;
  i int;
begin
  if uid is null then raise exception 'not_authenticated'; end if;

  if p_topic = 'random' then
    select coalesce(array_agg(slug), '{}') into pool from topics
      where slug = any((select interests from profiles where id = uid));
    if cardinality(pool) = 0 then select array_agg(slug) into pool from topics; end if;
  else
    if not exists (select 1 from topics where slug = p_topic) then raise exception 'topic_not_found'; end if;
    pool := array[p_topic];
  end if;

  insert into quiz_rounds (user_id, topic) values (uid, p_topic) returning id into rid;

  for i in 0..9 loop
    t_slug := pool[private.rand_int(1, cardinality(pool))];
    select kind into t_kind from topics where slug = t_slug;

    if t_kind in ('math', 'reflex') then
      g := case t_kind when 'math' then private.gen_math(levels[i + 1]) else private.gen_reflex(levels[i + 1]) end;
      insert into round_items (round_id, idx, topic, level, prompt, options, answer, payload)
      values (rid, i, t_slug, levels[i + 1], g->>'prompt', g->'options', (g->>'answer')::int, g->'payload');
    else
      -- ưu tiên đúng cấp, rồi câu chưa gặp; không lặp trong cùng lượt
      select qs.* into q from questions qs
      where qs.topic = t_slug
        and not exists (select 1 from round_items ri where ri.round_id = rid and ri.question_id = qs.id)
      order by (qs.level <> levels[i + 1]),
               exists (select 1 from round_items ri join quiz_rounds r on r.id = ri.round_id
                       where r.user_id = uid and ri.question_id = qs.id),
               random()
      limit 1;
      if not found then raise exception 'topic_empty'; end if;
      g := private.shuffle_options(q.options, q.answer);
      insert into round_items (round_id, idx, topic, level, question_id, prompt, options, answer)
      values (rid, i, t_slug, q.level, q.id, q.prompt, g->'options', (g->>'answer')::int);
    end if;
  end loop;
  return rid;
end $$;

create function public.next_item(p_round uuid) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare r quiz_rounds; it round_items;
begin
  select * into r from quiz_rounds where id = p_round and user_id = auth.uid();
  if not found then raise exception 'round_not_found'; end if;

  select * into it from round_items where round_id = p_round and answered_at is null order by idx limit 1 for update;
  if not found then
    update quiz_rounds set finished_at = coalesce(finished_at, now()) where id = p_round;
    return null;
  end if;

  -- tải lại trang không reset đồng hồ
  if it.served_at is null then
    update round_items set served_at = now() where round_id = p_round and idx = it.idx;
    it.served_at := now();
  end if;

  return jsonb_build_object(
    'idx', it.idx, 'total', 10, 'level', it.level, 'topic', it.topic,
    'prompt', it.prompt, 'options', it.options, 'payload', it.payload,
    'elapsed_ms', (extract(epoch from now() - it.served_at) * 1000)::int,
    'combo', r.combo, 'round_points', r.total_points);
end $$;

-- p_choice = -1: hết giờ
create function public.answer_item(p_round uuid, p_idx int, p_choice int) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  r quiz_rounds; it round_items;
  elapsed int; ok boolean; new_combo int; pts int := 0; bon int := 0;
begin
  select * into r from quiz_rounds where id = p_round and user_id = uid for update;
  if not found then raise exception 'round_not_found'; end if;
  select * into it from round_items where round_id = p_round and idx = p_idx for update;
  if not found or it.served_at is null then raise exception 'item_not_served'; end if;
  if it.answered_at is not null then raise exception 'already_answered'; end if;

  -- trừ 300ms bù độ trễ mạng
  elapsed := greatest(0, (extract(epoch from now() - it.served_at) * 1000)::int - 300);
  ok := p_choice = it.answer and elapsed <= 15000;
  if ok then
    new_combo := r.combo + 1;
    pts := private.quiz_points(it.level, elapsed);
    bon := private.combo_bonus(new_combo);
  else
    new_combo := 0;
  end if;

  update round_items set answered_at = now(), choice = p_choice, correct = ok, points = pts, bonus = bon
    where round_id = p_round and idx = p_idx;
  update quiz_rounds set
    combo = new_combo,
    max_combo = greatest(max_combo, new_combo),
    correct = correct + ok::int,
    total_points = total_points + pts + bon,
    finished_at = case when p_idx = 9 then now() else finished_at end
  where id = p_round
  returning * into r;

  if pts + bon > 0 then perform private.credit(uid, pts + bon, true); end if;

  return jsonb_build_object('correct', ok, 'answer', it.answer, 'points', pts, 'bonus', bon,
    'combo', new_combo, 'elapsed_ms', elapsed, 'round_points', r.total_points, 'round_correct', r.correct,
    'max_combo', r.max_combo, 'done', p_idx = 9);
end $$;

-- ===== RPC: Bình thời gian =====
-- Giá phút thứ k trong ngày: 1–15 = 60đ, 16–30 = 80đ, từ 31 = 100đ (web/src/lib/rules.ts có bản sao để hiển thị)
create function private.conversion_cost(p_done int, p_n int) returns int language sql immutable
as $$
  select coalesce(sum(case when k <= 15 then 60 when k <= 30 then 80 else 100 end), 0)::int
  from generate_series(p_done + 1, p_done + p_n) k
$$;

create function public.convert_points(p_minutes int) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  s daily_stats; lim int; cost int;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_minutes not between 1 and 45 then raise exception 'invalid_minutes'; end if;
  perform private.ensure_today(uid);
  select * into s from daily_stats where user_id = uid and day = private.today() for update;
  select daily_limit_min into lim from profiles where id = uid;

  if s.minutes_converted + p_minutes > lim then raise exception 'daily_limit'; end if;
  if s.tank_seconds + p_minutes * 60 > 2700 then raise exception 'tank_full'; end if;
  cost := private.conversion_cost(s.minutes_converted, p_minutes);
  if s.wallet < cost then raise exception 'not_enough_points'; end if;

  update daily_stats set wallet = wallet - cost, tank_seconds = tank_seconds + p_minutes * 60,
    minutes_converted = minutes_converted + p_minutes
  where user_id = uid and day = s.day returning * into s;
  return jsonb_build_object('cost', cost, 'wallet', s.wallet, 'tank_seconds', s.tank_seconds,
    'minutes_converted', s.minutes_converted);
end $$;

-- ===== RPC: Study session =====
-- 5đ/phút + thưởng hoàn thành (15'=0, 25'=25, 35'=50, 45'=75), x1.1 khi học nhóm; chỉ tính 5 giờ đầu mỗi ngày
create function private.study_points(p_planned int, p_elapsed_s int, p_cap_left_s int, p_completed boolean, p_group boolean)
returns jsonb language plpgsql immutable
as $$
declare counted int; mins int; base int; bonus int := 0;
begin
  counted := greatest(0, least(p_elapsed_s, p_planned * 60, p_cap_left_s));
  mins := counted / 60;
  base := 5 * mins;
  if p_completed and mins > 0 then
    bonus := case p_planned when 25 then 25 when 35 then 50 when 45 then 75 else 0 end;
  end if;
  return jsonb_build_object('counted_s', counted, 'minutes', mins, 'base', base, 'bonus', bonus,
    'total', round((base + bonus) * case when p_group and p_completed then 1.1 else 1 end)::int);
end $$;

create function public.start_study(p_minutes int, p_room uuid default null) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  sid uuid; rm study_rooms;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select id into sid from study_sessions where user_id = uid and ended_at is null;
  if found then return sid; end if;  -- đang có phiên thì tiếp tục phiên đó
  if p_minutes not in (15, 25, 35, 45) then raise exception 'invalid_minutes'; end if;

  if p_room is not null then
    if not private.in_room(p_room) then raise exception 'not_in_room'; end if;
    select * into rm from study_rooms where id = p_room for update;
    if rm.session_start is not null and now() < rm.session_start + make_interval(mins => rm.session_minutes) then
      p_minutes := rm.session_minutes;  -- vào phiên chung đang chạy
    else
      update study_rooms set session_start = now(), session_minutes = p_minutes where id = p_room;
      insert into messages (room_id, user_id, kind, body)
      values (p_room, uid, 'system', (select display_name from profiles where id = uid) || ' đã bắt đầu phiên ' || p_minutes || ' phút');
    end if;
  end if;

  insert into study_sessions (user_id, room_id, planned_min) values (uid, p_room, p_minutes) returning id into sid;
  return sid;
end $$;

-- Gọi trước giờ = dừng sớm (chỉ 5đ/phút, không thưởng).
create function public.finish_study(p_session uuid) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  s study_sessions; elapsed int; planned_s int; done boolean; grp boolean := false;
  cap_left int; res jsonb;
begin
  select * into s from study_sessions where id = p_session and user_id = uid for update;
  if not found then raise exception 'session_not_found'; end if;
  if s.ended_at is not null then
    return jsonb_build_object('total', s.points, 'completed', s.completed, 'group_bonus', s.group_bonus, 'already', true);
  end if;

  -- ponytail: web không kiểm chứng được người dùng có thật sự học; extension chặn tab sẽ bổ sung.
  elapsed := extract(epoch from now() - s.started_at)::int;
  planned_s := s.planned_min * 60;
  done := elapsed >= planned_s - 5;

  if s.room_id is not null and done then
    -- x1.1: có người khác cùng phòng trùng >= 80% thời gian và đã/đang hoàn thành
    -- ponytail: tính cả phiên còn đang chạy (người đó có thể bỏ ngang sau); chốt lại cuối phiên nếu cần chặt hơn
    grp := exists (
      select 1 from study_sessions o
      where o.room_id = s.room_id and o.user_id <> uid
        and (o.completed or o.ended_at is null)
        and extract(epoch from least(o.started_at + make_interval(mins => o.planned_min), s.started_at + make_interval(mins => s.planned_min))
                               - greatest(o.started_at, s.started_at)) >= 0.8 * planned_s);
  end if;

  perform private.ensure_today(uid);
  select 18000 - study_seconds into cap_left from daily_stats where user_id = uid and day = private.today() for update;
  res := private.study_points(s.planned_min, elapsed, cap_left, done, grp);

  update study_sessions set ended_at = now(), completed = done, points = (res->>'total')::int, group_bonus = grp
    where id = s.id;
  update daily_stats set study_seconds = study_seconds + (res->>'counted_s')::int
    where user_id = uid and day = private.today();
  if (res->>'total')::int > 0 then perform private.credit(uid, (res->>'total')::int, false); end if;

  return res || jsonb_build_object('completed', done, 'group_bonus', grp, 'cap_reached', cap_left <= 0);
end $$;

-- ===== RPC: Phòng học =====
create function private.new_code() returns text language sql volatile
as $$ select upper(substr(md5(gen_random_uuid()::text), 1, 6)) $$;

create function public.create_room(p_name text) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); rid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  insert into study_rooms (name, code, created_by) values (trim(p_name), private.new_code(), uid) returning id into rid;
  insert into room_members (room_id, user_id) values (rid, uid);
  return rid;
end $$;

create function public.join_room(p_code text) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); rid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select id into rid from study_rooms where code = upper(trim(p_code)) for update;
  if not found then raise exception 'room_not_found'; end if;
  if exists (select 1 from room_members where room_id = rid and user_id = uid) then return rid; end if;
  if (select count(*) from room_members where room_id = rid) >= 10 then raise exception 'room_full'; end if;
  insert into room_members (room_id, user_id) values (rid, uid);
  insert into messages (room_id, user_id, kind, body)
  values (rid, uid, 'system', (select display_name from profiles where id = uid) || ' đã vào phòng');
  return rid;
end $$;

create function public.leave_room(p_room uuid) returns void language sql security definer set search_path = public, private
as $$ delete from room_members where room_id = p_room and user_id = auth.uid() $$;

-- ===== RPC: Nhóm =====
create function public.create_group(p_name text) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from group_members where user_id = uid) then raise exception 'already_in_group'; end if;
  insert into groups (name, invite_code, created_by) values (trim(p_name), private.new_code(), uid) returning id into gid;
  insert into group_members (group_id, user_id) values (gid, uid);
  insert into messages (group_id, user_id, kind, body)
  values (gid, uid, 'system', (select display_name from profiles where id = uid) || ' đã tạo nhóm');
  return gid;
end $$;

create function public.join_group(p_code text) returns uuid language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select id into gid from groups where invite_code = upper(trim(p_code)) for update;
  if not found then raise exception 'group_not_found'; end if;
  if exists (select 1 from group_members where user_id = uid) then raise exception 'already_in_group'; end if;
  if (select count(*) from group_members where group_id = gid) >= 8 then raise exception 'group_full'; end if;
  insert into group_members (group_id, user_id) values (gid, uid);
  insert into messages (group_id, user_id, kind, body)
  values (gid, uid, 'system', (select display_name from profiles where id = uid) || ' đã vào nhóm');
  return gid;
end $$;

create function public.leave_group() returns void language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); gid uuid;
begin
  delete from group_members where user_id = uid returning group_id into gid;
  if gid is not null then
    insert into messages (group_id, user_id, kind, body)
    values (gid, uid, 'system', (select display_name from profiles where id = uid) || ' đã rời nhóm');
  end if;
end $$;

-- ===== Streak & tổng hợp =====
create function private.streak_of(uid uuid) returns int language plpgsql stable
as $$
declare d date := private.today(); n int := 0;
begin
  -- hôm nay chỉ cộng khi đã đạt; chưa đạt thì chuỗi vẫn giữ tới hôm qua
  if exists (select 1 from public.daily_stats s where s.user_id = uid and s.day = d and private.achieved(s)) then n := 1; end if;
  loop
    d := d - 1;
    exit when not exists (select 1 from public.daily_stats s where s.user_id = uid and s.day = d and private.achieved(s));
    n := n + 1;
  end loop;
  return n;
end $$;

create function private.best_streak(uid uuid) returns int language sql stable
as $$
  select coalesce(max(cnt), 0)::int from (
    select count(*) cnt from (
      select s.day - (row_number() over (order by s.day))::int grp
      from public.daily_stats s where s.user_id = uid and private.achieved(s)
    ) t group by grp
  ) x
$$;

create function private.restores_left(uid uuid) returns int language sql stable
as $$
  select 4 - count(*)::int from public.daily_stats
  where user_id = uid and restored and date_trunc('month', day) = date_trunc('month', private.today())
$$;

-- Top 1 tuần trước được x1.2 điểm mini training trên bảng xếp hạng tuần này (không ảnh hưởng bình)
create function private.week_points(uid uuid, top1 boolean) returns int language sql stable
as $$
  select coalesce(sum(points + case when top1 then round(quiz_points * 0.2)::int else 0 end), 0)::int
  from public.daily_stats where user_id = uid and day >= private.week_start(private.today())
$$;

create function public.my_summary() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid(); s daily_stats; t date := private.today();
  y_ok boolean; yy_ok boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.ensure_today(uid);
  select * into s from daily_stats where user_id = uid and day = t;
  y_ok := exists (select 1 from daily_stats x where x.user_id = uid and x.day = t - 1 and private.achieved(x));
  yy_ok := exists (select 1 from daily_stats x where x.user_id = uid and x.day = t - 2 and private.achieved(x));
  return jsonb_build_object(
    'server_now', now(),
    'today', to_jsonb(s) - 'user_id',
    'streak', private.streak_of(uid),
    'best_streak', private.best_streak(uid),
    'restores_left', private.restores_left(uid),
    'can_restore', not y_ok and yy_ok and private.restores_left(uid) > 0,
    'week_points', private.week_points(uid, false),
    'history', (
      select jsonb_agg(jsonb_build_object('day', g.d::date, 'points', coalesce(x.points, 0),
               'study_min', coalesce(x.study_seconds, 0) / 60, 'scroll_min', coalesce(x.scroll_seconds, 0) / 60) order by g.d)
      from generate_series(t - 6, t, interval '1 day') g(d)
      left join daily_stats x on x.user_id = uid and x.day = g.d::date),
    'open_session', (select to_jsonb(ss) from study_sessions ss where ss.user_id = uid and ss.ended_at is null limit 1));
end $$;

create function public.restore_streak() returns void language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); y date := private.today() - 1;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from daily_stats s where s.user_id = uid and s.day = y and private.achieved(s)) then
    raise exception 'nothing_to_restore';
  end if;
  if private.restores_left(uid) <= 0 then raise exception 'no_restores_left'; end if;
  insert into daily_stats (user_id, day, restored) values (uid, y, true)
  on conflict (user_id, day) do update set restored = true;
end $$;

create function public.group_overview() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid(); g groups; top1 uuid; lw date := private.week_start(private.today()) - 7;
  d date := private.today(); gs int := 0;
begin
  select gr.* into g from groups gr join group_members m on m.group_id = gr.id where m.user_id = uid;
  if not found then return null; end if;

  select m.user_id into top1 from group_members m
    join daily_stats s on s.user_id = m.user_id and s.day between lw and lw + 6
  where m.group_id = g.id group by m.user_id having sum(s.points) > 0
  order by sum(s.points) desc limit 1;

  -- streak nhóm: ngày nào mọi thành viên đều đạt; hôm nay chỉ tính nếu đã đạt
  if not exists (select 1 from group_members m where m.group_id = g.id and not exists (
       select 1 from daily_stats s where s.user_id = m.user_id and s.day = d and private.achieved(s))) then gs := 1; end if;
  loop
    d := d - 1;
    exit when d < (g.created_at at time zone 'Asia/Ho_Chi_Minh')::date or exists (
      select 1 from group_members m where m.group_id = g.id and not exists (
        select 1 from daily_stats s where s.user_id = m.user_id and s.day = d and private.achieved(s)));
    gs := gs + 1;
  end loop;

  return jsonb_build_object(
    'group', jsonb_build_object('id', g.id, 'name', g.name, 'invite_code', g.invite_code),
    'group_streak', gs,
    'members', (
      select jsonb_agg(m order by (m->>'week_points')::int desc) from (
        select jsonb_build_object(
          'id', p.id, 'display_name', p.display_name, 'avatar_color', p.avatar_color,
          'week_points', private.week_points(p.id, p.id = top1),
          'today_points', coalesce((select s.points from daily_stats s where s.user_id = p.id and s.day = private.today()), 0),
          'streak', private.streak_of(p.id),
          'top1_last_week', coalesce(p.id = top1, false)) as m
        from group_members gm join profiles p on p.id = gm.user_id where gm.group_id = g.id
      ) t));
end $$;

-- ===== Quyền gọi hàm =====
-- Hàm private (credit, ...) không ai gọi trực tiếp được, chỉ trừ các hàm RLS/default cần.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.today(), private.achieved(public.daily_stats), private.in_group(uuid), private.in_room(uuid),
  private.shares_space(uuid), private.can_see_message(bigint) to authenticated;
revoke execute on all functions in schema public from public, anon;

-- ===== Realtime =====
alter publication supabase_realtime add table public.messages, public.message_reactions,
  public.study_rooms, public.study_sessions, public.room_members;
