-- Toán lớp 5–12 (quyết định 71): câu tự gõ số ("short") bên cạnh trắc nghiệm, thời gian nghĩ theo từng câu.

-- Số người chơi gõ: số nguyên, thập phân (dấu phẩy hoặc chấm), phân số a/b. null = không phải số.
-- Khớp parseNum trong supabase/functions/gen-questions/lib.ts.
create function private.parse_num(p text) returns numeric language plpgsql immutable
as $$
declare
  t text := replace(replace(regexp_replace(coalesce(p, ''), '\s', '', 'g'), '−', '-'), ',', '.');
  m text[];
begin
  if t ~ '^[+-]?[0-9]{1,30}(\.[0-9]{1,30})?$' then return t::numeric; end if;
  m := regexp_match(t, '^([+-]?[0-9]{1,30})/([+-]?[0-9]{1,30})$');
  if m is not null and m[2]::numeric <> 0 then return m[1]::numeric / m[2]::numeric; end if;
  return null;
end $$;

-- 7/4 = 1,75 = 1.75. So sau khi làm tròn 15 chữ số thập phân (phép chia numeric có thể khác số chữ số: 1/3 và 100/300),
-- số nguyên lớn vẫn so chính xác (2000000001 khác 2000000000).
create function private.num_eq(a text, b text) returns boolean language sql immutable
as $$
  select coalesce(round(private.parse_num(a), 15) = round(private.parse_num(b), 15), false)
$$;

alter table public.questions
  add column kind text not null default 'mcq' check (kind in ('mcq', 'short')),
  add column answer_text text,
  add column think_s int not null default 0 check (think_s between 0 and 150);

-- Thời gian = đọc (16 ký tự/giây) + 2 giây × cấp + 3 + thời gian nghĩ AI ước lượng (Toán) + 5 giây gõ (câu tự gõ).
-- Tối đa 90 giây; câu có thời gian nghĩ (Toán) tối đa 180 giây.
alter table public.questions drop column time_limit;
drop function private.time_limit_s(text, jsonb, int);
create function private.time_limit_s(p_prompt text, p_options jsonb, p_level int, p_think int default 0) returns int language sql immutable
as $$
  select least(case when p_think > 0 then 180 else 90 end, greatest(15, ceil(
    (length(p_prompt) + (select coalesce(sum(length(o)), 0) from jsonb_array_elements_text(p_options) o)) / 16.0
    + 2 * p_level + 3 + p_think + case when jsonb_array_length(p_options) = 0 then 5 else 0 end)))::int
$$;
alter table public.questions add column time_limit int generated always as (private.time_limit_s(prompt, options, level, think_s)) stored;

alter table public.round_items
  add column kind text not null default 'mcq',
  add column answer_text text,
  add column given text;

insert into public.topics (slug, name, grp, kind, sort) values ('toan-5-12', 'Toán lớp 5–12', 2, 'bank', 12)
on conflict (slug) do nothing;

-- ===== Lượt chơi =====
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
      g := case when q.kind = 'short' then jsonb_build_object('options', '[]'::jsonb, 'answer', -1)
                else private.shuffle_options(q.options, q.answer) end;
      insert into round_items (round_id, idx, topic, level, question_id, prompt, options, answer, time_limit, explain, kind, answer_text)
      values (rid, i, t_slug, q.level, q.id, q.prompt, g->'options', (g->>'answer')::int, q.time_limit, q.explain, q.kind, q.answer_text);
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

  -- không trả answer / answer_text trước khi trả lời
  return jsonb_build_object(
    'idx', it.idx, 'total', 10, 'level', it.level, 'topic', it.topic, 'kind', it.kind,
    'prompt', it.prompt, 'options', it.options, 'payload', it.payload, 'time_limit', it.time_limit,
    'ai', exists (select 1 from questions q where q.id = it.question_id and q.source = 'ai'),
    'elapsed_ms', (extract(epoch from now() - it.served_at) * 1000)::int,
    'combo', r.combo, 'round_points', r.total_points);
end $$;

-- p_choice = -1: hết giờ. Câu tự gõ: p_text là số người chơi gõ (p_choice bỏ qua, trừ -1).
drop function public.answer_item(uuid, int, int);
create function public.answer_item(p_round uuid, p_idx int, p_choice int, p_text text default null) returns jsonb language plpgsql security definer set search_path = public, private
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
  ok := elapsed <= lim and case when it.kind = 'short' then p_choice <> -1 and private.num_eq(p_text, it.answer_text)
                                 else p_choice = it.answer end;
  if ok then
    new_combo := r.combo + 1;
    pts := private.quiz_points(it.level, elapsed, lim);
    bon := private.combo_bonus(new_combo);
  else
    new_combo := 0;
  end if;

  update round_items set answered_at = now(), choice = p_choice, correct = ok, points = pts, bonus = bon,
    given = case when it.kind = 'short' then left(p_text, 40) end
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
  return jsonb_build_object('correct', ok, 'answer', it.answer, 'answer_text', it.answer_text, 'points', pts, 'bonus', bon,
    'combo', new_combo, 'elapsed_ms', elapsed, 'round_points', r.total_points, 'round_correct', r.correct,
    'max_combo', r.max_combo, 'done', p_idx = 9, 'explain', case when ok then null else it.explain end);
end $$;

-- ===== Máy sinh đề: nhận thêm câu tự gõ và thời gian nghĩ =====
create or replace function public.ai_add_questions(p_topic text, p_level int, p_items jsonb) returns jsonb language plpgsql security definer set search_path = public, extensions
as $$
declare it jsonb; opts jsonb; k text; ans int; added int := 0; dup int := 0; bad int := 0;
begin
  if not exists (select 1 from topics where slug = p_topic and kind = 'bank') or p_level not between 1 and 4 then
    raise exception 'invalid_target';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    k := coalesce(it->>'type', 'mcq');
    if coalesce(btrim(it->>'prompt'), '') = '' or k not in ('mcq', 'short') then bad := bad + 1; continue; end if;
    if k = 'short' then
      if private.parse_num(it->>'answer_text') is null then bad := bad + 1; continue; end if;
      opts := '[]'; ans := -1;
    else
      opts := it->'options';
      if jsonb_typeof(opts) is distinct from 'array' or jsonb_array_length(opts) <> 4
         or (select count(distinct lower(btrim(o))) from jsonb_array_elements_text(opts) o where btrim(o) <> '') <> 4
         or coalesce((it->>'answer') ~ '^[0-3]$', false) is false then
        bad := bad + 1; continue;
      end if;
      ans := (it->>'answer')::int;
    end if;
    if exists (select 1 from questions q where q.topic = p_topic
               and (lower(q.prompt) = lower(btrim(it->>'prompt')) or similarity(q.prompt, it->>'prompt') > 0.6)) then
      dup := dup + 1; continue;
    end if;
    insert into questions (topic, level, prompt, options, answer, explain, sources, source, review, kind, answer_text, think_s)
    values (p_topic, p_level, btrim(it->>'prompt'), opts, ans, nullif(btrim(it->>'explain'), ''), it->'sources', 'ai',
            case when k = 'short' or it ? 'think_s' then 'AI sinh (DeepSeek), giám khảo AI đã giải lại độc lập. Nhóm xóa câu này nếu thấy sai.'
                 else 'AI sinh (DeepSeek), đã kiểm tra chéo có tìm web. Nhóm xóa câu này nếu thấy sai.' end,
            k, case when k = 'short' then btrim(it->>'answer_text') end,
            case when (it->>'think_s') ~ '^\d{1,3}$' then least(150, (it->>'think_s')::int) else 0 end);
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
