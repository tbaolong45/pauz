import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

const ERRORS: Record<string, string> = {
  not_enough_points: 'Chưa đủ điểm để đổi.',
  tank_full: 'Bình đã đầy (tối đa 45 phút).',
  daily_limit: 'Đã chạm hạn mức lướt hôm nay.',
  invalid_minutes: 'Số phút không hợp lệ.',
  already_in_group: 'Bạn đã ở trong một nhóm. Rời nhóm cũ trước nhé.',
  group_not_found: 'Không tìm thấy nhóm với mã này.',
  group_full: 'Nhóm đã đủ 8 người.',
  room_not_found: 'Không tìm thấy phòng với mã này.',
  room_full: 'Phòng đã đủ 10 người.',
  topic_empty: 'Chủ đề này chưa có câu hỏi.',
  no_restores_left: 'Bạn đã dùng hết 4 lượt khôi phục tháng này.',
  nothing_to_restore: 'Không có ngày nào cần khôi phục.',
  request_closed: 'Yêu cầu này đã được xử lý hoặc đã hủy.',
  not_in_group: 'Bạn không ở cùng nhóm với người này.',
  cannot_self_approve: 'Bạn không thể tự cấp mã cho mình.',
  'Invalid login credentials': 'Sai email hoặc mật khẩu.',
  'User already registered': 'Email này đã có tài khoản.',
};

export function errorText(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  return ERRORS[msg] ?? msg;
}

/** Gọi RPC, ném lỗi đã dịch. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(errorText(error));
  return data as T;
}
