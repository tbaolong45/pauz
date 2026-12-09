-- Chạy: npx supabase test db
-- Câu hỏi AI (quyết định 70): thời gian theo câu, giải thích khi sai, chủ đề rỗng bị ẩn, hàm sinh đề chỉ service_role gọi.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Các chủ đề AI phải rỗng như lúc mới dựng; supabase/seed_ai.sql (và dữ liệu sinh ở local) có sẵn câu AI.
-- Xóa trong giao dịch này, rollback ở cuối trả lại.
delete from public.round_items where question_id in (select id from public.questions where source = 'ai');
delete from public.questions where source = 'ai';

-- ===== Thời gian theo câu =====
select is(private.time_limit_s('Thủ đô của Việt Nam là thành phố nào?', '["Đà Nẵng","Hà Nội","Huế","Hải Phòng"]', 1), 15,
  'câu ngắn như bộ đề gốc: 15 giây');
select is(private.time_limit_s(repeat('x', 400), '["a","b","c","d"]', 1), 31, 'câu 400 ký tự cấp 1: (404/16) + 5 -> 31 giây');
select is(private.time_limit_s(repeat('x', 300), '["a","b","c","d"]', 4) - private.time_limit_s(repeat('x', 300), '["a","b","c","d"]', 1), 6,
  'cùng nội dung, cấp 4 hơn cấp 1 đúng 6 giây');
select is(private.time_limit_s(repeat('x', 5000), '["a","b","c","d"]', 2), 90, 'đoạn văn rất dài: tối đa 90 giây');
select ok((select bool_and(time_limit between 15 and case when think_s > 0 then 180 else 90 end) from public.questions), 'mọi câu trong bộ đề nằm trong 15–90 giây (câu Toán có thời gian nghĩ: tới 180)');

-- ===== Điểm tốc độ giãn theo thời gian câu =====
select is(private.quiz_points(2, 14000), 10, 'mặc định 15 giây: luật cũ giữ nguyên');
select is(private.quiz_points(2, 9000, 30000), 15, 'câu 30 giây, trả lời 9s (≤ 1/3): x1.5');
select is(private.quiz_points(2, 19000, 30000), 12, 'câu 30 giây, 19s (≤ 2/3): x1.2');
select is(private.quiz_points(2, 29000, 30000), 10, 'câu 30 giây, 29s: x1.0');
select is(private.quiz_points(2, 30001, 30000), 0, 'quá thời gian câu: 0');

-- ===== Chủ đề rỗng bị ẩn, đủ 10 câu thì hiện =====
insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000001', 'ai@test.vn');
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.topics where grp = 3), 0, 'chủ đề Nhóm 3 chưa có câu: client không thấy');
select ok((select count(*) from public.topics where slug = 'toan') = 1, 'chủ đề tự sinh (toán) vẫn hiện');
select throws_ok($$ select public.ai_next_batch(60, 5) $$, '42501', null, 'người dùng không gọi được ai_next_batch');
select throws_ok($$ select public.ai_add_questions('tieng-anh', 1, '[]') $$, '42501', null, 'người dùng không gọi được ai_add_questions');
select throws_ok($$ select public.ai_log_usage('m', 0, 0, 0, 0, null) $$, '42501', null, 'người dùng không gọi được ai_log_usage');
select is((select count(*)::int from public.ai_usage), 0, 'người dùng không đọc được sổ chi phí');

-- 10 câu dài (có đoạn văn) cho "Khám phá thế giới"
reset role;
insert into public.questions (topic, level, prompt, options, answer, explain, source)
select 'kham-pha-the-gioi', 1 + (g % 4), 'Đoạn văn ' || g || ': ' || repeat('Rừng Amazon tạo ra nhiều oxy và điều hòa khí hậu. ', 12) || 'Câu hỏi?',
  '["Đáp án đúng","Sai một","Sai hai","Sai ba"]', 0, 'Giải thích ' || g, 'ai'
from generate_series(1, 10) g;
set local role authenticated;
select is((select count(*)::int from public.topics where slug = 'kham-pha-the-gioi'), 1, 'đủ 10 câu: chủ đề hiện ra');

-- ===== Lượt chơi với câu dài: thời gian, điểm, giải thích =====
create temp table t_r as select public.start_round('kham-pha-the-gioi') as id;
create temp table t_i as select public.next_item((select id from t_r)) as j;
select ok((select (j->>'time_limit')::int > 15 from t_i), 'next_item trả thời gian riêng của câu dài (> 15 giây)');
select ok((select not j ? 'explain' from t_i), 'next_item không lộ giải thích trước khi trả lời');
reset role;
grant select on t_r, t_i to authenticated;
-- giả lập đã đọc 20 giây (quá luật 15s cũ nhưng còn trong thời gian câu)
update public.round_items set served_at = now() - interval '20 seconds' where round_id = (select id from t_r) and idx = 0;
create temp table t_a as select answer from public.round_items where round_id = (select id from t_r) and idx = 0;
grant select on t_a to authenticated;
set local role authenticated;
create temp table t_ok as select public.answer_item((select id from t_r), 0, (select answer from t_a)) as j;
select ok((select (j->>'correct')::boolean and (j->>'points')::int > 0 from t_ok), 'trả lời đúng ở giây thứ 20 của câu dài: vẫn được điểm');
select ok((select j->'explain' = 'null'::jsonb from t_ok), 'trả lời đúng: không kèm giải thích');
select public.next_item((select id from t_r));
reset role;
create temp table t_a2 as select answer from public.round_items where round_id = (select id from t_r) and idx = 1;
grant select on t_a2 to authenticated;
set local role authenticated;
create temp table t_bad as select public.answer_item((select id from t_r), 1, ((select answer from t_a2) + 1) % 4) as j;
select ok((select not (j->>'correct')::boolean and j->>'explain' like 'Giải thích %' from t_bad), 'trả lời sai: kèm giải thích');

-- "Ngẫu nhiên" khi sở thích chỉ có chủ đề rỗng: không lỗi, rơi về chủ đề đã đủ câu
reset role;
update public.profiles set interests = '{bi-mat-nao-bo}' where id = 'cccccccc-0000-0000-0000-000000000001';
set local role authenticated;
create temp table t_rand as select public.start_round('random') as id;
reset role;
select is((select count(*)::int from public.round_items where round_id = (select id from t_rand) and topic = 'bi-mat-nao-bo'), 0,
  'ngẫu nhiên: không lấy chủ đề rỗng');

-- ===== Máy sinh đề (service_role) =====
set local role service_role;
create temp table t_add as select public.ai_add_questions('tieng-anh', 2, $$[
  {"prompt": "Chọn từ đồng nghĩa với \"rapid\":", "options": ["fast", "slow", "late", "weak"], "answer": 0, "explain": "rapid = nhanh", "sources": ["https://dictionary.cambridge.org"]},
  {"prompt": "Chọn từ trái nghĩa với \"Happy\":", "options": ["Sad", "Glad", "Joyful", "Funny"], "answer": 0},
  {"prompt": "Chọn từ trái nghĩa với từ \"Happy\"", "options": ["Sad", "Glad", "Joyful", "Funny"], "answer": 0},
  {"prompt": "Ba phương án", "options": ["a", "b", "c"], "answer": 0},
  {"prompt": "Phương án trùng", "options": ["a", "A", "b", "c"], "answer": 0},
  {"prompt": "Đáp án ngoài khoảng", "options": ["a", "b", "c", "d"], "answer": 5},
  {"prompt": "  ", "options": ["a", "b", "c", "d"], "answer": 1}
]$$) as j;
select is((select j from t_add), '{"added": 1, "duplicates": 2, "invalid": 4}'::jsonb, 'thêm 1 câu hợp lệ; loại 2 câu trùng/gần trùng và 4 câu sai cấu trúc');
select ok((select source = 'ai' and explain = 'rapid = nhanh' and sources ? 'https://dictionary.cambridge.org' and time_limit >= 15
           from public.questions where prompt like 'Chọn từ đồng nghĩa với "rapid"%'), 'câu AI lưu nguồn, giải thích, nhãn ai, thời gian');
select throws_ok($$ select public.ai_add_questions('toan', 1, '[]') $$, 'P0001', 'invalid_target', 'không thêm câu vào chủ đề tự sinh');
select is((select (j->>'count')::int from (select public.ai_next_batch(60, 5) j) x), 0, 'chọn cặp chủ đề–cấp thiếu câu nhất (0 câu)');
select ok((select jsonb_typeof(j->'recent') = 'array' and jsonb_typeof(j->'examples') = 'array' from (select public.ai_next_batch(60, 5) j) x),
  'kèm danh sách câu gần đây và câu mẫu');
select is(public.ai_next_batch(0, 5), null, 'đủ chỉ tiêu: trả null');
select is((select j->>'topic' from (select public.ai_next_batch(60, 5, 'toan-5-12') j) x), 'toan-5-12', 'có topic: chỉ chọn trong chủ đề đó');
select is(public.ai_next_batch(60, 5, 'khong-co'), null, 'topic không phải kho câu: trả null');
select public.ai_log_usage('deepseek-flash', 100, 200, 300, 5.0, 'test');
select ok((public.ai_next_batch(60, 5)->>'budget_exceeded')::boolean, 'chạm trần 5 USD/tháng: dừng sinh đề');

select * from finish();
rollback;
