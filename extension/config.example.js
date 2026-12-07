// Chép thành config.js (hoặc chạy `node scripts/build-extension.mjs`, script tự tạo từ biến môi trường).
// ANON_KEY là khóa công khai của Supabase (giống khóa trong web app), không phải bí mật.
self.PAUZ_CONFIG = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  ANON_KEY: '<supabase anon key>',
  APP_URL: 'http://127.0.0.1:5173/',
};
