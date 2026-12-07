// Chạy: node --test supabase/functions/gen-questions/lib.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyVerdicts, cleanQuestions, costUsd, GEN_SYSTEM, genUser, isPeak, parseJson, sameSecret, searchedHosts, shuffleQ, verifyUser } from './lib.ts';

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
