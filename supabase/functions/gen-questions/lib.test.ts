// Chạy: node --test supabase/functions/gen-questions/lib.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMathVerdicts, applyVerdicts, cleanMathQuestions, cleanQuestions, costUsd, GEN_SYSTEM, genUser, isPeak, MATH_GEN_SYSTEM, numEq, parseJson, parseNum, escapeTex, sameSecret, searchedHosts, shuffleQ, verifyMathUser, verifyUser } from './lib.ts';

const q = (prompt: string, options = ['fast', 'slow', 'late', 'weak'], answer: unknown = 0, explain = 'vì...') => ({ prompt, options, answer, explain });

test('parseJson: JSON trần, bọc markdown, có chữ thừa, hỏng, rỗng', () => {
  assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseJson('Kết quả:\n```json\n{"results":[{"i":0}]}\n```'), { results: [{ i: 0 }] });
  assert.equal(parseJson('{"a":'), null);
  assert.equal(parseJson(''), null);
  assert.equal(parseJson(null), null);
  assert.equal(parseJson('[1,2]'), null);
});

test('cleanQuestions: giữ câu hợp lệ, loại câu sai cấu trúc / cấm / trùng', () => {
  const out = cleanQuestions({ questions: [
    q('  Chọn từ đồng nghĩa với "rapid":  '),
    q('Ba lựa chọn', ['a', 'b', 'c']),
    q('Lựa chọn trùng (khác hoa thường)', ['Huế', 'huế', 'Hà Nội', 'Đà Nẵng']),
    q('Lựa chọn rỗng', ['a', ' ', 'c', 'd']),
    q('Đáp án ngoài 0–3', undefined, 4),
    q('Đáp án dạng chuỗi', undefined, '1'),
    q('Đáp án số thực', undefined, 1.5),
    q('Có "Cả A và B"', ['Cả A và B', 'x', 'y', 'z']),
    q('Có "Tất cả đều đúng"', ['Tất cả đều đúng', 'x', 'y', 'z']),
    q('chọn từ đồng nghĩa với "rapid":'),
    { prompt: 5, options: [] },
    null,
  ] });
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { prompt: 'Chọn từ đồng nghĩa với "rapid":', options: ['fast', 'slow', 'late', 'weak'], answer: 0, explain: 'vì...' });
  assert.deepEqual(cleanQuestions(null), []);
  assert.deepEqual(cleanQuestions({ questions: 'x' }), []);
});

test('cleanQuestions: đoạn văn dài nhiều dòng vẫn hợp lệ (không giới hạn độ dài)', () => {
  const passage = 'Read the passage:\n' + 'The Amazon rainforest produces a large share of its own rainfall. '.repeat(20) + '\nCâu hỏi: Ý chính của đoạn văn là gì?';
  assert.equal(cleanQuestions({ questions: [q(passage, ['A long option one', 'Two', 'Three', 'Four'], 2)] }).length, 1);
});

test('applyVerdicts: chỉ giữ câu ok, giải ra đúng đáp án gốc VÀ có nguồn tìm web thật', () => {
  const qs = cleanQuestions({ questions: [q('Q0'), q('Q1', undefined, 1), q('Q2', undefined, 2), q('Q3', undefined, 3), q('Q4')] });
  const kept = applyVerdicts(qs, { results: [
    { i: 0, ok: true, answer: 0, source: 'https://dictionary.cambridge.org/x' },
    { i: 1, ok: true, answer: 2, source: 'https://a.b' }, // giải ra khác đáp án gốc
    { i: 2, ok: false, answer: 2 }, // giám khảo bác
    { i: 3, ok: 'true', answer: 3 }, // ok không phải boolean
    { i: 4, ok: true, answer: 0, source: 'javascript:alert(1)' }, // nguồn không phải http(s): bỏ câu
  ] }, new Set(['dictionary.cambridge.org']));
  assert.deepEqual(kept.map((k) => k.prompt), ['Q0']);
  assert.deepEqual(kept[0].sources, ['https://dictionary.cambridge.org/x']);
  assert.deepEqual(applyVerdicts(qs, null), []);
  // URL không nằm trong kết quả tìm web thật (có thể do model bịa) hoặc thiếu nguồn: bỏ câu
  assert.deepEqual(applyVerdicts(qs.slice(0, 1), { results: [{ i: 0, ok: true, answer: 0, source: 'https://www.schultzlab.org/x.pdf' }] }, new Set(['nih.gov'])), []);
  assert.deepEqual(applyVerdicts(qs.slice(0, 1), { results: [{ i: 0, ok: true, answer: 0 }] }, new Set(['nih.gov'])), []);
  assert.equal(applyVerdicts(qs.slice(0, 1), { results: [{ i: 0, ok: true, answer: 0, source: 'https://www.ncbi.nlm.nih.gov/x' }] }, new Set(['ncbi.nlm.nih.gov'])).length, 1);
});

test('verifyUser không lộ đáp án gốc cho giám khảo', () => {
  const s = verifyUser(cleanQuestions({ questions: [q('Q0', undefined, 2)] }));
  assert.ok(!s.includes('answer') && !s.includes('explain'));
  assert.deepEqual(JSON.parse(s), { questions: [{ i: 0, prompt: 'Q0', options: ['fast', 'slow', 'late', 'weak'] }] });
});

test('genUser: chủ đề, câu mẫu, danh sách đã có, số câu; prompt hệ thống cố định và có chữ "json"', () => {
  const u = genUser({ topic: 'tieng-anh', name: 'Học ngoại ngữ', level: 3, recent: ['Câu cũ 1'], examples: [{ level: 1, prompt: 'p' }] });
  assert.match(u, /CHỦ ĐỀ: Học ngoại ngữ – Tiếng Anh/);
  assert.match(u, /- Câu cũ 1/);
  assert.match(u, /Viết 8 câu cấp 3/);
  assert.match(genUser({ topic: 'chu-de-moi', name: 'Mới', level: 1, recent: [], examples: [] }), /\(chưa có\)/);
  assert.match(GEN_SYSTEM, /json/i); // JSON mode của DeepSeek bắt buộc prompt có chữ "json"
  assert.match(GEN_SYSTEM, /tiếng Việt/);
  assert.ok(!GEN_SYSTEM.includes('${'), 'prompt cố định không chứa biến (để cache)');
});

test('isPeak: 01–04 và 06–10 UTC thứ Hai–Sáu; cuối tuần luôn thấp điểm', () => {
  assert.equal(isPeak(new Date('2026-12-07T02:30:00Z')), true); // thứ Hai
  assert.equal(isPeak(new Date('2026-12-07T04:00:00Z')), false);
  assert.equal(isPeak(new Date('2026-12-07T09:59:00Z')), true);
  assert.equal(isPeak(new Date('2026-12-07T18:00:00Z')), false); // giờ chạy lịch: 01:00 VN
  assert.equal(isPeak(new Date('2026-12-12T02:30:00Z')), false); // thứ Bảy
});

test('costUsd: theo bảng giá, gấp đôi giờ cao điểm, thiếu trường cache thì coi là không cache', () => {
  const off = new Date('2026-12-07T18:00:00Z'), peak = new Date('2026-12-07T02:00:00Z');
  const u = { prompt_cache_hit_tokens: 1_000_000, prompt_cache_miss_tokens: 1_000_000, completion_tokens: 1_000_000 };
  assert.equal(Number(costUsd(u, off).toFixed(6)), 0.753);
  assert.equal(Number(costUsd(u, peak).toFixed(6)), 1.506);
  assert.equal(Number(costUsd({ prompt_tokens: 2_000_000 }, off).toFixed(6)), 0.3);
  assert.equal(costUsd({}, off), 0);
});

test('sameSecret', () => {
  assert.equal(sameSecret('abc', 'abc'), true);
  assert.equal(sameSecret('abc', 'abd'), false);
  assert.equal(sameSecret('abc', 'abcd'), false);
  assert.equal(sameSecret('', ''), false); // chưa đặt secret thì luôn từ chối
});

test('shuffleQ: đổi chỗ lựa chọn nhưng đáp án vẫn trỏ đúng chữ; phân bố đều', () => {
  const base = { prompt: 'p', options: ['đúng', 'sai1', 'sai2', 'sai3'], answer: 0, explain: '' };
  const pos = [0, 0, 0, 0];
  for (let k = 0; k < 4000; k++) {
    const s = shuffleQ(base);
    assert.equal(s.options[s.answer], 'đúng');
    assert.deepEqual([...s.options].sort(), [...base.options].sort());
    pos[s.answer]++;
  }
  assert.ok(pos.every((n) => n > 800), `vị trí đáp án đúng: ${pos}`);
  assert.deepEqual(base.options, ['đúng', 'sai1', 'sai2', 'sai3'], 'không sửa câu gốc');
});

test('searchedHosts: lấy tên miền từ server_tool_calls, bỏ www, bỏ URL hỏng', () => {
  const h = searchedHosts({ server_tool_calls: [{ calls: [{ sources: [{ url: 'https://www.metmuseum.org/a' }, { url: 'http://vi.wikipedia.org/wiki/X#1' }, { url: 'không phải url' }, {}] }] }] });
  assert.deepEqual([...h].sort(), ['metmuseum.org', 'vi.wikipedia.org']);
  assert.equal(searchedHosts({}).size, 0);
  assert.equal(searchedHosts(null).size, 0);
});

// ===== Toán lớp 5–12 =====
test('parseNum/numEq: khớp private.parse_num (số nguyên, phẩy/chấm, phân số)', () => {
  assert.equal(parseNum(' -3,5 '), -3.5);
  assert.equal(parseNum('−2'), -2);
  assert.equal(parseNum('7/4'), 1.75);
  assert.equal(parseNum(4), 4);
  for (const bad of ['1/0', '2x', '1.000.000', '', 'sqrt(2)', null, undefined, NaN]) assert.equal(parseNum(bad), null, String(bad));
  assert.ok(numEq('1,75', '7/4'));
  assert.ok(numEq('2/6', '1/3'));
  assert.ok(numEq(39, '39'));
  assert.ok(!numEq('2000000001', '2000000000'), 'số lớn lệch 1 là sai');
  assert.ok(!numEq('0.33', '1/3'));
  assert.ok(!numEq('abc', '1'));
});

test('escapeTex: LaTeX một dấu gạch chéo không làm hỏng JSON, giữ escape JSON thật', () => {
  // model viết \sqrt (JSON.parse lỗi), \frac \times \neq \beta \right (JSON đọc thành ký tự điều khiển)
  const raw = String.raw`{"p":"Tính $\sqrt{2}\cdot\pi$, $\frac{1}{2}\times 4$, $a\neq b$, $\beta$, $\left(x\right)$.\nDòng \"mới\" á, đúng chuẩn $\\int_0^1$"}`;
  assert.throws(() => JSON.parse(raw));
  const p = (JSON.parse(escapeTex(raw)) as { p: string }).p;
  assert.equal(p, 'Tính $\\sqrt{2}\\cdot\\pi$, $\\frac{1}{2}\\times 4$, $a\\neq b$, $\\beta$, $\\left(x\\right)$.\nDòng "mới" á, đúng chuẩn $\\int_0^1$');
  assert.equal(escapeTex('{"a":"không có gạch chéo"}'), '{"a":"không có gạch chéo"}');
  assert.deepEqual(parseJson(escapeTex(String.raw`{"questions":[{"type":"short","prompt":"$\sqrt{16}$","answer_text":"4"}]}`)), { questions: [{ type: 'short', prompt: '$\\sqrt{16}$', answer_text: '4' }] });
});

test('cleanMathQuestions: nhận trắc nghiệm và tự gõ số, bỏ đáp án không phải số', () => {
  const qs = cleanMathQuestions({ questions: [
    { type: 'short', prompt: 'Tính $1+1$', answer_text: '2', think_s: 20, explain: 'Bằng 2' },
    { type: 'short', prompt: 'Đáp án căn', answer_text: '\\sqrt{2}' },
    { type: 'short', prompt: 'Đáp án là số JSON', answer_text: 7 },
    { type: 'mcq', prompt: 'Nghiệm của $2x=6$', options: ['$3$', '$2$', '$6$', '$12$'], answer: 0, think_s: 999 },
    { type: 'mcq', prompt: 'Ba lựa chọn', options: ['1', '2', '3'], answer: 0 },
    { type: 'short', prompt: 'Tính $1+1$', answer_text: '2' },
  ] });
  assert.deepEqual(qs.map((q) => q.prompt), ['Tính $1+1$', 'Đáp án là số JSON', 'Nghiệm của $2x=6$']);
  assert.deepEqual({ ...qs[0] }, { type: 'short', prompt: 'Tính $1+1$', options: [], answer: -1, answer_text: '2', think_s: 20, explain: 'Bằng 2' });
  assert.equal(qs[1].answer_text, '7');
  assert.equal(qs[2].think_s, 150, 'thời gian nghĩ bị chặn 10–150');
});

test('applyMathVerdicts: giữ khi giám khảo giải ra cùng kết quả (phân số = thập phân)', () => {
  const qs = cleanMathQuestions({ questions: [
    { type: 'short', prompt: 'a', answer_text: '7/4' },
    { type: 'short', prompt: 'b', answer_text: '1' },
    { type: 'mcq', prompt: 'c', options: ['1', '2', '3', '4'], answer: 2 },
    { type: 'mcq', prompt: 'd', options: ['1', '2', '3', '4'], answer: 2 },
    { type: 'short', prompt: 'e', answer_text: '3' },
  ] });
  const kept = applyMathVerdicts(qs, { results: [
    { i: 0, answer: '1.75', ok: true }, { i: 1, answer: '1/2', ok: true }, { i: 2, answer: 2, ok: true },
    { i: 3, answer: 2, ok: false }, // giám khảo bác
    // câu 4: không có kết quả
  ] });
  assert.deepEqual(kept.map((q) => q.prompt), ['a', 'c']);
  assert.deepEqual(applyMathVerdicts(qs, null), []);
});

test('verifyMathUser không gửi đáp án; prompt Toán đòi LaTeX và hai dạng câu', () => {
  const qs = cleanMathQuestions({ questions: [{ type: 'short', prompt: 'a', answer_text: '5', explain: 'lời giải' }, { type: 'mcq', prompt: 'b', options: ['1', '2', '3', '4'], answer: 1 }] });
  const sent = verifyMathUser(qs);
  assert.ok(!sent.includes('answer') && !sent.includes('lời giải'));
  assert.deepEqual(JSON.parse(sent).questions[0], { i: 0, prompt: 'a' });
  assert.match(MATH_GEN_SYSTEM, /\$\\frac\{3\}\{4\}\$/);
  assert.match(MATH_GEN_SYSTEM, /"\\\\frac"/);
  assert.match(MATH_GEN_SYSTEM, /"short"/);
});
