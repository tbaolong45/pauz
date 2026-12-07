-- Câu hỏi do AI (DeepSeek) sinh + thời gian trả lời theo từng câu + giải thích khi trả lời sai (quyết định 70).
-- Sinh đề chạy nền (edge function gen-questions, gọi theo lịch), không bao giờ trong lúc người chơi chờ.
create extension if not exists pg_trgm with schema extensions;

-- ===== Thời gian theo câu =====
-- Theo độ dài chữ (câu hỏi + phương án, ~16 ký tự/giây đọc trên điện thoại) và cấp độ (thời gian nghĩ).
-- Tối thiểu 15 giây (câu ngắn như bộ đề gốc), tối đa 90 giây (đoạn văn dài).
create function private.time_limit_s(p_prompt text, p_options jsonb, p_level int) returns int language sql immutable
as $$
  select least(90, greatest(15, ceil(
    (length(p_prompt) + (select coalesce(sum(length(o)), 0) from jsonb_array_elements_text(p_options) o)) / 16.0
    + 2 * p_level + 3)))::int
$$;

alter table public.questions
  add column explain text,
  add column sources jsonb,
  add column source text not null default 'seed' check (source in ('seed', 'ai')),
  add column created_at timestamptz not null default now(),
  add column time_limit int generated always as (private.time_limit_s(prompt, options, level)) stored;

alter table public.round_items
  add column time_limit int not null default 15,
  add column explain text;

-- Mốc thưởng tốc độ giãn theo thời gian của câu: ≤ 1/3 thời gian ×1.5, ≤ 2/3 ×1.2, còn lại ×1.0.
-- Với câu 15 giây vẫn đúng luật cũ: ≤ 5s / ≤ 10s / ≤ 15s.
drop function private.quiz_points(int, int);
create function private.quiz_points(p_level int, p_elapsed_ms int, p_limit_ms int default 15000) returns int language sql immutable
as $$
  select case when p_elapsed_ms > p_limit_ms then 0 else
    round((array[5, 10, 15, 20])[p_level] *
      case when p_elapsed_ms * 3 <= p_limit_ms then 1.5 when p_elapsed_ms * 3 <= p_limit_ms * 2 then 1.2 else 1.0 end)::int end
$$;

-- ===== Chủ đề Nhóm 3 (Khám phá) =====
insert into public.topics (slug, name, grp, kind, sort) values
  ('kham-pha-the-gioi', 'Khám phá thế giới', 3, 'bank', 7),
  ('dieu-thu-vi-quanh-ta', 'Những điều thú vị quanh ta', 3, 'bank', 8),
  ('bi-mat-nao-bo', 'Những bí mật của não bộ', 3, 'bank', 9),
  ('su-that-tien-bac', 'Những sự thật ít biết về tiền bạc', 3, 'bank', 10),
  ('bi-an-chua-giai', 'Những bí ẩn chưa có lời giải', 3, 'bank', 11)
on conflict (slug) do nothing;

-- Chủ đề ngân hàng câu hỏi chỉ hiện khi đủ 10 câu (một lượt 10 câu không lặp), để không ai bấm vào chủ đề rỗng.
create function private.topic_ready(p_slug text) returns boolean language sql stable security definer set search_path = public
as $$
  select t.kind <> 'bank' or (select count(*) from questions q where q.topic = t.slug) >= 10
  from topics t where t.slug = p_slug
$$;
drop policy "ai cũng xem chủ đề" on public.topics;
create policy "xem chủ đề đã đủ câu" on public.topics for select to authenticated using (private.topic_ready(slug));

-- ===== Lượt chơi: thời gian theo câu + giải thích =====
create or replace function public.start_round(p_topic text) returns uuid language plpgsql security definer set search_path = public, private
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
      where slug = any(coalesce((select interests from profiles where id = uid), '{}')) and private.topic_ready(slug);
    if cardinality(pool) = 0 then select array_agg(slug) into pool from topics where private.topic_ready(slug); end if;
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
      insert into round_items (round_id, idx, topic, level, question_id, prompt, options, answer, time_limit, explain)
      values (rid, i, t_slug, q.level, q.id, q.prompt, g->'options', (g->>'answer')::int, q.time_limit, q.explain);
    end if;
  end loop;
  return rid;
end $$;

create or replace function public.next_item(p_round uuid) returns jsonb language plpgsql security definer set search_path = public, private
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
    'prompt', it.prompt, 'options', it.options, 'payload', it.payload, 'time_limit', it.time_limit,
    'ai', exists (select 1 from questions q where q.id = it.question_id and q.source = 'ai'),
    'elapsed_ms', (extract(epoch from now() - it.served_at) * 1000)::int,
    'combo', r.combo, 'round_points', r.total_points);
end $$;

-- p_choice = -1: hết giờ
create or replace function public.answer_item(p_round uuid, p_idx int, p_choice int) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  r quiz_rounds; it round_items;
  elapsed int; lim int; ok boolean; new_combo int; pts int := 0; bon int := 0;
begin
  select * into r from quiz_rounds where id = p_round and user_id = uid for update;
  if not found then raise exception 'round_not_found'; end if;
  select * into it from round_items where round_id = p_round and idx = p_idx for update;
  if not found or it.served_at is null then raise exception 'item_not_served'; end if;
  if it.answered_at is not null then raise exception 'already_answered'; end if;

  -- trừ 300ms bù độ trễ mạng
  elapsed := greatest(0, (extract(epoch from now() - it.served_at) * 1000)::int - 300);
  lim := it.time_limit * 1000;
  ok := p_choice = it.answer and elapsed <= lim;
  if ok then
    new_combo := r.combo + 1;
    pts := private.quiz_points(it.level, elapsed, lim);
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

  -- giải thích chỉ hiện khi trả lời sai / hết giờ
  return jsonb_build_object('correct', ok, 'answer', it.answer, 'points', pts, 'bonus', bon,
    'combo', new_combo, 'elapsed_ms', elapsed, 'round_points', r.total_points, 'round_correct', r.correct,
    'max_combo', r.max_combo, 'done', p_idx = 9, 'explain', case when ok then null else it.explain end);
end $$;

-- ===== Máy sinh đề (chỉ service_role gọi được) =====
create table public.ai_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  model text not null,
  hit_tokens int not null default 0,
  miss_tokens int not null default 0,
  out_tokens int not null default 0,
  cost_usd numeric(12, 6) not null,
  note text
);
alter table public.ai_usage enable row level security;  -- không policy: chỉ service_role

create function public.ai_log_usage(p_model text, p_hit int, p_miss int, p_out int, p_cost numeric, p_note text)
returns void language sql security definer set search_path = public
as $$ insert into ai_usage (model, hit_tokens, miss_tokens, out_tokens, cost_usd, note) values (p_model, p_hit, p_miss, p_out, p_cost, p_note) $$;

-- Cặp (chủ đề, cấp) thiếu câu nhất, kèm câu đã có của chủ đề (để AI tránh lặp) và câu mẫu (phong cách). null = đủ hết.
create function public.ai_next_batch(p_target int, p_cap_usd numeric) returns jsonb language plpgsql security definer set search_path = public
as $$
declare spent numeric; t record;
begin
  select coalesce(sum(cost_usd), 0) into spent from ai_usage where at >= date_trunc('month', now());
  if spent >= p_cap_usd then return jsonb_build_object('budget_exceeded', true, 'spent', spent); end if;

  -- nhiễu ±5 câu: cặp nào AI liên tục bị loại hết câu thì không chặn mãi các cặp khác
  select * into t from (
    select tp.slug, tp.name, lv.level, (select count(*) from questions q where q.topic = tp.slug and q.level = lv.level) as n
    from topics tp cross join generate_series(1, 4) as lv(level)
    where tp.kind = 'bank') x
  where n < p_target
  order by n + random() * 5
  limit 1;
  if not found then return null; end if;

  return jsonb_build_object(
    'topic', t.slug, 'name', t.name, 'level', t.level, 'count', t.n, 'spent', spent,
    -- mọi cấp của chủ đề (cùng một sự kiện không được hỏi lại ở cấp khác)
    'recent', coalesce((select jsonb_agg(left(prompt, 160)) from (select prompt from questions where topic = t.slug
                                                        order by (level = t.level) desc, created_at desc, id desc limit 80) x), '[]'),
    'examples', coalesce((select jsonb_agg(jsonb_build_object('level', level, 'prompt', prompt, 'options', options, 'answer', answer))
                          from (select distinct on (level) level, prompt, options, answer from questions where topic = t.slug
                                order by level, (source = 'seed') desc, random()) x), '[]'));
end $$;

-- Thêm câu AI đã qua kiểm tra chéo. Server kiểm tra lại cấu trúc và loại câu trùng / gần trùng trong cùng chủ đề.
create function public.ai_add_questions(p_topic text, p_level int, p_items jsonb) returns jsonb language plpgsql security definer set search_path = public, extensions
as $$
declare it jsonb; opts jsonb; added int := 0; dup int := 0; bad int := 0;
begin
  if not exists (select 1 from topics where slug = p_topic and kind = 'bank') or p_level not between 1 and 4 then
    raise exception 'invalid_target';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    opts := it->'options';
    if jsonb_typeof(opts) is distinct from 'array' or jsonb_array_length(opts) <> 4
       or (select count(distinct lower(btrim(o))) from jsonb_array_elements_text(opts) o where btrim(o) <> '') <> 4
       or coalesce(btrim(it->>'prompt'), '') = '' or coalesce((it->>'answer') ~ '^[0-3]$', false) is false then
      bad := bad + 1; continue;
    end if;
    if exists (select 1 from questions q where q.topic = p_topic
               and (lower(q.prompt) = lower(btrim(it->>'prompt')) or similarity(q.prompt, it->>'prompt') > 0.6)) then
      dup := dup + 1; continue;
    end if;
    insert into questions (topic, level, prompt, options, answer, explain, sources, source, review)
    values (p_topic, p_level, btrim(it->>'prompt'), opts, (it->>'answer')::int, nullif(btrim(it->>'explain'), ''),
            it->'sources', 'ai', 'AI sinh (DeepSeek), đã kiểm tra chéo có tìm web. Nhóm xóa câu này nếu thấy sai.');
    added := added + 1;
  end loop;
  return jsonb_build_object('added', added, 'duplicates', dup, 'invalid', bad);
end $$;

-- ===== Quyền gọi hàm (hàm mới tạo cần revoke lại) =====
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.today(), private.achieved(public.daily_stats), private.in_group(uuid), private.in_room(uuid),
  private.shares_space(uuid), private.can_see_message(bigint), private.same_group(text), private.topic_ready(text) to authenticated;
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.ai_log_usage(text, int, int, int, numeric, text), public.ai_next_batch(int, numeric),
  public.ai_add_questions(text, int, jsonb) from authenticated;
grant execute on function public.ai_log_usage(text, int, int, int, numeric, text), public.ai_next_batch(int, numeric),
  public.ai_add_questions(text, int, jsonb) to service_role;
