// Sinh supabase/seed.sql từ supabase/seed/questions.json (nguồn để nhóm duyệt câu hỏi).
// Chạy: node scripts/build-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('supabase/seed/questions.json', root), 'utf8'));
const lit = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);

const topics = [
  { slug: 'toan', name: 'Thích toán', group: 2, kind: 'math' },
  { slug: 'phan-xa', name: 'Tay nhanh hơn não', group: 2, kind: 'reflex' },
  ...data.topics.map((t) => ({ ...t, kind: 'bank' })),
];

const lines = ['-- Tự sinh bởi scripts/build-seed.mjs, đừng sửa tay.', 'begin;'];
topics.forEach((t, i) =>
  lines.push(`insert into public.topics (slug, name, grp, kind, sort) values (${lit(t.slug)}, ${lit(t.name)}, ${t.group}, ${lit(t.kind)}, ${i});`));
for (const q of data.questions) {
  if (q.level < 1 || q.level > 4) throw new Error(`level ngoài 1–4: ${q.prompt}`);
  if (new Set(q.options).size !== q.options.length) throw new Error(`phương án trùng: ${q.prompt}`);
  if (!(q.answer >= 0 && q.answer < q.options.length)) throw new Error(`đáp án sai chỉ số: ${q.prompt}`);
  lines.push(`insert into public.questions (topic, level, prompt, options, answer, review) values (${lit(q.topic)}, ${q.level}, ${lit(q.prompt)}, ${lit(JSON.stringify(q.options))}::jsonb, ${q.answer}, ${lit(q.review)});`);
}
lines.push('commit;', '');
writeFileSync(new URL('supabase/seed.sql', root), lines.join('\n'));
console.log(`seed.sql: ${topics.length} chủ đề, ${data.questions.length} câu`);
