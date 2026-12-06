-- Chạy: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- ===== Hàm thuần =====
select is(private.quiz_points(1, 0), 8, 'cấp 1 nhanh: 5 x1.5 = 7.5 -> 8');
select is(private.quiz_points(4, 5000), 30, 'cấp 4 <=5s: 30');
select is(private.quiz_points(3, 8000), 18, 'cấp 3 <=10s: 15 x1.2');
select is(private.quiz_points(2, 14000), 10, 'cấp 2 <=15s: x1.0');
select is(private.quiz_points(2, 15001), 0, 'quá 15s: 0');
select is(private.combo_bonus(3) + private.combo_bonus(5) + private.combo_bonus(10) + private.combo_bonus(4), 35, 'combo 3/5/10 = 5/10/20');
select is(private.conversion_cost(0, 15), 900, '15 phút đầu: 60đ/phút');
select is(private.conversion_cost(14, 2), 140, 'qua bậc: 60 + 80');
select is(private.conversion_cost(30, 15), 1500, 'bậc 3: 100đ/phút');
select is((private.study_points(25, 1500, 18000, true, false)->>'total')::int, 150, '25 phút trọn: 125 + 25');
select is((private.study_points(25, 600, 18000, false, false)->>'total')::int, 50, 'dừng sớm 10 phút: 50, không thưởng');
select is((private.study_points(45, 2700, 18000, true, true)->>'total')::int, 330, '45 phút nhóm: (225 + 75) x1.1');
select is((private.study_points(25, 1500, 0, true, false)->>'total')::int, 0, 'quá 5 giờ: không cộng');

-- ===== Luồng thật với 2 người dùng =====
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@test.vn'),
  ('22222222-2222-2222-2222-222222222222', 'b@test.vn');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is((select count(*)::int from public.questions), 0, 'client không đọc được bảng câu hỏi (đáp án)');
select throws_ok($$ select private.credit('11111111-1111-1111-1111-111111111111', 9999, true) $$, '42501', null, 'client không tự cộng điểm được');
select is((public.my_summary()->'today'->>'wallet')::int, 0, 'ví ban đầu 0');
update public.daily_stats set wallet = 9999;
select is((public.my_summary()->'today'->>'wallet')::int, 0, 'client không sửa ví được (RLS)');

create temp table t_round as select public.start_round('toan') as id;
create temp table t_item as select public.next_item((select id from t_round)) as j;
select ok((select j ? 'prompt' and not j ? 'answer' from t_item), 'next_item không trả đáp án');

-- đáp án đúng ngay (cùng giao dịch => 0ms => x1.5); câu cấp 1
reset role;
create temp table t_ans_idx as select answer from public.round_items where round_id = (select id from t_round) and idx = 0;
grant select on t_ans_idx to authenticated;
set local role authenticated;
create temp table t_res as select public.answer_item((select id from t_round), 0, (select answer from t_ans_idx)) as j;
select is((select (j->>'points')::int from t_res), 8, 'trả lời đúng cấp 1 nhanh: 8 điểm');
select throws_ok($$ select public.answer_item((select id from t_round), 0, 0) $$, 'P0001', 'already_answered', 'không trả lời lại được');
select is((public.my_summary()->'today'->>'wallet')::int, 8, 'điểm vào ví');
select throws_ok($$ select public.convert_points(5) $$, 'P0001', 'not_enough_points', 'thiếu điểm thì không đổi được');

-- nạp điểm (giả lập) rồi đổi
reset role;
update public.daily_stats set wallet = 2000 where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select is((public.convert_points(20)->>'cost')::int, 1300, 'đổi 20 phút: 15x60 + 5x80');
select throws_ok($$ select public.convert_points(30) $$, 'P0001', 'daily_limit', 'hạn mức ngày mặc định 45 phút');
update public.profiles set daily_limit_min = 90;
select throws_ok($$ select public.convert_points(30) $$, 'P0001', 'tank_full', 'bình tối đa 45 phút');

-- phòng học: A tạo phòng + bắt đầu 25', B vào cùng lúc
create temp table t_room as select public.create_room('Ôn thi') as id;
create temp table t_sa as select public.start_study(25, (select id from t_room)) as id;
reset role;
select set_config('test.code', (select code from public.study_rooms where id = (select id from t_room)), true);
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
set local role authenticated;
select public.join_room(current_setting('test.code'));
create temp table t_sb as select public.start_study(15, (select id from t_room)) as id;  -- bị ép theo phiên chung 25'
reset role;
select is((select planned_min from public.study_sessions where id = (select id from t_sb)), 25, 'vào phòng đang chạy: theo thời lượng chung');
update public.study_sessions set started_at = now() - interval '25 minutes' where room_id = (select id from t_room);
set local role authenticated;
select is((public.finish_study((select id from t_sb))->>'total')::int, 165, 'học nhóm trọn 25 phút: 150 x1.1');

-- A dừng sớm sau 10 phút ở phiên riêng
reset role;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
update public.study_sessions set ended_at = now(), completed = true where id = (select id from t_sa);
set local role authenticated;
create temp table t_solo as select public.start_study(25) as id;
reset role;
update public.study_sessions set started_at = now() - interval '10 minutes' where id = (select id from t_solo);
set local role authenticated;
select is((public.finish_study((select id from t_solo))->>'total')::int, 50, 'dừng sớm: 10 phút x5');
select is(public.finish_study((select id from t_solo))->>'already', 'true', 'chốt lại lần 2 không cộng thêm');

select * from finish();
rollback;
