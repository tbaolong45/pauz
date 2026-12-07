-- Chạy: npx supabase test db
-- Phần server của extension (feedback 07/12/2026): bình, bỏ cuộc, dừng phiên học khi mở trang blacklist, mã duyệt 6 số.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@ext.vn'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'b@ext.vn'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'c@ext.vn');
update public.profiles set display_name = 'An' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set display_name = 'Bình' where id = 'aaaaaaaa-0000-0000-0000-000000000002';

-- A tạo nhóm, B vào nhóm; C ở ngoài
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
create temp table t_g as select public.create_group('Nhóm test') as id;
reset role;
select set_config('test.invite', (select invite_code from public.groups where id = (select id from t_g)), true);
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;
select public.join_group(current_setting('test.invite'));

-- ===== Bình thời gian =====
reset role;
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
insert into public.daily_stats (user_id, day, tank_seconds) values ('aaaaaaaa-0000-0000-0000-000000000001', private.today(), 100);
set local role authenticated;
select is((public.tick_scroll(30)->>'tank_seconds')::int, 70, 'lướt 30 giây: bình 100 -> 70');
select is((public.tick_scroll(90)->>'tank_seconds')::int, 0, 'bình không âm');
select is((public.ext_state()->>'scroll_seconds')::int, 120, 'giây lướt cộng dồn kể cả khi bình cạn');
select throws_ok($$ select public.tick_scroll(500) $$, 'P0001', 'invalid_seconds', 'chặn số giây vô lý');
select is(jsonb_array_length(public.ext_state()->'friends'), 2, 'ext_state có bảng so sánh với bạn cùng nhóm');

-- ===== Bỏ cuộc =====
select throws_ok($$ select public.give_up('chán quá', '[]') $$, 'P0001', 'reason_too_short', 'lý do phải >= 15 ký tự');
create temp table t_gu as select public.give_up('Mình cần xem tin nhắn lớp gấp', '["Xem tin nhắn","Không"]') as j;
select is((select (j->>'giveups')::int from t_gu), 1, 'bỏ cuộc lần 1');
select ok((select (j->>'giveup_until')::timestamptz > now() + interval '9 minutes' from t_gu), 'được 10 phút');
select is((select count(*)::int from public.messages where meta->>'type' = 'giveup' and meta->>'reason' = 'Mình cần xem tin nhắn lớp gấp'), 1,
  'lý do bỏ cuộc được gửi vào nhóm');
reset role;
update public.daily_stats set tank_seconds = 50 where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
select is((public.tick_scroll(20)->>'tank_seconds')::int, 50, 'trong 10 phút bỏ cuộc không trừ bình');
select throws_ok($$ select public.give_up('Mình cần xem tin nhắn lớp gấp', '[]') $$, 'P0001', 'giveup_active', 'đang trong 10 phút thì không bỏ cuộc tiếp');
reset role;
update public.daily_stats set giveups = 3, giveup_until = now() - interval '1 minute' where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
select throws_ok($$ select public.give_up('Mình cần xem tin nhắn lớp gấp', '[]') $$, 'P0001', 'giveup_limit', 'tối đa 3 lần/ngày');
select is((select count(*)::int from public.giveup_log), 1, 'nhật ký bỏ cuộc của mình đọc được');

-- tin thường không được giả thẻ hệ thống
select throws_ok($$ insert into public.messages (group_id, body, meta) values ((select id from t_g), 'x', '{"type":"giveup"}') $$,
  '42501', null, 'người dùng không tự gắn meta vào tin');

-- ===== Dừng phiên học khi mở trang blacklist =====
create temp table t_s1 as select public.start_study(25) as id;
reset role;
update public.study_sessions set started_at = now() - interval '20 minutes' where id = (select id from t_s1);
set local role authenticated;
create temp table t_v1 as select public.stop_study_violation((select id from t_s1), 'www.facebook.com') as j;
select is((select (j->>'completed')::boolean from t_v1), false, 'vi phạm: phiên không hoàn thành');
select is((select (j->>'total')::int from t_v1), 100, 'vi phạm: chỉ 5đ x 20 phút, không thưởng');
select is((select stop_reason from public.study_sessions where id = (select id from t_s1)), 'Mở www.facebook.com khi đang học', 'lưu lý do dừng');
select is(public.finish_study((select id from t_s1))->>'stop_reason', 'Mở www.facebook.com khi đang học', 'web app đọc lại được lý do dừng');
create temp table t_s2 as select public.start_study(25) as id;
reset role;
update public.study_sessions set started_at = now() - interval '25 minutes' where id = (select id from t_s2);
set local role authenticated;
select is((public.stop_study_violation((select id from t_s2), 'tiktok.com')->>'total')::int, 150, 'đã học đủ giờ rồi mới vi phạm: vẫn tính hoàn thành (125 + 25)');
select ok(public.ext_state()->'open_session' = 'null'::jsonb, 'không còn phiên mở');

-- ===== Mã duyệt 6 số =====
create temp table t_req as select public.request_unlock('pause', 'Mùa thi cần tra tài liệu') as j;
select is((select count(*)::int from public.unlock_requests), 0, 'người xin không đọc được bảng yêu cầu (mã)');
select is((select count(*)::int from public.messages where meta->>'type' = 'unlock_request'), 1, 'yêu cầu được gửi vào nhóm');
select throws_ok($$ select public.issue_unlock_code((select (j->>'id')::uuid from t_req)) $$, 'P0001', 'cannot_self_approve', 'không tự cấp mã cho mình');
select throws_ok($$ select public.redeem_unlock('') $$, 'P0001', 'wait_24h', 'chưa đủ 24 giờ thì không tự mở được');

set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$ select public.issue_unlock_code((select (j->>'id')::uuid from t_req)) $$, 'P0001', 'not_in_group', 'người ngoài nhóm không cấp được mã');

set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}';
create temp table t_code as select public.issue_unlock_code((select (j->>'id')::uuid from t_req)) as j;
select ok((select j->>'code' ~ '^[0-9]{6}$' from t_code), 'bạn cùng nhóm nhận mã 6 số');
select is(public.issue_unlock_code((select (j->>'id')::uuid from t_req))->>'code', (select j->>'code' from t_code), 'cấp lần hai: trả lại mã còn hạn');

set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
select is(public.redeem_unlock(case when (select j->>'code' from t_code) = '000000' then '111111' else '000000' end)->>'ok', 'false', 'sai mã: không mở');
select is(public.redeem_unlock((select j->>'code' from t_code))->>'method', 'code', 'đúng mã: mở khóa');
select is((public.ext_state()->>'protection')::boolean, false, 'chế độ chặn đã tắt');
select is((public.report_uninstall()->>'approved')::boolean, false, 'duyệt tắt chặn tạm thời không phải là duyệt gỡ');
reset role;
update public.protection set changed_at = now() - interval '25 hours' where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
set local role authenticated;
select is((public.ext_state()->>'protection')::boolean, true, 'tắt chặn tạm thời tự hết sau 24 giờ');

select public.enable_protection();
select is((public.ext_state()->>'protection')::boolean, true, 'bật lại chặn không cần mã');
create temp table t_req2 as select public.request_unlock('uninstall', null) as j;
reset role;
update public.unlock_requests set created_at = now() - interval '25 hours' where id = (select (j->>'id')::uuid from t_req2);
set local role authenticated;
select is(public.redeem_unlock('')->>'method', 'wait24h', 'không ai cấp mã: tự mở sau 24 giờ');
select is((select count(*)::int from public.messages where meta->>'type' = 'unlock_done'), 2, 'cả 2 lần mở khóa đều báo nhóm');
select is((public.report_uninstall()->>'approved')::boolean, true, 'được duyệt gỡ: báo nhóm là đã duyệt');
select public.enable_protection();
select public.request_unlock('pause', null);
select public.cancel_unlock();
select throws_ok($$ select public.request_unlock('pause', null) $$, 'P0001', 'too_many_requests', 'tối đa 3 yêu cầu mỗi giờ');

select * from finish();
rollback;
