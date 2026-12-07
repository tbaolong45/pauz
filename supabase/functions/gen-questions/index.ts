// Sinh câu hỏi bằng DeepSeek (quyết định 70). Chạy nền theo lịch (.github/workflows/gen-questions.yml), không bao giờ khi người chơi chờ.
// Mỗi lô: chọn cặp (chủ đề, cấp) thiếu câu nhất -> sinh 8 câu (JSON mode) -> giám khảo tìm web tự giải lại, chỉ giữ câu khớp
// -> ai_add_questions (lọc trùng). Chủ đề Toán lớp 5–12: runMathBatch. Mỗi lần gọi API ghi chi phí vào ai_usage; chạm trần 5 USD/tháng thì dừng.
// Gọi: POST với header x-gen-secret = secret GEN_SECRET, body {"batches": 1–10, "topic"?: slug chỉ sinh cho chủ đề đó}.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  applyMathVerdicts, applyVerdicts, cleanMathQuestions, cleanQuestions, costUsd, escapeTex, GEN_SYSTEM, genUser, MATH_GEN_SYSTEM, MATH_TOPIC, MODEL,
  parseJson, PER_BATCH_MATH, sameSecret, searchedHosts, shuffleQ, verifyMathUser, verifyUser, VERIFY_MATH_SYSTEM, VERIFY_SYSTEM, type Batch,
  type Question, type Usage,
} from './lib.ts';

const BASE = Deno.env.get('DEEPSEEK_BASE_URL') ?? 'https://api.deepseek.com'; // đổi sang server giả khi test
const CAP_USD = 5;
const TARGET = 60; // câu mỗi (chủ đề, cấp)
const START_BUDGET_MS = 75_000; // không bắt đầu lô mới sau mốc này (giới hạn chạy của edge function ~150 giây)

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Reply = { content: string; message: unknown; searches: number };

/** Gọi DeepSeek, ghi chi phí; `accept` trả false thì thử lại 1 lần (mặc định: nội dung rỗng). */
async function chat(body: Record<string, unknown>, note: string, accept = (r: Reply) => !!r.content.trim()): Promise<Reply | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('DEEPSEEK_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, thinking: { type: 'disabled' }, ...body }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!r.ok) throw new Error(`deepseek_${r.status}`);
    const j = await r.json();
    if (!j.usage) throw new Error('no_usage'); // không biết chi phí thì dừng, không để vượt trần
    const u: Usage = j.usage;
    const hit = u.prompt_cache_hit_tokens ?? 0;
    const { error } = await db.rpc('ai_log_usage', {
      p_model: MODEL, p_hit: hit, p_miss: u.prompt_cache_miss_tokens ?? Math.max(0, (u.prompt_tokens ?? 0) - hit),
      p_out: u.completion_tokens ?? 0, p_cost: costUsd(u, new Date()), p_note: note,
    });
    if (error) throw new Error(`log_failed: ${error.message}`); // không ghi được chi phí thì trần 5 USD không còn tác dụng
    const message = j.choices?.[0]?.message ?? {};
    const reply = { content: typeof message.content === 'string' ? message.content : '', message, searches: j.usage?.server_tool_use?.tool_search ?? 0 };
    if (accept(reply)) return reply; // JSON mode đôi khi trả rỗng; giám khảo đôi khi không tìm web: thử lại 1 lần
  }
  return null;
}

async function save(b: Batch, kept: Question[]) {
  if (!kept.length) return { added: 0, duplicates: 0, invalid: 0 };
  const { data, error } = await db.rpc('ai_add_questions', { p_topic: b.topic, p_level: b.level, p_items: kept });
  if (error) throw new Error(`add_failed: ${error.message}`);
  return data;
}

/** Toán (quyết định 71): trắc nghiệm + tự gõ số; giám khảo bật chế độ suy nghĩ và tự giải lại (tìm web không giúp gì cho bài tính). */
async function runMathBatch(b: Batch) {
  const tag = `${b.topic}/${b.level}`;
  const gen = await chat({
    response_format: { type: 'json_object' }, max_tokens: 4000,
    messages: [{ role: 'system', content: MATH_GEN_SYSTEM }, { role: 'user', content: genUser(b, PER_BATCH_MATH) }],
  }, `gen ${tag}`);
  const qs = cleanMathQuestions(parseJson(escapeTex(gen?.content ?? ''))).map((q) => (q.type === 'mcq' ? shuffleQ(q) : q));
  if (!qs.length) return { topic: b.topic, level: b.level, generated: 0, verified: 0, added: 0 };
  const v = await chat({
    thinking: { type: 'enabled' }, max_tokens: 20000,
    messages: [{ role: 'system', content: VERIFY_MATH_SYSTEM }, { role: 'user', content: verifyMathUser(qs) }],
  }, `verify ${tag}`);
  const kept = v ? applyMathVerdicts(qs, parseJson(escapeTex(v.content))) : [];
  return { topic: b.topic, level: b.level, generated: qs.length, verified: kept.length, ...(await save(b, kept)) };
}

async function runBatch(b: Batch) {
  if (b.topic === MATH_TOPIC) return runMathBatch(b);
  const tag = `${b.topic}/${b.level}`;
  const gen = await chat({
    response_format: { type: 'json_object' }, max_tokens: 4000,
    messages: [{ role: 'system', content: GEN_SYSTEM }, { role: 'user', content: genUser(b) }],
  }, `gen ${tag}`);
  const qs = cleanQuestions(parseJson(gen?.content)).map((q) => shuffleQ(q));
  if (!qs.length) return { topic: b.topic, level: b.level, generated: 0, verified: 0, added: 0 };

  // Công cụ tìm web không dùng chung được với JSON mode: đọc JSON từ chữ trả về.
  // Model tự quyết có tìm hay không: lượt nào không tìm web thì không tin, cả lô bị bỏ.
  const v = await chat({
    tools: [{ type: 'deepseek_web_search' }], max_tokens: 2000,
    messages: [{ role: 'system', content: VERIFY_SYSTEM }, { role: 'user', content: verifyUser(qs) }],
  }, `verify ${tag}`, (r) => r.searches > 0 && !!r.content.trim());
  const kept = v ? applyVerdicts(qs, parseJson(v.content), searchedHosts(v.message)) : [];
  return { topic: b.topic, level: b.level, generated: qs.length, verified: kept.length, ...(await save(b, kept)) };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !sameSecret(req.headers.get('x-gen-secret') ?? '', Deno.env.get('GEN_SECRET') ?? '')) {
    return json({ error: 'unauthorized' }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const want = Math.min(10, Math.max(1, Number.isInteger(body?.batches) ? body.batches : 3));
  const topic = typeof body?.topic === 'string' && body.topic ? body.topic : null;
  const started = Date.now();
  const batches: unknown[] = [];
  let stop = 'done';
  try {
    for (let k = 0; k < want; k++) {
      if (Date.now() - started > START_BUDGET_MS) { stop = 'time'; break; }
      const { data: b, error } = await db.rpc('ai_next_batch', { p_target: TARGET, p_cap_usd: CAP_USD, p_topic: topic });
      if (error) throw new Error(`next_batch_failed: ${error.message}`);
      if (!b) { stop = 'full'; break; }
      if (b.budget_exceeded) { stop = 'budget'; break; }
      batches.push(await runBatch(b));
    }
  } catch (e) {
    console.error('gen-questions', e);
    return json({ batches, stop: 'error', error: e instanceof Error ? e.message.slice(0, 200) : 'error' }, 500);
  }
  return json({ batches, stop });
});
