// Tạo extension/config.js từ biến môi trường (hoặc web/.env.local khi chạy local), rồi nén extension thành zip.
//   node scripts/build-extension.mjs [đường-dẫn-zip]
// Biến: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, PAUZ_APP_URL (mặc định http://127.0.0.1:5173/).
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const root = resolve(import.meta.dirname, '..');
const envFile = resolve(root, 'web/.env.local');
const fileEnv = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]))
  : {};
const env = (k) => process.env[k] || fileEnv[k];

const config = {
  SUPABASE_URL: env('VITE_SUPABASE_URL'),
  ANON_KEY: env('VITE_SUPABASE_ANON_KEY'),
  APP_URL: env('PAUZ_APP_URL') || 'http://127.0.0.1:5173/',
};
for (const [k, v] of Object.entries(config)) if (!v) throw new Error(`Thiếu ${k}`);
if (!config.APP_URL.endsWith('/')) config.APP_URL += '/';

writeFileSync(resolve(root, 'extension/config.js'), `// Tạo bởi scripts/build-extension.mjs\nself.PAUZ_CONFIG = ${JSON.stringify(config, null, 2)};\n`);
console.log('extension/config.js ->', config.SUPABASE_URL, config.APP_URL);

const out = process.argv[2] && resolve(process.argv[2]);
if (out) {
  rmSync(out, { force: true });
  execFileSync('zip', ['-rq', out, '.', '-x', 'config.example.js', '*.test.js', '.*'], { cwd: resolve(root, 'extension') });
  // Bản zip (phát hành / Chrome Web Store) chỉ gắn app-bridge vào đúng trang Pauz đã build, bỏ địa chỉ dev (127.0.0.1, localhost)
  const manifest = JSON.parse(readFileSync(resolve(root, 'extension/manifest.json'), 'utf8'));
  manifest.content_scripts.find((c) => c.js.includes('app-bridge.js')).matches = [`${config.APP_URL}*`];
  const tmp = mkdtempSync(join(tmpdir(), 'pauz-ext-'));
  writeFileSync(join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  execFileSync('zip', ['-jq', out, join(tmp, 'manifest.json')]);
  rmSync(tmp, { recursive: true, force: true });
  console.log('zip ->', out);
}
