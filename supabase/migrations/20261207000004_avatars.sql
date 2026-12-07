-- Avatar (feedback 07/12/2026, quyết định 69): chọn hình có sẵn hoặc tải ảnh lên.
-- Ảnh tải lên chỉ bạn cùng nhóm xem được; người cùng phòng học / buddy ẩn danh chỉ thấy hình có sẵn.
alter table public.profiles
  add column avatar_icon text check (avatar_icon ~ '^[a-z0-9-]{1,24}$'),  -- null = chữ cái đầu của tên
  add column avatar_photo_at timestamptz;                                -- null = không có ảnh; đổi giá trị = ảnh mới

-- other là tên thư mục (text) để không phải ép kiểu uuid trong policy
create function private.same_group(other text) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.group_members a join public.group_members b using (group_id)
                     where a.user_id = auth.uid() and b.user_id::text = other) $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/webp', 'image/jpeg', 'image/png']);

-- Ảnh ở avatars/<user id>/avatar. Chỉ chủ ảnh ghi; chủ ảnh hoặc bạn cùng nhóm xem (bucket riêng tư, dùng signed URL).
create policy "avatar: xem của mình hoặc bạn cùng nhóm" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or private.same_group((storage.foldername(name))[1])));
create policy "avatar: tải lên vào thư mục của mình" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar: thay ảnh của mình" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatar: xóa ảnh của mình" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Bảng nhóm trả thêm avatar_icon / avatar_photo_at
create or replace function public.group_overview() returns jsonb language plpgsql security definer set search_path = public, private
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
          'avatar_icon', p.avatar_icon, 'avatar_photo_at', p.avatar_photo_at,
          'week_points', private.week_points(p.id, p.id = top1),
          'today_points', coalesce((select s.points from daily_stats s where s.user_id = p.id and s.day = private.today()), 0),
          'streak', private.streak_of(p.id),
          'top1_last_week', coalesce(p.id = top1, false)) as m
        from group_members gm join profiles p on p.id = gm.user_id where gm.group_id = g.id
      ) t));
end $$;

-- ===== Quyền gọi hàm (hàm mới tạo cần revoke lại) =====
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.today(), private.achieved(public.daily_stats), private.in_group(uuid), private.in_room(uuid),
  private.shares_space(uuid), private.can_see_message(bigint), private.same_group(text) to authenticated;
revoke execute on all functions in schema public from public, anon;
