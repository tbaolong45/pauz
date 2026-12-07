-- Sinh câu cho riêng một chủ đề (chạy tay workflow với input topic): kho câu các chủ đề khác giữ nguyên.
drop function public.ai_next_batch(int, numeric);

create function public.ai_next_batch(p_target int, p_cap_usd numeric, p_topic text default null) returns jsonb language plpgsql security definer set search_path = public
as $$
declare spent numeric; t record;
begin
  select coalesce(sum(cost_usd), 0) into spent from ai_usage where at >= date_trunc('month', now());
  if spent >= p_cap_usd then return jsonb_build_object('budget_exceeded', true, 'spent', spent); end if;

  -- nhiễu ±5 câu: cặp nào AI liên tục bị loại hết câu thì không chặn mãi các cặp khác
  select * into t from (
    select tp.slug, tp.name, lv.level, (select count(*) from questions q where q.topic = tp.slug and q.level = lv.level) as n
    from topics tp cross join generate_series(1, 4) as lv(level)
    where tp.kind = 'bank' and (p_topic is null or tp.slug = p_topic)) x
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

revoke execute on function public.ai_next_batch(int, numeric, text) from public, anon, authenticated;
grant execute on function public.ai_next_batch(int, numeric, text) to service_role;
