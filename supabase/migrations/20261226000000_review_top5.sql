-- Sửa theo review 26/12/2026:
-- 1. Hồ sơ đầy đủ (under16, parent_consent, goal...) chỉ chủ tài khoản đọc được; phòng học lấy tên và avatar qua room_people.
-- 2. Rời phòng khi đang học thì chốt luôn phiên đó (trước đây phiên bị kẹt, không bắt đầu được phiên mới).
-- 3. Điểm học tính cho ngày phiên kết thúc, không phải ngày mở lại app.
-- 4. Người mới vào nhóm không làm mất streak nhóm của những ngày trước đó.
-- THỨ TỰ DEPLOY: đưa web mới lên trước, rồi mới db push. Web cũ đọc profiles trực tiếp nên trang phòng học sẽ lỗi sau migration này.

-- ===== 1. Hồ sơ =====
drop policy "xem hồ sơ mình hoặc bạn cùng nhóm/phòng" on public.profiles;
create policy "xem hồ sơ của mình" on public.profiles for select to authenticated using (id = auth.uid());
drop function private.shares_space(uuid);

create function public.room_people(p_room uuid) returns setof jsonb language sql stable security definer set search_path = public, private
as $$
  select jsonb_build_object('user_id', p.id, 'display_name', p.display_name, 'avatar_color', p.avatar_color,
    'avatar_icon', p.avatar_icon, 'avatar_photo_at', p.avatar_photo_at)
  from room_members rm join profiles p on p.id = rm.user_id
  where rm.room_id = p_room and private.in_room(p_room)
$$;

-- ===== 2. Rời phòng =====
create or replace function public.leave_room(p_room uuid) returns void language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); sid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select id into sid from study_sessions where user_id = uid and room_id = p_room and ended_at is null;
  if found then perform private.close_study(sid, null); end if;
  delete from room_members where room_id = p_room and user_id = uid;
end $$;

-- phiên đang kẹt từ trước (đã rời phòng): chuyển thành phiên một mình để trang Học tập chốt được
update public.study_sessions s set room_id = null
  where s.ended_at is null and s.room_id is not null
    and not exists (select 1 from public.room_members m where m.room_id = s.room_id and m.user_id = s.user_id);

-- ===== 3. Ngày tính điểm học =====
create or replace function private.close_study(p_session uuid, p_stop_reason text) returns jsonb language plpgsql
as $$
declare
  uid uuid := auth.uid();
  s public.study_sessions; elapsed int; planned_s int; done boolean; grp boolean := false;
  cap_left int; res jsonb; d date;
begin
  select * into s from public.study_sessions where id = p_session and user_id = uid for update;
  if not found then raise exception 'session_not_found'; end if;
  if s.ended_at is not null then
    return coalesce(s.result, jsonb_build_object('total', s.points, 'completed', s.completed, 'group_bonus', s.group_bonus))
      || jsonb_build_object('already', true);
  end if;

  elapsed := extract(epoch from now() - s.started_at)::int;
  planned_s := s.planned_min * 60;
  -- đã học đủ giờ thì là hoàn thành, kể cả khi extension báo vi phạm sau đó (vd. đóng tab web, hết giờ rồi mới mở MXH)
  done := elapsed >= planned_s - 5;

  if s.room_id is not null and done then
    -- ponytail: tính cả phiên còn đang chạy (người đó có thể bỏ ngang sau); chốt lại cuối phiên nếu cần chặt hơn
    grp := exists (
      select 1 from public.study_sessions o
      where o.room_id = s.room_id and o.user_id <> uid
        and (o.completed or o.ended_at is null)
        and extract(epoch from least(o.started_at + make_interval(mins => o.planned_min), s.started_at + make_interval(mins => s.planned_min))
                               - greatest(o.started_at, s.started_at)) >= 0.8 * planned_s);
  end if;

  -- tính cho ngày phiên dừng, hoặc ngày hết giờ theo kế hoạch nếu chốt muộn (đóng tab, hôm sau mới mở lại)
  d := (least(now(), s.started_at + make_interval(mins => s.planned_min)) at time zone 'Asia/Ho_Chi_Minh')::date;
  insert into public.daily_stats (user_id, day) values (uid, d) on conflict do nothing;
  select 18000 - study_seconds into cap_left from public.daily_stats where user_id = uid and day = d for update;
  res := private.study_points(s.planned_min, elapsed, cap_left, done, grp)
    || jsonb_build_object('completed', done, 'group_bonus', grp, 'cap_reached', cap_left <= 0, 'stop_reason', p_stop_reason, 'day', d);

  update public.study_sessions set ended_at = now(), completed = done, points = (res->>'total')::int, group_bonus = grp,
    stop_reason = p_stop_reason, result = res
    where id = s.id;
  update public.daily_stats set study_seconds = study_seconds + (res->>'counted_s')::int,
    wallet = wallet + (res->>'total')::int, points = points + (res->>'total')::int
    where user_id = uid and day = d;
  return res;
end $$;

-- ===== 4. Streak nhóm =====
create or replace function public.group_overview() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid(); g groups; top1 uuid; lw date := private.week_start(private.today()) - 7;
  d date := private.today(); gs int := 0;
  g_day date;
begin
  select gr.* into g from groups gr join group_members m on m.group_id = gr.id where m.user_id = uid;
  if not found then return null; end if;
  -- ngày vào nhóm sớm nhất trong các thành viên hiện tại: trước ngày đó không còn ai để xét
  select min((m.joined_at at time zone 'Asia/Ho_Chi_Minh')::date) into g_day from group_members m where m.group_id = g.id;

  select m.user_id into top1 from group_members m
    join daily_stats s on s.user_id = m.user_id and s.day between lw and lw + 6
  where m.group_id = g.id group by m.user_id having sum(s.points) > 0
  order by sum(s.points) desc limit 1;

  -- streak nhóm: ngày nào mọi thành viên đều đạt; hôm nay chỉ tính nếu đã đạt
  -- người mới tính từ hôm sau ngày vào nhóm (riêng ngày đầu tiên g_day thì tính người vào đúng ngày đó)
  -- ponytail: không lưu lịch sử thành viên, nên người đã rời nhóm không còn ảnh hưởng tới các ngày cũ
  if not exists (select 1 from group_members m where m.group_id = g.id and ((m.joined_at at time zone 'Asia/Ho_Chi_Minh')::date < d or (m.joined_at at time zone 'Asia/Ho_Chi_Minh')::date = g_day) and not exists (
       select 1 from daily_stats s where s.user_id = m.user_id and s.day = d and private.achieved(s))) then gs := 1; end if;
  loop
    d := d - 1;
    exit when d < g_day or exists (
      select 1 from group_members m where m.group_id = g.id and ((m.joined_at at time zone 'Asia/Ho_Chi_Minh')::date < d or (m.joined_at at time zone 'Asia/Ho_Chi_Minh')::date = g_day) and not exists (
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
  private.can_see_message(bigint), private.same_group(text), private.topic_ready(text) to authenticated;
revoke execute on function public.room_people(uuid) from public, anon;
grant execute on function public.room_people(uuid) to authenticated;
