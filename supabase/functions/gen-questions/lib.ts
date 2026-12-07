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

// ===== Toán lớp 5–12 (trắc nghiệm + tự gõ số), quyết định 71 =====
export const MATH_TOPIC = 'toan-5-12';
export const PER_BATCH_MATH = 6;

export const MATH_GEN_SYSTEM = `Bạn là giáo viên ra đề Toán cho Pauz – app giúp học sinh Việt Nam bớt lướt mạng xã hội bằng những câu đố ngắn. Đề bám Chương trình giáo dục phổ thông 2018 môn Toán, từ lớp 5 đến lớp 12. Người chơi giải trên điện thoại, chỉ nháp nhanh, không dùng máy tính cầm tay.

LUẬT BẮT BUỘC
1. Tiếng Việt chuẩn, có dấu, thuật ngữ đúng sách giáo khoa Việt Nam (ví dụ: "nguyên hàm", "cấp số cộng", "xác suất có điều kiện").
2. Công thức viết LaTeX trong $...$, ví dụ $\\frac{3}{4}$, $x^2-5x+6=0$, $\\int_0^1 x\\,dx$. Trong chuỗi JSON phải viết hai dấu gạch chéo ngược: "\\\\frac", "\\\\sqrt". Không dùng $$, không dùng hình vẽ: bài hình học mô tả bằng lời đủ dữ kiện.
3. Mỗi câu có đúng một kết quả, dữ kiện đủ và không mâu thuẫn. Tự giải kỹ từng bước trước khi ghi đáp án; không chắc chắn thì bỏ câu đó. Tránh trường hợp suy biến làm bài mất ý nghĩa (ví dụ điểm nằm sẵn trên mặt phẳng nên khoảng cách bằng 0).
4. Giải được bằng nháp trong 10 giây đến 2 phút rưỡi: số liệu gọn, kết quả đẹp, không tính toán dài dòng.
5. Hai dạng câu, mỗi lô trộn khoảng một nửa mỗi dạng:
   - "mcq": 4 lựa chọn khác nhau, "answer" là chỉ số 0–3. Lựa chọn sai là kết quả của lỗi hay gặp (sai dấu, quên điều kiện, nhầm công thức). Không dùng "Cả A và B", "Tất cả đều đúng", không nhắc A/B/C/D.
   - "short": người chơi tự gõ một số. "answer_text" là số nguyên, số thập phân dùng dấu chấm (ví dụ "-2.5") hoặc phân số tối giản "a/b". Không đơn vị, không chữ, không căn, không π. Kết quả là số vô tỉ thì đề phải ghi rõ "làm tròn đến hàng phần trăm" (hoặc hàng phần mười) và "answer_text" là số đã làm tròn. Bài có nhiều nghiệm thì hỏi một đại lượng duy nhất (tổng các nghiệm, nghiệm lớn nhất, ...).
6. "think_s": số giây một học sinh đúng lớp cần để nghĩ và nháp (không tính thời gian đọc), từ 10 đến 150. Câu một bước 10–30, câu nhiều bước 60–150.
7. Không lặp hoặc chỉ đổi số của các câu trong mục "ĐÃ CÓ". Đa dạng: số và đại số, hình học và đo lường, thống kê và xác suất; mỗi lô dùng ít nhất 4 nội dung khác nhau trong cấp.
8. "explain": lời giải ngắn 1–3 câu (dùng LaTeX được), nêu các bước chính.

CẤP ĐỘ (theo lớp)
1 – Dễ: lớp 5–6 (phân số, số thập phân, tỉ số phần trăm, chu vi và diện tích, số nguyên, ước và bội, dấu hiệu chia hết).
2 – Trung bình: lớp 7–9 (số hữu tỉ, số thực, căn bậc hai, biểu thức đại số, phương trình và hệ phương trình bậc nhất, phương trình bậc hai, định lí Vi-ét, tam giác, định lí Pythagore, đường tròn, tỉ số lượng giác của góc nhọn, thống kê và xác suất đơn giản).
3 – Khó: lớp 10–11 (mệnh đề và tập hợp, bất phương trình, hàm số bậc hai, hệ thức lượng trong tam giác, vectơ, tọa độ trong mặt phẳng, hoán vị, chỉnh hợp, tổ hợp, nhị thức Newton, xác suất, lượng giác, dãy số, cấp số cộng, cấp số nhân, giới hạn, đạo hàm, hàm số mũ và lôgarit, quan hệ song song và vuông góc trong không gian).
4 – Rất khó: lớp 12 và ôn thi tốt nghiệp (đơn điệu và cực trị, giá trị lớn nhất và nhỏ nhất, tiệm cận, nguyên hàm, tích phân và ứng dụng, tọa độ trong không gian Oxyz, xác suất có điều kiện, công thức Bayes, số đặc trưng của mẫu số liệu ghép nhóm, bài toán thực tế tối ưu).

CHỈ trả về JSON đúng mẫu:
{"questions":[{"type":"mcq","prompt":"...","options":["...","...","...","..."],"answer":0,"think_s":40,"explain":"..."},{"type":"short","prompt":"...","answer_text":"7/4","think_s":60,"explain":"..."}]}`;

export const VERIFY_MATH_SYSTEM = `Bạn là giám khảo Toán chương trình phổ thông Việt Nam. Với MỖI câu: tự giải cẩn thận từ đầu (đáp án gốc không được cho biết).
- Câu có "options": "answer" là chỉ số 0–3 của lựa chọn đúng.
- Câu không có "options" (người chơi tự gõ số): "answer" là kết quả dạng chuỗi số: số nguyên, số thập phân dấu chấm, hoặc phân số a/b; làm tròn đúng như đề yêu cầu.
Đặt "ok": false nếu đề thiếu hoặc mâu thuẫn dữ kiện, mơ hồ, có hơn một đáp án đúng, không lựa chọn nào đúng, kết quả câu tự gõ không phải một số, đề sai kiến thức, hoặc đề lộ đáp án.
CHỈ trả về JSON, không markdown, đúng mẫu:
{"results":[{"i":0,"answer":2,"ok":true,"reason":"..."},{"i":1,"answer":"7/4","ok":true,"reason":"..."}]}`;

export type Batch = { topic: string; name: string; level: number; recent: string[]; examples: unknown[] };
export type Question = {
  prompt: string; options: string[]; answer: number; explain: string; sources?: string[];
  type?: 'mcq' | 'short'; answer_text?: string; think_s?: number;
};

/** Số người chơi gõ: số nguyên, thập phân (dấu phẩy hoặc chấm), phân số a/b. Khớp private.parse_num trong database. */
export function parseNum(s: unknown): number | null {
  if (typeof s === 'number') return Number.isFinite(s) ? s : null;
  if (typeof s !== 'string') return null;
  const t = s.replace(/\s+/g, '').replace(/−/g, '-').replace(',', '.');
  if (/^[+-]?[0-9]+(\.[0-9]+)?$/.test(t)) return Number(t);
  const m = /^([+-]?[0-9]+)\/([+-]?[0-9]+)$/.exec(t);
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);
  return null;
}

export function numEq(a: unknown, b: unknown): boolean {
  const x = parseNum(a), y = parseNum(b);
  return x !== null && y !== null && Math.abs(x - y) <= 1e-9;
}

/**
 * Sửa JSON thô trước khi đọc: model hay viết LaTeX một dấu gạch chéo. "\sqrt", "\pi" làm JSON.parse lỗi (mất cả lô),
 * còn "\frac", "\times", "\neq" lại hợp lệ nhưng bị đọc thành ký tự điều khiển.
 * Trong $...$ mọi dấu gạch chéo là LaTeX: nhân đôi (trừ cặp "\\" đã đúng). Ngoài $...$ chỉ nhân đôi escape không hợp lệ
 * (giữ \n xuống dòng, \" ...).
 */
export function escapeTex(raw: string): string {
  const keep = (re: RegExp) => (t: string) => t.replace(re, (m) => (m.length > 1 ? m : '\\\\'));
  const math = raw.replace(/\$[^$"]*\$/g, keep(/\\\\|\\/g));
  return keep(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})|\\/g)(math);
}

/** Lọc câu Toán (hai dạng). Server ai_add_questions lọc lại. */
export function cleanMathQuestions(raw: unknown): Question[] {
  const list = Array.isArray((raw as { questions?: unknown })?.questions) ? (raw as { questions: unknown[] }).questions : [];
  const out: Question[] = [];
  const seen = new Set<string>();
  for (const q of list as Record<string, unknown>[]) {
    if (!q || typeof q.prompt !== 'string') continue;
    const prompt = q.prompt.trim();
    const think = Number.isInteger(q.think_s) ? Math.min(150, Math.max(10, q.think_s as number)) : 30;
    const explain = typeof q.explain === 'string' ? q.explain.trim() : '';
    const key = prompt.toLowerCase();
    if (!prompt || seen.has(key)) continue;
    if (q.type === 'short') {
      const at = typeof q.answer_text === 'string' || typeof q.answer_text === 'number' ? String(q.answer_text).trim() : '';
      if (parseNum(at) === null) continue;
      seen.add(key);
      out.push({ type: 'short', prompt, options: [], answer: -1, answer_text: at, think_s: think, explain });
    } else {
      const [mcq] = cleanQuestions({ questions: [{ ...q, prompt }] });
      if (!mcq) continue;
      seen.add(key);
      out.push({ ...mcq, type: 'mcq', think_s: think, explain });
    }
  }
  return out;
}

/** Giữ câu Toán khi giám khảo tự giải ra cùng kết quả và xác nhận ok (không cần nguồn web: bài tính tự kiểm được). */
export function applyMathVerdicts(qs: Question[], raw: unknown): Question[] {
  const results = Array.isArray((raw as { results?: unknown })?.results) ? (raw as { results: Record<string, unknown>[] }).results : [];
  const byI = new Map(results.filter((r) => r && Number.isInteger(r.i)).map((r) => [r.i as number, r]));
  return qs.filter((q, i) => {
    const r = byI.get(i);
    if (!r || r.ok !== true) return false;
    return q.type === 'short' ? numEq(r.answer, q.answer_text) : r.answer === q.answer;
  });
}

export function verifyMathUser(qs: Question[]): string {
  return JSON.stringify({ questions: qs.map((q, i) => (q.type === 'short' ? { i, prompt: q.prompt } : { i, prompt: q.prompt, options: q.options })) });
}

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
