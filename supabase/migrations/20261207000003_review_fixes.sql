-- Sửa theo code review (07/12/2026):
-- 1. Duyệt "tắt chặn tạm thời" (pause) tự hết sau 24 giờ; chỉ duyệt "gỡ" mới làm report_uninstall báo là đã duyệt.
-- 2. Học đủ giờ rồi mới bị báo vi phạm thì vẫn tính hoàn thành.
-- 3. Cấp mã lần hai trả lại mã còn hạn; giới hạn 3 yêu cầu / giờ để không spam nhóm.

alter table public.protection add column kind text check (kind in ('pause', 'uninstall'));

create or replace function private.protection_on(uid uuid) returns boolean language sql stable
as $$ select coalesce((select enabled or (kind = 'pause' and changed_at < now() - interval '24 hours')
                       from public.protection where user_id = uid), true) $$;

create or replace function private.close_study(p_session uuid, p_stop_reason text) returns jsonb language plpgsql
as $$
declare
  uid uuid := auth.uid();
  s public.study_sessions; elapsed int; planned_s int; done boolean; grp boolean := false;
  cap_left int; res jsonb;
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

  perform private.ensure_today(uid);
  select 18000 - study_seconds into cap_left from public.daily_stats where user_id = uid and day = private.today() for update;
  res := private.study_points(s.planned_min, elapsed, cap_left, done, grp)
    || jsonb_build_object('completed', done, 'group_bonus', grp, 'cap_reached', cap_left <= 0, 'stop_reason', p_stop_reason);

  update public.study_sessions set ended_at = now(), completed = done, points = (res->>'total')::int, group_bonus = grp,
    stop_reason = p_stop_reason, result = res
    where id = s.id;
  update public.daily_stats set study_seconds = study_seconds + (res->>'counted_s')::int
    where user_id = uid and day = private.today();
  if (res->>'total')::int > 0 then perform private.credit(uid, (res->>'total')::int, false); end if;
  return res;
end $$;

create or replace function public.request_unlock(p_kind text, p_reason text default null) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); r unlock_requests;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_kind not in ('pause', 'uninstall') then raise exception 'invalid_kind'; end if;
  if not private.protection_on(uid) then raise exception 'already_unlocked'; end if;
  select * into r from unlock_requests where user_id = uid and approved_at is null;
  if not found then
    -- chống spam nhóm bằng hủy / gửi lại liên tục
    if (select count(*) from messages where user_id = uid and meta->>'type' = 'unlock_request' and created_at > now() - interval '1 hour') >= 3 then
      raise exception 'too_many_requests';
    end if;
    insert into unlock_requests (user_id, kind, reason) values (uid, p_kind, nullif(left(btrim(coalesce(p_reason, '')), 200), ''))
      returning * into r;
    perform private.post_group(uid,
      private.name_of(uid) || ' xin mã duyệt để ' || case p_kind when 'pause' then 'tắt chặn mạng xã hội' else 'gỡ extension Pauz' end,
      jsonb_build_object('type', 'unlock_request', 'request_id', r.id, 'kind', p_kind, 'reason', r.reason));
  end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'created_at', r.created_at, 'auto_at', r.created_at + interval '24 hours',
    'code_issued', r.code is not null, 'has_group', exists (select 1 from group_members where user_id = uid));
end $$;

create or replace function public.issue_unlock_code(p_request uuid) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); r unlock_requests; c text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into r from unlock_requests where id = p_request for update;
  if not found or r.approved_at is not null then raise exception 'request_closed'; end if;
  if r.user_id = uid then raise exception 'cannot_self_approve'; end if;
  if not exists (select 1 from group_members a join group_members b using (group_id) where a.user_id = uid and b.user_id = r.user_id) then
    raise exception 'not_in_group';
  end if;
  -- mã cũ còn hạn thì trả lại mã đó (bạn thứ hai bấm, hoặc người cấp tải lại trang) để mã đã gửi không bị vô hiệu
  if r.code is not null and r.code_expires > now() then
    return jsonb_build_object('code', r.code, 'expires_at', r.code_expires);
  end if;
  c := lpad(floor(random() * 1000000)::int::text, 6, '0');
  update unlock_requests set code = c, code_expires = now() + interval '10 minutes', issued_by = uid, attempts = 0 where id = r.id;
  perform private.post_group(uid, private.name_of(uid) || ' đã cấp mã duyệt cho ' || private.name_of(r.user_id),
    jsonb_build_object('type', 'unlock_code', 'request_id', r.id));
  return jsonb_build_object('code', c, 'expires_at', now() + interval '10 minutes');
end $$;

create or replace function public.redeem_unlock(p_code text default null) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); r unlock_requests; method text; c text := btrim(coalesce(p_code, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into r from unlock_requests where user_id = uid and approved_at is null for update;
  if not found then raise exception 'no_request'; end if;
  if c = '' then
    if now() < r.created_at + interval '24 hours' then raise exception 'wait_24h'; end if;
    method := 'wait24h';
  else
    if r.attempts >= 5 then raise exception 'too_many_attempts'; end if;
    if r.code is null then raise exception 'no_code_yet'; end if;
    if now() > r.code_expires then raise exception 'code_expired'; end if;
    if r.code <> c then
      update unlock_requests set attempts = attempts + 1 where id = r.id;
      return jsonb_build_object('ok', false, 'error', 'wrong_code', 'attempts_left', 4 - r.attempts);
    end if;
    method := 'code';
  end if;
  update unlock_requests set approved_at = now(), approved_by = method where id = r.id;
  insert into protection (user_id, enabled, changed_at, kind) values (uid, false, now(), r.kind)
    on conflict (user_id) do update set enabled = false, changed_at = now(), kind = r.kind;
  perform private.post_group(uid, private.name_of(uid) ||
    case method when 'code' then ' đã được duyệt và tạm tắt chặn' else ' đã tự mở khóa sau 24 giờ chờ' end,
    jsonb_build_object('type', 'unlock_done', 'request_id', r.id, 'method', method));
  return jsonb_build_object('ok', true, 'method', method);
end $$;

create or replace function public.report_uninstall() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); posted boolean := false;
  -- chỉ tính là đã duyệt khi được duyệt đúng việc gỡ (duyệt "tắt chặn tạm thời" không phải là duyệt gỡ)
  ok boolean := exists (select 1 from protection where user_id = uid and not enabled and kind = 'uninstall');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from messages where user_id = uid and meta->>'type' = 'uninstall' and created_at > now() - interval '10 minutes') then
    posted := private.post_group(uid, private.name_of(uid) ||
      case when ok then ' đã gỡ extension Pauz (đã được nhóm duyệt)' else ' đã gỡ extension Pauz khi CHƯA được nhóm duyệt' end,
      jsonb_build_object('type', 'uninstall', 'approved', ok));
  end if;
  return jsonb_build_object('approved', ok, 'posted', posted);
end $$;

-- ===== Quyền gọi hàm (hàm mới tạo cần revoke lại) =====
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.today(), private.achieved(public.daily_stats), private.in_group(uuid), private.in_room(uuid),
  private.shares_space(uuid), private.can_see_message(bigint) to authenticated;
revoke execute on all functions in schema public from public, anon;
