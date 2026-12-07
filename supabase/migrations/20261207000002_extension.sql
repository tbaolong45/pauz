-- Feedback 07/12/2026 – phần server cho extension trình duyệt:
--   * trừ bình khi lướt 4 MXH, nhắc khi hết hạn mức ngày, bỏ cuộc (10 phút, 3 lần/ngày) + gửi trạng thái vào nhóm
--   * đang học mà mở trang trong blacklist: cảnh báo 5 giây rồi dừng phiên (extension gọi stop_study_violation)
--   * mã duyệt 6 số từ bạn cùng nhóm khi muốn tắt chặn / gỡ extension (chờ 24 giờ nếu không ai cấp)
-- Quy tắc: docs/DECISIONS.md mục C, D, F, J.

alter table public.daily_stats add column giveup_until timestamptz;  -- đang trong 10 phút bỏ cuộc
alter table public.messages add column meta jsonb;                    -- thẻ hệ thống: giveup, unlock_request, ...
alter table public.study_sessions
  add column stop_reason text,   -- vd. "Mở facebook.com khi đang học"
  add column result jsonb;       -- kết quả lúc chốt, trả lại khi gọi finish_study lần nữa

-- Người dùng không tự gắn meta (giả thẻ hệ thống) vào tin thường
drop policy "gửi tin vào nhóm/phòng mình" on public.messages;
create policy "gửi tin vào nhóm/phòng mình" on public.messages for insert to authenticated
  with check (user_id = auth.uid() and kind = 'text' and meta is null
    and ((group_id is not null and private.in_group(group_id)) or (room_id is not null and private.in_room(room_id))));

create table public.giveup_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  reason text not null check (char_length(reason) between 15 and 300),
  answers jsonb not null default '[]'
);
create index on public.giveup_log (user_id, id desc);

create table public.protection (
  user_id uuid primary key references public.profiles on delete cascade,
  enabled boolean not null default true,
  changed_at timestamptz not null default now()
);

create table public.unlock_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('pause', 'uninstall')),
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  code text,
  code_expires timestamptz,
  issued_by uuid references public.profiles on delete set null,
  attempts int not null default 0,
  approved_at timestamptz,
  approved_by text check (approved_by in ('code', 'wait24h'))
);
create unique index on public.unlock_requests (user_id) where approved_at is null;  -- 1 yêu cầu mở / người

alter table public.giveup_log enable row level security;
alter table public.protection enable row level security;
alter table public.unlock_requests enable row level security;  -- không policy: người xin không đọc được mã
create policy "xem nhật ký bỏ cuộc của mình" on public.giveup_log for select to authenticated using (user_id = auth.uid());
create policy "xem chế độ chặn của mình" on public.protection for select to authenticated using (user_id = auth.uid());

-- ===== Helpers =====
create function private.name_of(uid uuid) returns text language sql stable
as $$ select display_name from public.profiles where id = uid $$;

-- Đăng thẻ hệ thống vào nhóm của uid (không có nhóm thì không làm gì). Trả true nếu đã đăng.
create function private.post_group(uid uuid, p_body text, p_meta jsonb) returns boolean language plpgsql
as $$
begin
  insert into public.messages (group_id, user_id, kind, body, meta)
  select gm.group_id, uid, 'system', left(p_body, 1000), p_meta from public.group_members gm where gm.user_id = uid;
  return found;
end $$;

create function private.protection_on(uid uuid) returns boolean language sql stable
as $$ select coalesce((select enabled from public.protection where user_id = uid), true) $$;

-- ===== Trạng thái cho extension =====
create function public.ext_state() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); s daily_stats; p profiles; gid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.ensure_today(uid);
  select * into s from daily_stats where user_id = uid and day = private.today();
  select * into p from profiles where id = uid;
  select group_id into gid from group_members where user_id = uid;
  return jsonb_build_object(
    'server_now', now(),
    'name', p.display_name,
    'tank_seconds', s.tank_seconds,
    'scroll_seconds', s.scroll_seconds,
    'wallet', s.wallet,
    'minutes_converted', s.minutes_converted,
    'limit_minutes', p.daily_limit_min,
    'giveups', s.giveups,
    'giveup_until', s.giveup_until,
    'protection', private.protection_on(uid),
    'open_session', (select jsonb_build_object('id', id, 'planned_min', planned_min, 'started_at', started_at, 'room_id', room_id)
                     from study_sessions where user_id = uid and ended_at is null),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('body', body, 'done', done) order by id)
                       from daily_tasks where user_id = uid and day = private.today()), '[]'),
    'group', (select name from groups where id = gid),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object('name', pr.display_name, 'me', pr.id = uid,
               'scroll_min', coalesce(x.scroll_seconds, 0) / 60, 'points', coalesce(x.points, 0))
             order by coalesce(x.scroll_seconds, 0))
      from group_members gm join profiles pr on pr.id = gm.user_id
      left join daily_stats x on x.user_id = gm.user_id and x.day = private.today()
      where gm.group_id = gid), '[]'),
    'last_reasons', coalesce((select jsonb_agg(reason) from
                      (select reason from giveup_log where user_id = uid order by id desc limit 3) r), '[]'),
    'unlock', (select jsonb_build_object('id', id, 'kind', kind, 'created_at', created_at,
                 'auto_at', created_at + interval '24 hours', 'code_issued', code is not null)
               from unlock_requests where user_id = uid and approved_at is null));
end $$;

-- ===== Bình thời gian: extension báo số giây đã lướt (tab đang mở + cửa sổ đang chọn) =====
-- Client chỉ có thể khai thiếu (thiệt cho chính mình), nên chỉ chặn giá trị vô lý.
create function public.tick_scroll(p_seconds int) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_seconds not between 1 and 120 then raise exception 'invalid_seconds'; end if;
  perform private.ensure_today(uid);
  update daily_stats set
    scroll_seconds = scroll_seconds + p_seconds,
    -- 10 phút bỏ cuộc không trừ bình
    tank_seconds = case when giveup_until > now() then tank_seconds else greatest(0, tank_seconds - p_seconds) end
  where user_id = uid and day = private.today();
  return public.ext_state();
end $$;

-- ===== Bỏ cuộc: 2 câu tự nhìn lại (không chấm) + lý do >= 15 ký tự; +10 phút, tối đa 3 lần/ngày =====
create function public.give_up(p_reason text, p_answers jsonb default '[]') returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); s daily_stats; r text := btrim(coalesce(p_reason, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if char_length(r) < 15 then raise exception 'reason_too_short'; end if;
  if jsonb_typeof(coalesce(p_answers, '[]')) <> 'array' or char_length(p_answers::text) > 600 then raise exception 'invalid_answers'; end if;
  perform private.ensure_today(uid);
  select * into s from daily_stats where user_id = uid and day = private.today() for update;
  if s.giveup_until > now() then raise exception 'giveup_active'; end if;
  if s.giveups >= 3 then raise exception 'giveup_limit'; end if;

  update daily_stats set giveups = giveups + 1, giveup_until = now() + interval '10 minutes'
    where user_id = uid and day = s.day returning * into s;
  insert into giveup_log (user_id, reason, answers) values (uid, left(r, 300), coalesce(p_answers, '[]'));
  perform private.post_group(uid,
    private.name_of(uid) || ' đã bỏ cuộc và lướt thêm 10 phút (lần ' || s.giveups || '/3 hôm nay)',
    jsonb_build_object('type', 'giveup', 'reason', left(r, 300), 'n', s.giveups));
  return public.ext_state();
end $$;

-- ===== Study session: chốt phiên (dùng chung cho finish_study và stop_study_violation) =====
create function private.close_study(p_session uuid, p_stop_reason text) returns jsonb language plpgsql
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
  -- vi phạm (mở trang blacklist) = dừng sớm, dù sắp hết giờ
  done := p_stop_reason is null and elapsed >= planned_s - 5;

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

-- Gọi trước giờ = dừng sớm (chỉ 5đ/phút, không thưởng).
create or replace function public.finish_study(p_session uuid) returns jsonb language sql security definer set search_path = public, private
as $$ select private.close_study(p_session, null) $$;

-- Extension: người dùng ở lại trang blacklist quá 5 giây sau cảnh báo.
create function public.stop_study_violation(p_session uuid, p_site text) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare
  uid uuid := auth.uid();
  site text := left(regexp_replace(coalesce(p_site, ''), '[^a-zA-Z0-9.-]', '', 'g'), 60);
  rm uuid; res jsonb;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if site = '' then site := 'trang bị chặn'; end if;
  res := private.close_study(p_session, 'Mở ' || site || ' khi đang học');
  if not res ? 'already' then
    select room_id into rm from study_sessions where id = p_session;
    if rm is not null then
      insert into messages (room_id, user_id, kind, body, meta)
      values (rm, uid, 'system', private.name_of(uid) || ' mở ' || site || ' khi đang học nên phiên bị dừng',
              jsonb_build_object('type', 'study_violation', 'site', site));
    end if;
  end if;
  return res;
end $$;

-- ===== Mã duyệt 6 số =====
create function public.request_unlock(p_kind text, p_reason text default null) returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); r unlock_requests;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_kind not in ('pause', 'uninstall') then raise exception 'invalid_kind'; end if;
  if not private.protection_on(uid) then raise exception 'already_unlocked'; end if;
  select * into r from unlock_requests where user_id = uid and approved_at is null;
  if not found then
    insert into unlock_requests (user_id, kind, reason) values (uid, p_kind, nullif(left(btrim(coalesce(p_reason, '')), 200), ''))
      returning * into r;
    perform private.post_group(uid,
      private.name_of(uid) || ' xin mã duyệt để ' || case p_kind when 'pause' then 'tắt chặn mạng xã hội' else 'gỡ extension Pauz' end,
      jsonb_build_object('type', 'unlock_request', 'request_id', r.id, 'kind', p_kind, 'reason', r.reason));
  end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'created_at', r.created_at, 'auto_at', r.created_at + interval '24 hours',
    'code_issued', r.code is not null, 'has_group', exists (select 1 from group_members where user_id = uid));
end $$;

-- Bạn cùng nhóm cấp mã (hiệu lực 10 phút). Mã chỉ trả cho người cấp; người xin không đọc được bảng.
create function public.issue_unlock_code(p_request uuid) returns jsonb language plpgsql security definer set search_path = public, private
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
  c := lpad(floor(random() * 1000000)::int::text, 6, '0');
  update unlock_requests set code = c, code_expires = now() + interval '10 minutes', issued_by = uid, attempts = 0 where id = r.id;
  perform private.post_group(uid, private.name_of(uid) || ' đã cấp mã duyệt cho ' || private.name_of(r.user_id),
    jsonb_build_object('type', 'unlock_code', 'request_id', r.id));
  return jsonb_build_object('code', c, 'expires_at', now() + interval '10 minutes');
end $$;

-- Người xin nhập mã; để trống mã = dùng lối thoát chờ 24 giờ. Sai mã trả ok=false (không raise để giữ số lần thử).
create function public.redeem_unlock(p_code text default null) returns jsonb language plpgsql security definer set search_path = public, private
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
  insert into protection (user_id, enabled, changed_at) values (uid, false, now())
    on conflict (user_id) do update set enabled = false, changed_at = now();
  perform private.post_group(uid, private.name_of(uid) ||
    case method when 'code' then ' đã được duyệt và tạm tắt chặn' else ' đã tự mở khóa sau 24 giờ chờ' end,
    jsonb_build_object('type', 'unlock_done', 'request_id', r.id, 'method', method));
  return jsonb_build_object('ok', true, 'method', method);
end $$;

create function public.cancel_unlock() returns void language sql security definer set search_path = public, private
as $$ delete from unlock_requests where user_id = auth.uid() and approved_at is null $$;

-- Bật lại chặn (tự do, không cần mã). Extension gọi mỗi lần đăng nhập.
create function public.enable_protection() returns void language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from unlock_requests where user_id = uid and approved_at is null;
  insert into protection (user_id, enabled, changed_at) values (uid, true, now())
    on conflict (user_id) do update set enabled = true, changed_at = now();
end $$;

-- Trang "đã gỡ extension" (chrome.runtime.setUninstallURL) gọi để báo nhóm. Chrome không cho chặn gỡ:
-- đây là rào cản tâm lý (quyết định 29). Chống spam: tối đa 1 lần / 10 phút.
create function public.report_uninstall() returns jsonb language plpgsql security definer set search_path = public, private
as $$
declare uid uuid := auth.uid(); ok boolean := not private.protection_on(uid); posted boolean := false;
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
