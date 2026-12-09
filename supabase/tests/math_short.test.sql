-- Chạy: npx supabase test db
-- Toán lớp 5–12 (quyết định 71): câu tự gõ số, chấm số / phân số, thời gian nghĩ theo câu.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Các chủ đề AI phải rỗng như lúc mới dựng; supabase/seed_ai.sql (và dữ liệu sinh ở local) có sẵn câu AI.
-- Xóa trong giao dịch này, rollback ở cuối trả lại.
delete from public.round_items where question_id in (select id from public.questions where source = 'ai');
delete from public.questions where source = 'ai';

-- ===== Đọc số người chơi gõ =====
select is(private.parse_num('12'), 12::numeric, 'số nguyên');
select is(private.parse_num(' -3,5 '), -3.5::numeric, 'dấu phẩy thập phân và khoảng trắng');
select is(private.parse_num('−2'), -2::numeric, 'dấu trừ unicode');
select is(private.parse_num('+0.25'), 0.25::numeric, 'dấu cộng, dấu chấm thập phân');
select is(private.parse_num('7/4'), 1.75::numeric, 'phân số');
select is(private.parse_num('1/0'), null, 'chia cho 0: không phải số');
select is(private.parse_num('2x'), null, 'có chữ: không phải số');
select is(private.parse_num('1.000.000'), null, 'dấu chấm hàng nghìn: không nhận');
select is(private.parse_num(''), null, 'rỗng: không phải số');
select is(private.parse_num(repeat('9', 40)), null, 'quá dài: không nhận');
select ok(private.num_eq('1,75', '7/4'), '1,75 bằng 7/4');
select ok(private.num_eq('2/6', '1/3'), '2/6 bằng 1/3');
select ok(not private.num_eq('0.33', '1/3'), '0.33 khác 1/3');
select ok(not private.num_eq(null, '1'), 'không gõ gì: sai');
select ok(not private.num_eq('2000000001', '2000000000'), 'số nguyên lớn lệch 1: sai');
select ok(private.num_eq('100/300', '1/3'), '100/300 bằng 1/3');
select is(private.parse_num('٣'), null, 'chữ số không phải ASCII: không nhận, không lỗi');

-- ===== Thời gian: đọc + nghĩ + gõ =====
select is(private.time_limit_s('x', '[]', 1, 0), 15, 'câu tự gõ ngắn không có thời gian nghĩ: tối thiểu 15 giây');
select is(private.time_limit_s(repeat('x', 160), '[]', 4, 60), 86, 'câu tự gõ cấp 4, nghĩ 60s: 10 + 8 + 3 + 60 + 5 = 86 giây');
select is(private.time_limit_s(repeat('x', 160), '["a","b","c","d"]', 4, 150), 172, 'trắc nghiệm nghĩ 150s: vượt 90 vì là câu Toán');
select is(private.time_limit_s(repeat('x', 800), '[]', 4, 150), 180, 'câu Toán dài nhất: tối đa 180 giây');
select is(private.time_limit_s(repeat('x', 5000), '["a","b","c","d"]', 2), 90, 'câu không có thời gian nghĩ: vẫn tối đa 90 giây');

-- ===== Chủ đề mới ẩn khi chưa đủ câu =====
insert into auth.users (id, email) values ('dddddddd-0000-0000-0000-000000000001', 'math@test.vn');
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.topics where slug = 'toan-5-12'), 0, 'Toán lớp 5–12 chưa có câu: client không thấy');

-- ===== Máy sinh đề nhận câu tự gõ =====
set local role service_role;
create temp table t_add as select public.ai_add_questions('toan-5-12', 2, $$[
  {"type": "short", "prompt": "Tính $\\frac{3}{4}+1$.", "answer_text": "7/4", "think_s": 20, "explain": "$\\frac{3}{4}+1=\\frac{7}{4}$"},
  {"type": "short", "prompt": "Đáp án là chữ", "answer_text": "x=2"},
  {"type": "short", "prompt": "", "answer_text": "1"},
  {"type": "mcq", "prompt": "Nghiệm của $2x=6$ là", "options": ["$3$", "$2$", "$6$", "$12$"], "answer": 0, "think_s": 15},
  {"type": "essay", "prompt": "Dạng lạ", "answer_text": "1"},
  {"type": "short", "prompt": "Thời gian nghĩ quá lớn", "answer_text": "5", "think_s": 999}
]$$) as j;
select is((select j from t_add), '{"added": 3, "duplicates": 0, "invalid": 3}'::jsonb, 'nhận 3 câu hợp lệ, bỏ đáp án chữ / đề rỗng / dạng lạ');
reset role;
select is((select row(kind, options, answer, answer_text, think_s)::text from public.questions where topic = 'toan-5-12' and prompt like 'Tính%'),
  row('short', '[]'::jsonb, -1, '7/4', 20)::text, 'câu tự gõ lưu không có lựa chọn, đáp án dạng chữ số');
select is((select think_s from public.questions where prompt = 'Thời gian nghĩ quá lớn'), 150, 'thời gian nghĩ bị chặn ở 150 giây');
select is((select time_limit from public.questions where prompt like 'Tính%'),
  private.time_limit_s('Tính $\frac{3}{4}+1$.', '[]', 2, 20), 'time_limit tính cả thời gian nghĩ');
select ok((select review like '%giải lại độc lập%' from public.questions where prompt like 'Nghiệm của%'), 'ghi chú: giám khảo đã giải lại');

-- đủ 10 câu (chỉ câu tự gõ) để chơi
delete from public.questions where topic = 'toan-5-12' and kind = 'mcq';
insert into public.questions (topic, level, prompt, options, answer, kind, answer_text, think_s, explain, source)
select 'toan-5-12', 1 + (g % 4), 'Bài ' || g || ': tính ' || g || ' + ' || g, '[]', -1, 'short', (2 * g)::text, 20, 'Giải: ' || (2 * g), 'ai'
from generate_series(1, 8) g;
set local role authenticated;
select is((select count(*)::int from public.topics where slug = 'toan-5-12'), 1, 'đủ 10 câu: chủ đề hiện ra');

-- ===== Lượt chơi câu tự gõ =====
create temp table t_r as select public.start_round('toan-5-12') as id;
create temp table t_i as select public.next_item((select id from t_r)) as j;
select is((select j->>'kind' from t_i), 'short', 'next_item báo dạng câu tự gõ');
select is((select j->'options' from t_i), '[]'::jsonb, 'câu tự gõ không có lựa chọn');
select ok((select not j ? 'answer_text' and not j ? 'answer' from t_i), 'next_item không lộ đáp án');
reset role;
grant select on t_r, t_i to authenticated;
create temp table t_ans as select idx, answer_text, replace(private.parse_num(answer_text)::text, '.', ',') as comma
  from public.round_items where round_id = (select id from t_r);
grant select on t_ans to authenticated;
set local role authenticated;

-- câu 0: đúng, gõ kiểu thập phân dấu phẩy
create temp table t_ok as select public.answer_item((select id from t_r), 0, 0, (select comma from t_ans where idx = 0)) as j;
select ok((select (j->>'correct')::boolean and (j->>'points')::int > 0 from t_ok), 'gõ đúng (dạng 1,75 cho 7/4): được điểm');

-- câu 1: sai số -> kèm đáp án đúng và giải thích
select public.next_item((select id from t_r));
create temp table t_bad as select public.answer_item((select id from t_r), 1, 0, '99999') as j;
select ok((select not (j->>'correct')::boolean from t_bad), 'gõ sai số: sai');
select is((select j->>'answer_text' from t_bad), (select answer_text from t_ans where idx = 1), 'trả lời xong: biết đáp án đúng');
select ok((select j->>'explain' is not null from t_bad), 'gõ sai: kèm giải thích');

-- câu 2: gõ chữ -> sai, không lỗi
select public.next_item((select id from t_r));
select ok((select not (public.answer_item((select id from t_r), 2, 0, 'không biết')->>'correct')::boolean), 'gõ chữ: chấm sai, không báo lỗi');

-- câu 3: hết giờ (-1) dù kèm đúng số -> sai
select public.next_item((select id from t_r));
select ok((select not (public.answer_item((select id from t_r), 3, -1, (select answer_text from t_ans where idx = 3))->>'correct')::boolean),
  'hết giờ: sai dù gửi kèm đáp án');

-- câu 4: đúng số nhưng quá thời gian câu -> sai
select public.next_item((select id from t_r));
reset role;
update public.round_items set served_at = now() - interval '200 seconds' where round_id = (select id from t_r) and idx = 4;
set local role authenticated;
select ok((select not (public.answer_item((select id from t_r), 4, 0, (select answer_text from t_ans where idx = 4))->>'correct')::boolean),
  'quá thời gian câu: sai');

reset role;
select is((select given from public.round_items where round_id = (select id from t_r) and idx = 2), 'không biết', 'lưu lại chữ người chơi gõ');
select is((select count(*)::int from public.round_items where round_id = (select id from t_r) and correct), 1, 'cả lượt: đúng 1 câu');

select * from finish();
rollback;
