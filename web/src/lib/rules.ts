// Bản sao luật để hiển thị. Server mới là nơi quyết định (supabase/migrations/*_init.sql).
export const TANK_MAX_MIN = 45;
export const STREAK_GOAL = 300;
export const STUDY_LENGTHS = [15, 25, 35, 45] as const;
export const STUDY_BONUS: Record<number, number> = { 15: 0, 25: 25, 35: 50, 45: 75 };
export const STREAK_BADGES = [3, 5, 10, 20, 50, 100, 200];

/** Giá đổi n phút khi hôm nay đã đổi `done` phút: 1–15 = 60đ, 16–30 = 80đ, từ 31 = 100đ. */
export function conversionCost(done: number, n: number): number {
  let cost = 0;
  for (let k = done + 1; k <= done + n; k++) cost += k <= 15 ? 60 : k <= 30 ? 80 : 100;
  return cost;
}
