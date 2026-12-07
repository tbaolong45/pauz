// Phần thuần của máy sinh đề (không gọi mạng): prompt, đọc JSON, lọc câu, tính giá. Test: node --test supabase/functions/gen-questions/lib.test.ts
export const MODEL = 'deepseek-flash';
export const PER_BATCH = 8;

/** Mô tả chủ đề cho AI (theo tài liệu PHÂN LOẠI BỘ CÂU HỎI). Chủ đề chưa có ở đây thì chỉ dùng tên. */
export const TOPIC_DESC: Record<string, string> = {
  'thanh-pho-viet-nam': 'Các thành phố, tỉnh Việt Nam: địa danh, đặc sản, di tích, biệt danh, vị trí.',
  'am-thuc-viet-nam': 'Món ăn, đặc sản, nguyên liệu, cách chế biến của các vùng miền Việt Nam.',
  'ky-quan-the-gioi': 'Kỳ quan thiên nhiên và nhân tạo thế giới: vị trí, lịch sử, đặc điểm.',
  'tieng-viet': 'Chính tả, từ ngữ, thành ngữ, tục ngữ, nghĩa của từ, ngữ pháp tiếng Việt.',
  'tieng-anh': 'Tiếng Anh tổng hợp: từ vựng, ngữ pháp, đồng nghĩa/trái nghĩa, collocation, đọc hiểu đoạn ngắn.',
  'kham-pha-the-gioi': 'Địa lý, thiên nhiên, văn hóa các quốc gia và vùng đất (ví dụ: Iceland băng và lửa, rừng Amazon, Venice, rạn san hô Great Barrier, Sahara, Kim tự tháp).',
  'dieu-thu-vi-quanh-ta': 'Giải thích khoa học cho hiện tượng đời thường và tâm lý học phổ thông (ví dụ: thiên kiến tiêu cực, hiệu ứng đám đông, vì sao mật ong để lâu không hỏng, vì sao ta trì hoãn, tiếng cười).',
  'bi-mat-nao-bo': 'Khoa học thần kinh phổ thông: trí nhớ, giấc ngủ, sự chú ý, cảm xúc, thói quen, dopamine, mạng xã hội tác động lên não.',
  'su-that-tien-bac': 'Kiến thức tài chính phổ thông: lạm phát, lãi kép, lịch sử tiền tệ, tiết kiệm, tâm lý tiêu dùng (ví dụ hiệu ứng Veblen).',
  'bi-an-chua-giai': 'Những bí ẩn có thật chưa được khoa học giải đáp trọn vẹn (ví dụ: tín hiệu Wow! năm 1977, bản thảo Voynich, mục đích của các đường kẻ Nazca, mật mã Kryptos). Chỉ hỏi phần sự thật đã ghi nhận, không khẳng định giả thuyết; không gọi là "bí ẩn" những chuyện đã được giải thích (vòng tròn đồng ruộng, Tam giác Bermuda).',
};

const LEVELS = `CẤP ĐỘ
1 – Dễ: kiến thức phổ thông, học sinh THCS trả lời được.
2 – Trung bình: hiểu biết cơ bản về chủ đề.
3 – Khó: vận dụng, liên hệ hai thông tin.
4 – Rất khó: chuyên sâu hơn nhưng vẫn là sự thật phổ biến, kiểm chứng được.`;

// Phần cố định đặt đầu prompt để DeepSeek lưu cache (giá cache rẻ hơn ~50 lần).
export const GEN_SYSTEM = `Bạn là người ra đề trắc nghiệm cho Pauz – app giúp học sinh, sinh viên Việt Nam (15–24 tuổi) bớt lướt mạng xã hội. Người chơi trả lời trên điện thoại; thời gian trả lời tự giãn theo độ dài câu và cấp độ.

LUẬT BẮT BUỘC
1. Lời hỏi / yêu cầu của câu luôn bằng tiếng Việt chuẩn, có dấu. Chủ đề ngoại ngữ: ngữ liệu (từ, câu, đoạn văn) và các lựa chọn bằng ngôn ngữ đó, chỉ phần yêu cầu bằng tiếng Việt. Ví dụ: Chọn từ đồng nghĩa với "rapid" → fast / slow / late / weak.
2. Đúng 4 lựa chọn khác nhau, đúng 1 đáp án đúng, không gây tranh cãi.
3. Chỉ viết điều đúng sự thật, khớp với nguồn uy tín (bách khoa thư, sách giáo khoa, cơ quan khoa học, từ điển Oxford/Cambridge, báo lớn). Không chắc chắn 100% thì không viết câu đó.
4. Không giới hạn độ dài: có thể đưa một đoạn văn ngắn làm ngữ liệu rồi hỏi về nó (xuống dòng bằng \\n), nhưng không dài hơn mức cần thiết.
5. Đáp án sai phải hợp lý: cùng loại, độ dài tương đương đáp án đúng, không vô lý, không đùa cợt.
6. Thứ tự lựa chọn sẽ bị xáo: KHÔNG dùng "Cả A và B", "Tất cả đều đúng", "Không có đáp án nào", không nhắc tới A/B/C/D.
7. Không hỏi số liệu thay đổi theo năm (dân số, xếp hạng, giá cả, kỷ lục), không hỏi sự kiện sau 2024; tránh chính trị gây tranh cãi, tôn giáo, bạo lực.
8. Không lặp hoặc diễn đạt lại các câu trong mục "ĐÃ CÓ". Đa dạng: đổi tiểu chủ đề và dạng câu (định nghĩa, nguyên nhân, so sánh, ví dụ, đọc đoạn ngắn).
9. Đáp án đúng không được lộ ra trong câu hỏi (không lặp nguyên văn đáp án trong đề). Tiền đề của câu phải đúng.
10. "explain": 1–2 câu tiếng Việt giải thích vì sao đáp án đúng (hiện cho người chơi trả lời sai).

${LEVELS}

CHỈ trả về JSON đúng mẫu:
{"questions":[{"prompt":"...","options":["...","...","...","..."],"answer":0,"explain":"..."}]}
"answer" là chỉ số 0–3 của lựa chọn đúng.`;

export const VERIFY_SYSTEM = `Bạn là giám khảo kiểm chứng đề trắc nghiệm tiếng Việt. Với MỖI câu: dùng công cụ tìm kiếm web để kiểm tra với nguồn uy tín, rồi tự chọn đáp án đúng (chỉ số 0–3; đáp án gốc không được cho biết).
Đặt "ok": false nếu câu sai sự thật, tiền đề sai, đáp án lộ ra trong câu hỏi, mơ hồ, có hơn 1 đáp án đúng, không có đáp án đúng, thông tin lỗi thời, hoặc không tìm được nguồn uy tín xác nhận. Câu ngôn ngữ (từ vựng, ngữ pháp, chính tả) kiểm theo từ điển / ngữ pháp chuẩn.
"source": URL nguồn uy tín đã dùng để xác nhận.
CHỈ trả về JSON, không markdown, đúng mẫu:
{"results":[{"i":0,"answer":2,"ok":true,"source":"https://...","reason":"..."}]}`;

export type Batch = { topic: string; name: string; level: number; recent: string[]; examples: unknown[] };
export type Question = { prompt: string; options: string[]; answer: number; explain: string; sources?: string[] };

export function genUser(b: Batch, n = PER_BATCH): string {
  const desc = TOPIC_DESC[b.topic] ? ` – ${TOPIC_DESC[b.topic]}` : '';
  return [
    `CHỦ ĐỀ: ${b.name}${desc}`,
    b.examples.length ? `VÍ DỤ PHONG CÁCH (từ bộ đề hiện có): ${JSON.stringify(b.examples)}` : '',
    `ĐÃ CÓ (không lặp lại):\n${b.recent.map((p) => `- ${p}`).join('\n') || '(chưa có)'}`,
    `Viết ${n} câu cấp ${b.level} cho chủ đề trên.`,
  ].filter(Boolean).join('\n\n');
}

export function verifyUser(qs: Question[]): string {
  return JSON.stringify({ questions: qs.map((q, i) => ({ i, prompt: q.prompt, options: q.options })) });
}

/** Lấy object JSON từ câu trả lời (có thể bọc trong ```json ... ``` hoặc có chữ thừa). */
export function parseJson(text: string | null | undefined): Record<string, unknown> | null {
  if (!text) return null;
  const a = text.indexOf('{'), z = text.lastIndexOf('}');
  if (a < 0 || z <= a) return null;
  try {
    const v = JSON.parse(text.slice(a, z + 1));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

const BANNED = /cả [abcd] và [abcd]|tất cả (đều|các)|không có (đáp án|phương án)|đáp án [abcd]\b|phương án [abcd]\b|^[abcd][.)]\s/i;

/** Lọc cấu trúc phía client (server ai_add_questions lọc lại lần nữa). */
export function cleanQuestions(raw: unknown): Question[] {
  const list = Array.isArray((raw as { questions?: unknown })?.questions) ? (raw as { questions: unknown[] }).questions : [];
  const out: Question[] = [];
  const seen = new Set<string>();
  for (const q of list as Record<string, unknown>[]) {
    if (!q || typeof q.prompt !== 'string' || !Array.isArray(q.options)) continue;
    const prompt = q.prompt.trim();
    const options = q.options.map((o) => (typeof o === 'string' ? o.trim() : ''));
    const answer = q.answer;
    if (!prompt || options.length !== 4 || options.some((o) => !o)) continue;
    if (new Set(options.map((o) => o.toLowerCase())).size !== 4) continue;
    if (!Number.isInteger(answer) || (answer as number) < 0 || (answer as number) > 3) continue;
    if (options.some((o) => BANNED.test(o))) continue;
    const key = prompt.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ prompt, options, answer: answer as number, explain: typeof q.explain === 'string' ? q.explain.trim() : '' });
  }
  return out;
}

/** Xáo thứ tự lựa chọn (AI hay đặt đáp án đúng ở đầu; giám khảo không được đoán theo vị trí). */
export function shuffleQ(q: Question, rand = Math.random): Question {
  const idx = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return { ...q, options: idx.map((k) => q.options[k]), answer: idx.indexOf(q.answer) };
}

/** Tên miền của các trang công cụ tìm web thật sự trả về (message.server_tool_calls[].calls[].sources[].url). */
export function searchedHosts(message: unknown): Set<string> {
  const hosts = new Set<string>();
  for (const group of (message as { server_tool_calls?: { calls?: { sources?: { url?: string }[] }[] }[] })?.server_tool_calls ?? []) {
    for (const c of group.calls ?? []) for (const s of c.sources ?? []) {
      try { hosts.add(new URL(s.url ?? '').hostname.replace(/^www\./, '')); } catch { /* bỏ URL hỏng */ }
    }
  }
  return hosts;
}

/** Giữ câu được giám khảo xác nhận ok, tự giải ra đúng đáp án gốc VÀ dẫn nguồn có trong kết quả tìm web thật (không có nguồn thật = bỏ câu). */
export function applyVerdicts(qs: Question[], raw: unknown, hosts: Set<string> = new Set()): Question[] {
  const results = Array.isArray((raw as { results?: unknown })?.results) ? (raw as { results: Record<string, unknown>[] }).results : [];
  const byI = new Map(results.filter((r) => r && Number.isInteger(r.i)).map((r) => [r.i as number, r]));
  return qs.flatMap((q, i) => {
    const r = byI.get(i);
    if (!r || r.ok !== true || r.answer !== q.answer) return [];
    let host = '';
    try { host = typeof r.source === 'string' && /^https?:\/\//.test(r.source) ? new URL(r.source).hostname.replace(/^www\./, '') : ''; } catch { /* URL hỏng */ }
    if (!host || !hosts.has(host)) return [];
    return [{ ...q, sources: [r.source as string] }];
  });
}

export type Usage = { prompt_cache_hit_tokens?: number; prompt_cache_miss_tokens?: number; prompt_tokens?: number; completion_tokens?: number };

/** Giờ cao điểm DeepSeek (giá gấp đôi): 01:00–04:00 và 06:00–10:00 UTC, thứ Hai–thứ Sáu. */
export function isPeak(d: Date): boolean {
  const day = d.getUTCDay(), h = d.getUTCHours();
  return day >= 1 && day <= 5 && ((h >= 1 && h < 4) || (h >= 6 && h < 10));
}

/** USD theo bảng giá deepseek-flash (giờ thấp điểm, mỗi 1 triệu token): cache 0,003 · không cache 0,15 · output 0,6. */
export function costUsd(u: Usage, at: Date): number {
  const hit = u.prompt_cache_hit_tokens ?? 0;
  const miss = u.prompt_cache_miss_tokens ?? Math.max(0, (u.prompt_tokens ?? 0) - hit);
  const out = u.completion_tokens ?? 0;
  return ((hit * 0.003 + miss * 0.15 + out * 0.6) / 1e6) * (isPeak(at) ? 2 : 1);
}

/** So sánh bí mật không lộ thời gian. */
export function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
