-- Feedback 07/12/2026: màn cam kết + cấp quyền lúc đăng nhập lần đầu, hướng dẫn cho người mới.
alter table public.profiles
  add column committed_at timestamptz,               -- null = chưa cam kết, app hiện lại màn cam kết
  add column tour_done boolean not null default false;
