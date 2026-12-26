-- Chạy: npx supabase test db
-- Avatar (quyết định 69): ảnh tải lên chỉ bạn cùng nhóm xem được; người ngoài nhóm (cùng phòng học, buddy) thì không.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'a@avt.vn'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@avt.vn'),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'c@avt.vn');

-- A tạo nhóm, B vào nhóm; C chỉ học chung phòng với A
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}';
create temp table t_g as select public.create_group('Nhóm avatar') as id;
reset role;
select set_config('test.invite', (select invite_code from public.groups where id = (select id from t_g)), true);
insert into public.study_rooms (id, name, code) values ('bbbbbbbb-0000-0000-0000-0000000000aa', 'Phòng', 'AVT001');
insert into public.room_members (room_id, user_id) values
  ('bbbbbbbb-0000-0000-0000-0000000000aa', 'bbbbbbbb-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-0000000000aa', 'bbbbbbbb-0000-0000-0000-000000000003');
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;
select public.join_group(current_setting('test.invite'));

-- ===== A tải ảnh và chọn hình =====
reset role;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}';
set local role authenticated;
select lives_ok($$ insert into storage.objects (bucket_id, name, owner) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000001/avatar', auth.uid()) $$,
  'tải ảnh vào thư mục của mình');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner) values ('avatars', 'bbbbbbbb-0000-0000-0000-000000000002/avatar', auth.uid()) $$,
  '42501', null, 'không tải được vào thư mục người khác');
select lives_ok($$ update public.profiles set avatar_icon = 'cat', avatar_photo_at = now() where id = auth.uid() $$, 'chọn hình con mèo');
select throws_ok($$ update public.profiles set avatar_icon = '<script>' where id = auth.uid() $$, '23514', null, 'tên hình lạ bị chặn');

-- ===== Ai xem được ảnh =====
reset role;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000002","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'bạn cùng nhóm (B) xem được ảnh của A');
select is((select m->>'avatar_icon' from jsonb_array_elements(public.group_overview()->'members') m where m->>'id' = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'cat', 'bảng nhóm trả về hình đã chọn');
update storage.objects set name = 'bbbbbbbb-0000-0000-0000-000000000002/avatar' where bucket_id = 'avatars';

reset role;
set local request.jwt.claims = '{"sub":"bbbbbbbb-0000-0000-0000-000000000003","role":"authenticated"}';
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'người chỉ học chung phòng (C) không xem được ảnh');
select is((select p->>'avatar_icon' from public.room_people('bbbbbbbb-0000-0000-0000-0000000000aa') r(p) where p->>'user_id' = 'bbbbbbbb-0000-0000-0000-000000000001'), 'cat', 'C vẫn thấy hình có sẵn của A');

reset role;
select is((select name from storage.objects where bucket_id = 'avatars'), 'bbbbbbbb-0000-0000-0000-000000000001/avatar', 'B không sửa được ảnh của A');

-- anon không xem được gì
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'người chưa đăng nhập không xem được ảnh');

select * from finish();
rollback;
