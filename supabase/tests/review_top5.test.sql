-- Chạy: npx supabase test db
-- Sửa theo review 26/12/2026: hồ sơ riêng tư, rời phòng khi đang học, ngày tính điểm học, streak nhóm khi có người mới.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
  ('dddddddd-0000-0000-0000-000000000001', 'a@top5.vn'),
  ('dddddddd-0000-0000-0000-000000000002', 'b@top5.vn'),
  ('dddddddd-0000-0000-0000-000000000003', 'c@top5.vn'),
  ('dddddddd-0000-0000-0000-000000000004', 'd@top5.vn');
update public.profiles set display_name = 'An', avatar_icon = 'cat', under16 = true, parent_consent = true, goal = 'bí mật'
  where id = 'dddddddd-0000-0000-0000-000000000001';

-- A và B cùng nhóm, cùng phòng; C chỉ cùng phòng; D là người ngoài
insert into public.groups (id, name, invite_code, created_at) values
  ('dddddddd-0000-0000-0000-0000000000a0', 'Nhóm', 'TOP5G1', now() - interval '10 days');
insert into public.group_members (group_id, user_id, joined_at) values
  ('dddddddd-0000-0000-0000-0000000000a0', 'dddddddd-0000-0000-0000-000000000001', now() - interval '10 days'),
  ('dddddddd-0000-0000-0000-0000000000a0', 'dddddddd-0000-0000-0000-000000000002', now() - interval '10 days');
insert into public.study_rooms (id, name, code) values ('dddddddd-0000-0000-0000-0000000000b0', 'Phòng', 'TOP5R1');
insert into public.room_members (room_id, user_id) values
  ('dddddddd-0000-0000-0000-0000000000b0', 'dddddddd-0000-0000-0000-000000000001'),
  ('dddddddd-0000-0000-0000-0000000000b0', 'dddddddd-0000-0000-0000-000000000002'),
  ('dddddddd-0000-0000-0000-0000000000b0', 'dddddddd-0000-0000-0000-000000000003');

-- ===== 1. Hồ sơ đầy đủ chỉ chủ tài khoản đọc được =====
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.profiles where id = 'dddddddd-0000-0000-0000-000000000001'), 0, 'người cùng phòng không đọc được hồ sơ (under16, goal...)');
select is((select count(*)::int from public.profiles), 1, 'vẫn đọc được hồ sơ của chính mình');
select is((select p->>'display_name' from public.room_people('dddddddd-0000-0000-0000-0000000000b0') r(p) where p->>'user_id' = 'dddddddd-0000-0000-0000-000000000001'),
  'An', 'room_people trả tên để hiển thị');
select is((select array_agg(k order by k) from (select distinct jsonb_object_keys(p) k from public.room_people('dddddddd-0000-0000-0000-0000000000b0') r(p)) x),
  array['avatar_color', 'avatar_icon', 'avatar_photo_at', 'display_name', 'user_id'], 'room_people chỉ trả các trường hiển thị');
reset role;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.profiles where id = 'dddddddd-0000-0000-0000-000000000001'), 0, 'bạn cùng nhóm cũng không đọc được hồ sơ');
select is(jsonb_array_length(public.group_overview()->'members'), 2, 'bảng nhóm vẫn hiện đủ thành viên');
reset role;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000004","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from public.room_people('dddddddd-0000-0000-0000-0000000000b0')), 0, 'người ngoài phòng không xem được thành viên');
reset role;
set local role anon;
select throws_ok($$ select public.room_people('dddddddd-0000-0000-0000-0000000000b0') $$, '42501', null, 'chưa đăng nhập thì không gọi được room_people');

-- ===== 2. Rời phòng khi đang học: phiên được chốt, bắt đầu được phiên mới =====
reset role;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;
create temp table t_left as select public.start_study(25, 'dddddddd-0000-0000-0000-0000000000b0') as id;
reset role;
update public.study_sessions set started_at = now() - interval '10 minutes' where id = (select id from t_left);
set local role authenticated;
select lives_ok($$ select public.leave_room('dddddddd-0000-0000-0000-0000000000b0') $$, 'rời phòng khi đang học');
select ok(public.my_summary()->'open_session' = 'null'::jsonb, 'không còn phiên mở bị kẹt');
select is((select points from public.study_sessions where id = (select id from t_left)), 50, 'vẫn nhận điểm 10 phút đã học, không thưởng');
create temp table t_next as select public.start_study(15) as id;
select isnt((select id from t_next), (select id from t_left), 'bắt đầu được phiên mới');
-- rời phòng khác không được đụng tới phiên đang học ở nơi khác
select public.leave_room('dddddddd-0000-0000-0000-0000000000b0');
select is((public.my_summary()->'open_session'->>'id')::uuid, (select id from t_next), 'rời phòng không dừng phiên học một mình');
select public.finish_study((select id from t_next));

-- ===== 3. Điểm học tính cho ngày phiên kết thúc theo kế hoạch, không phải ngày mở lại app =====
create temp table t_old as select public.start_study(45) as id;
reset role;
update public.study_sessions set started_at = now() - interval '2 days' where id = (select id from t_old);
create temp table t_day as select ((now() - interval '2 days' + interval '45 minutes') at time zone 'Asia/Ho_Chi_Minh')::date as d;
grant select on t_day to authenticated;
create temp table t_before as select points, study_seconds from public.daily_stats
  where user_id = 'dddddddd-0000-0000-0000-000000000003' and day = private.today();
grant select on t_before to authenticated;
set local role authenticated;
create temp table t_res as select public.finish_study((select id from t_old)) as j;
select is((select (j->>'total')::int from t_res), 300, 'phiên 45 phút: 300 điểm');
select is((select (j->>'day')::date from t_res), (select d from t_day), 'kết quả cho biết ngày được tính');
select is((select points from public.daily_stats where day = (select d from t_day)), 300, 'điểm vào đúng ngày đã học');
select is((select study_seconds from public.daily_stats where day = (select d from t_day)), 2700, 'thời gian học vào đúng ngày đã học');
select is((select (points, study_seconds) from public.daily_stats where day = private.today()), (select (points, study_seconds) from t_before), 'hôm nay không được cộng nhờ phiên cũ');
-- mức 5 giờ của ngày cũ được dùng, không phải của hôm nay
reset role;
update public.daily_stats set study_seconds = 18000 where user_id = 'dddddddd-0000-0000-0000-000000000003' and day = private.today();
set local role authenticated;
create temp table t_old2 as select public.start_study(25) as id;
reset role;
update public.study_sessions set started_at = now() - interval '2 days' where id = (select id from t_old2);
set local role authenticated;
select is((public.finish_study((select id from t_old2))->>'total')::int, 150, 'mức 5 giờ tính theo ngày đã học');

-- ===== 4. Người mới vào không làm mất streak nhóm đã có =====
reset role;
insert into public.daily_stats (user_id, day, points)
  select u, private.today() - o, 400 from generate_series(1, 5) o,
    unnest(array['dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002']::uuid[]) u;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 5, 'streak nhóm trước khi có người mới');
reset role;
insert into public.group_members (group_id, user_id) values ('dddddddd-0000-0000-0000-0000000000a0', 'dddddddd-0000-0000-0000-000000000004');
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 5, 'người mới vào hôm nay không làm mất streak');
reset role;
update public.group_members set joined_at = now() - interval '1 day' where user_id = 'dddddddd-0000-0000-0000-000000000004';
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 5, 'ngày vào nhóm chưa tính cho người mới');
reset role;
update public.group_members set joined_at = now() - interval '2 days' where user_id = 'dddddddd-0000-0000-0000-000000000004';
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 0, 'từ ngày hôm sau, người mới không đạt thì mất streak (quyết định 37)');
reset role;
update public.group_members set joined_at = now() - interval '10 days' where user_id = 'dddddddd-0000-0000-0000-000000000004';
update public.groups set created_at = now() - interval '1 day' where id = 'dddddddd-0000-0000-0000-0000000000a0';
update public.group_members set joined_at = now() - interval '1 day' where group_id = 'dddddddd-0000-0000-0000-0000000000a0';
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 0, 'ngày lập nhóm: mọi thành viên đều tính, không được streak miễn phí');

reset role;
update public.groups set created_at = now() - interval '10 days' where id = 'dddddddd-0000-0000-0000-0000000000a0';
delete from public.group_members where group_id = 'dddddddd-0000-0000-0000-0000000000a0' and user_id <> 'dddddddd-0000-0000-0000-000000000001';
update public.group_members set joined_at = now() where group_id = 'dddddddd-0000-0000-0000-0000000000a0';
set local role authenticated;
select is((public.group_overview()->>'group_streak')::int, 0, 'người cũ rời hết: người mới không được hưởng streak các ngày trước');

select * from finish();
rollback;
