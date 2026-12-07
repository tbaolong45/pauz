export type Profile = {
  id: string;
  display_name: string;
  avatar_color: string;
  avatar_icon: string | null;
  avatar_photo_at: string | null;
  daily_limit_min: number;
  interests: string[];
  goal: string | null;
  under16: boolean;
  parent_consent: boolean;
  onboarded: boolean;
  committed_at: string | null;
  tour_done: boolean;
};

export type Today = {
  day: string;
  wallet: number;
  points: number;
  quiz_points: number;
  tank_seconds: number;
  minutes_converted: number;
  study_seconds: number;
  scroll_seconds: number;
  giveups: number;
  restored: boolean;
};

export type StudySession = {
  id: string;
  user_id: string;
  room_id: string | null;
  planned_min: number;
  started_at: string;
  ended_at: string | null;
  completed: boolean | null;
  points: number | null;
  group_bonus: boolean;
};

export type Summary = {
  server_now: string;
  today: Today;
  streak: number;
  best_streak: number;
  restores_left: number;
  can_restore: boolean;
  week_points: number;
  history: { day: string; points: number; study_min: number; scroll_min: number }[];
  open_session: StudySession | null;
};

export type Topic = { slug: string; name: string; grp: number; kind: 'bank' | 'math' | 'reflex'; sort: number };

export type Message = {
  id: number;
  user_id: string | null;
  kind: 'text' | 'system';
  body: string;
  created_at: string;
  meta: { type: string; [k: string]: unknown } | null;
};
