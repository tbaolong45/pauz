import { useEffect, useState } from 'react';

type Katex = typeof import('katex').default;
let loading: Promise<Katex> | null = null;
// Tải KaTeX (JS + CSS + font) chỉ khi gặp câu Toán, không làm nặng trang chính.
const loadKatex = () =>
  (loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => m.default)
    .catch((e) => { loading = null; throw e; })); // mất mạng: lần sau thử tải lại

/**
 * Chữ có công thức LaTeX trong $...$. Chỉ dùng cho chủ đề Toán: chủ đề khác có thể có "$" nghĩa là đô la.
 * `big`: phân số cỡ đầy đủ (\displaystyle), cho lựa chọn trắc nghiệm vốn chỉ có một công thức ngắn.
 */
export default function MathText({ text, big = false }: { text: string; big?: boolean }) {
  const [katex, setKatex] = useState<Katex | null>(null);
  useEffect(() => {
    let alive = true;
    loadKatex().then((k) => { if (alive) setKatex(k); });
    return () => { alive = false; };
  }, []);
  return text.split(/(\$[^$]+\$)/g).map((part, i) => {
    if (part.length < 3 || part[0] !== '$' || part.at(-1) !== '$') return part;
    const tex = (big ? '\\displaystyle ' : '') + part.slice(1, -1);
    // KaTeX tự escape (trust mặc định false: không \href, không HTML thô)
    return katex
      ? <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false }) }} />
      : <span key={i}>{part.slice(1, -1)}</span>;
  });
}
