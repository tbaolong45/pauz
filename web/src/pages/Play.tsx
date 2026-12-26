import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Check, Flame, Lightbulb, Sparkles, Timer, X } from 'lucide-react';
import { useApp } from '../lib/app';
import { rpc, supabase } from '../lib/supabase';
import { Bar, CountUp, useConfetti, useNow } from '../components/ui';
import MathText from '../components/MathText';
import { TEX_TOPICS } from '../lib/topics';

type Payload =
  | { type: 'stroop'; word: string; color: string }
  | { type: 'flanker'; arrows: string }
  | { type: 'gonogo'; shape: 'circle' | 'square' | 'triangle'; color: string }
  | null;

type Item = { idx: number; total: number; level: number; topic: string; kind: 'mcq' | 'short'; prompt: string; options: string[]; payload: Payload; time_limit: number; ai: boolean; elapsed_ms: number; combo: number; round_points: number };
type Result = { correct: boolean; answer: number; answer_text: string | null; points: number; bonus: number; combo: number; elapsed_ms: number; round_points: number; done: boolean; explain: string | null };
type Round = { correct: number; total_points: number; max_combo: number; topic: string };

const LEVEL = ['', 'Dễ', 'Trung bình', 'Khó', 'Rất khó'];
// Câu tự gõ: số nguyên, thập phân (phẩy hoặc chấm), phân số a/b. Server chấm lại (private.parse_num).
const NUM = /^[+-]?\d+([.,]\d+)?$|^[+-]?\d+\/[+-]?\d+$/;
const tidy = (s: string) => s.replace(/\s+/g, '').replace(/\u2212/g, '-');

/** key theo roundId: "Chơi tiếp" chỉ đổi URL, không có key thì trạng thái lượt cũ còn nguyên và lượt mới chạy ngầm. */
export default function Play() {
  const { roundId } = useParams();
  return <PlayRound key={roundId} roundId={roundId!} />;
}

function PlayRound({ roundId }: { roundId: string }) {
  const { refresh } = useApp();
  const nav = useNavigate();
  const [item, setItem] = useState<Item | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [typedErr, setTypedErr] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [err, setErr] = useState('');
  const sending = useRef(false);
  const now = useNow(100);
  const [confetti, fireConfetti] = useConfetti();

  const load = useCallback(async () => {
    setPicked(null);
    setResult(null);
    setTyped('');
    setTypedErr('');
    try {
      const it = await rpc<Item | null>('next_item', { p_round: roundId });
      if (!it) {
        const { data } = await supabase.from('quiz_rounds').select('correct, total_points, max_combo, topic').eq('id', roundId).single();
        setRound(data as Round);
        setItem(null);
        if ((data as Round).correct >= 7) fireConfetti();
        refresh();
        return;
      }
      setItem(it);
      setDeadline(Date.now() - it.elapsed_ms + it.time_limit * 1000);
      sending.current = false;
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [roundId, refresh, fireConfetti]);

  useEffect(() => { load(); }, [load]);

  const answer = useCallback(async (choice: number, text?: string) => {
    if (!item || sending.current) return;
    sending.current = true;
    setPicked(choice);
    try {
      const r = await rpc<Result>('answer_item', { p_round: roundId, p_idx: item.idx, p_choice: choice, p_text: text ?? null });
      setResult(r);
      // sai mà có giải thích: chờ người chơi đọc xong rồi bấm "Câu tiếp"
      if (r.correct || !r.explain) window.setTimeout(load, r.correct ? 1100 : 1700);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [item, roundId, load]);

  const submitShort = () => {
    const t = tidy(typed);
    if (!NUM.test(t)) { setTypedErr('Nhập một số: số nguyên, số thập phân hoặc phân số a/b'); return; }
    // "1.500" dễ là 1500 viết kiểu Việt Nam: hỏi lại thay vì chấm 1,5
    if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) { setTypedErr('Không dùng dấu chấm phân cách hàng nghìn: gõ 1500; số thập phân dùng dấu phẩy, ví dụ 1,5'); return; }
    answer(0, t);
  };

  // Phím tắt: 1–4 hoặc A–D; câu 2 lựa chọn: ←/→, Space = "Bấm". Câu tự gõ không có phím tắt (phím số dùng để gõ).
  useEffect(() => {
    if (!item || result || item.kind === 'short') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      let i = '1234'.indexOf(k);
      if (i < 0) i = 'abcd'.indexOf(k);
      if (item.options.length === 2) {
        if (k === 'arrowleft') i = 0;
        if (k === 'arrowright') i = 1;
        if (k === ' ' && item.payload?.type === 'gonogo') i = 0;
      }
      if (i >= 0 && i < item.options.length) { e.preventDefault(); answer(i); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, result, answer]);

  const waiting = !!result && !result.correct && !!result.explain;
  const explainRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!waiting) return;
    // một lần khi giải thích hiện ra (đồng hồ re-render 10 lần/giây, không được cuộn/focus lại mỗi lần)
    explainRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    nextRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); load(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [waiting, load]);

  const left = Math.max(0, deadline - now);
  useEffect(() => {
    if (item && !result && left === 0 && deadline > 0) answer(-1);
  }, [left, item, result, deadline, answer]);

  if (err) return <div className="card"><p className="error">{err}</p><Link className="btn" to="/training" style={{ marginTop: 12 }}>Quay lại</Link></div>;

  if (round) {
    return (
      <div className="play"><div className="card stack" style={{ width: '100%', maxWidth: 640, margin: '0 auto', textAlign: 'center', padding: 32 }}>
        <h1>Hoàn thành lượt chơi!</h1>
        <div className="grid grid-3" style={{ gap: 12, marginTop: 8 }}>
          <div className="card tint-mint"><div className="num" style={{ fontSize: '2rem' }}>{round.correct}/10</div><div className="small muted">Câu đúng</div></div>
          <div className="card tint-yellow"><div className="num" style={{ fontSize: '2rem' }}>+<CountUp value={round.total_points} ms={1200} /></div><div className="small muted">Điểm</div></div>
          <div className="card tint-orange"><div className="num" style={{ fontSize: '2rem' }}>{round.max_combo}</div><div className="small muted">Combo dài nhất</div></div>
        </div>
        <p className="muted">Điểm đã vào ví. Đổi ra phút lướt ở Trang chủ, hoặc để dành giữ streak.</p>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={async () => nav(`/training/${await rpc<string>('start_round', { p_topic: round.topic })}`, { replace: true })}>Chơi tiếp</button>
          <Link className="btn" to="/">Đổi điểm</Link>
          <Link className="btn ghost" to="/training">Chọn chủ đề khác</Link>
        </div>
        {confetti}
      </div></div>
    );
  }

  if (!item) return <p className="muted">Đang tải câu hỏi…</p>;

  const reveal = (i: number) => {
    if (!result) return picked === i ? 'var(--violet-soft)' : '#fff';
    if (i === result.answer) return 'var(--mint)';
    if (i === picked) return 'var(--pink)';
    return '#fff';
  };
  const twoChoice = item.options.length === 2;
  const limitMs = item.time_limit * 1000;
  const long = item.prompt.length > 140 || item.prompt.includes('\n');
  const short = item.kind === 'short';
  const show = (s: string, big = false) => (TEX_TOPICS.has(item.topic) ? <MathText text={s} big={big} /> : s);

  return (
    <div className="play">
      <div className="row between wrap" style={{ marginBottom: 12 }}>
        <div className="row">
          <span className="chip">Câu {item.idx + 1}/{item.total} · {LEVEL[item.level]}</span>
          {item.ai && <span className="chip" style={{ background: 'var(--sky)' }} title="Câu hỏi do AI sinh, đã kiểm tra chéo với nguồn trên web"><Sparkles size={14} aria-hidden="true" /> AI sinh</span>}
        </div>
        <div className="row">
          {(result?.combo ?? item.combo) >= 2 && <span key={result?.combo ?? item.combo} className="chip pulse" style={{ background: 'var(--orange)' }}><Flame size={14} aria-hidden="true" /> Combo {result?.combo ?? item.combo}</span>}
          <span className="chip" style={{ background: 'var(--yellow)' }}><CountUp value={result?.round_points ?? item.round_points} /> điểm</span>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 16 }}>
        <Timer size={18} aria-hidden="true" />
        <div style={{ flex: 1 }}><Bar value={result ? 0 : Math.min(left, limitMs)} max={limitMs} color={left * 3 < limitMs ? 'var(--red)' : 'var(--violet)'} label="Thời gian còn lại" /></div>
        <span className="num" style={{ minWidth: 32, textAlign: 'right' }}>{Math.ceil(Math.min(left, limitMs) / 1000)}</span>
      </div>

      <div key={item.idx} className={`card${result ? (result.correct ? ' pop' : ' shake') : ''}`}
        style={{ padding: long ? 'clamp(18px, 4vw, 32px)' : 32, textAlign: 'center', position: 'relative',
          background: result ? (result.correct ? 'var(--mint-soft)' : 'var(--pink-soft)') : '#fff', transition: 'background 200ms' }}>
        {result?.correct && <span className="float-pts" aria-hidden="true">+{result.points + result.bonus}</span>}
        <Stimulus payload={item.payload} />
        <h2 className={long ? 'play-passage' : undefined}
          style={long ? undefined : { fontSize: item.payload ? '1.2rem' : 'clamp(1.4rem, 3vw, 2rem)', marginTop: item.payload ? 16 : 0 }}>{show(item.prompt)}</h2>
      </div>

      {short ? (
        <form key={`short-${item.idx}`} className="play-short" onSubmit={(e) => { e.preventDefault(); submitShort(); }}>
          <label htmlFor="short-answer" className="small" style={{ fontWeight: 700 }}>Đáp án của bạn</label>
          <div className="row">
            <input id="short-answer" className="input" autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="send"
              maxLength={40} value={typed} disabled={!!result || picked !== null} placeholder="Ví dụ: 12 · -3,5 · 7/4"
              aria-invalid={!!typedErr} aria-describedby="short-hint"
              onChange={(e) => { setTyped(e.target.value); setTypedErr(''); }}
              style={{ flex: 1, minWidth: 0, fontSize: '1.3rem', background: result ? (result.correct ? 'var(--mint)' : 'var(--pink)') : '#fff' }} />
            <button className="btn primary" disabled={!!result || picked !== null || !typed.trim()}>Trả lời</button>
          </div>
          <p id="short-hint" className={typedErr ? 'error small' : 'small muted'}>{typedErr || 'Gõ một số: số nguyên, số thập phân hoặc phân số a/b, không dùng dấu chấm hàng nghìn'}</p>
        </form>
      ) : (
      <div className={`grid ${twoChoice ? 'grid-2' : 'grid-2'}`} style={{ marginTop: 20, gap: 14 }}>
        {item.options.map((o, i) => (
          <button key={`${item.idx}-${i}`} className={`btn block${result && i === result.answer ? ' pop' : ''}`} disabled={!!result || picked !== null}
            onClick={() => answer(i)}
            style={{ minHeight: twoChoice ? 88 : 68, justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal',
              borderRadius: 18, background: reveal(i), opacity: 1, fontSize: twoChoice ? '1.3rem' : '1.05rem' }}>
            {!twoChoice && <span className="kbd" style={{ flex: 'none' }}>{i + 1}</span>}
            <span style={{ flex: 1, textAlign: twoChoice ? 'center' : 'left' }}>{show(o, true)}</span>
            {result && i === result.answer && <Check aria-label="Đáp án đúng" />}
            {result && i === picked && i !== result.answer && <X aria-label="Bạn chọn sai" />}
          </button>
        ))}
      </div>
      )}

      <div aria-live="polite" style={{ minHeight: 56, marginTop: 16, textAlign: 'center' }}>
        {result && (
          result.correct
            ? <p className="num" style={{ fontSize: '1.5rem', color: '#047857' }}>Chính xác! +{result.points}{result.bonus > 0 && ` · Combo +${result.bonus}`} <span className="small muted">({(result.elapsed_ms / 1000).toFixed(1)} giây)</span></p>
            : <>
              <p className="num" style={{ fontSize: '1.5rem', color: 'var(--red)' }}>{picked === -1 ? 'Hết giờ!' : 'Chưa đúng rồi'}</p>
              {short && result.answer_text && <p>Đáp án đúng: <strong className="num">{result.answer_text.replace('.', ',')}</strong></p>}
            </>
        )}
        {waiting && (
          <div className="card tint-yellow play-explain" ref={explainRef}>
            <p className="row" style={{ fontWeight: 700, gap: 6 }}><Lightbulb size={18} aria-hidden="true" /> Giải thích</p>
            <p>{show(result.explain ?? '')}</p>
            <button className="btn primary" onClick={load} ref={nextRef}>{result.done ? 'Xem kết quả' : 'Câu tiếp'} <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        )}
        {!result && !short && (
          <p className="small muted">
            Phím tắt: {twoChoice
              ? item.payload?.type === 'gonogo' ? <><span className="kbd">Space</span> hoặc <span className="kbd">←</span> Bấm · <span className="kbd">→</span> Không bấm</> : <><span className="kbd">←</span> <span className="kbd">→</span></>
              : <><span className="kbd">1</span>–<span className="kbd">4</span> hoặc <span className="kbd">A</span>–<span className="kbd">D</span></>}
          </p>
        )}
      </div>
    </div>
  );
}

function Stimulus({ payload }: { payload: Payload }) {
  if (!payload) return null;
  if (payload.type === 'stroop')
    return <div className="num" style={{ fontSize: 'clamp(3rem, 9vw, 5rem)', color: payload.color, letterSpacing: 2 }} aria-label={`Chữ ${payload.word}`}>{payload.word}</div>;
  if (payload.type === 'flanker')
    // cỡ chữ theo số mũi tên: dãy 9 mũi tên (cấp Rất khó) không được tràn khỏi thẻ trên điện thoại hẹp
    return <div className="num" style={{ fontSize: `clamp(1.2rem, ${(58 / payload.arrows.length).toFixed(2)}vw, 4.5rem)`, letterSpacing: 4, whiteSpace: 'nowrap' }} aria-label={`Dãy mũi tên ${payload.arrows}`}>{payload.arrows}</div>;
  const s = 120;
  return (
    <svg width={s} height={s} viewBox="0 0 100 100" role="img" aria-label="Hình cần phản xạ" style={{ display: 'block', margin: '0 auto' }}>
      {payload.shape === 'circle' && <circle cx="50" cy="50" r="42" fill={payload.color} stroke="#1E1B3A" strokeWidth="4" />}
      {payload.shape === 'square' && <rect x="10" y="10" width="80" height="80" rx="8" fill={payload.color} stroke="#1E1B3A" strokeWidth="4" />}
      {payload.shape === 'triangle' && <polygon points="50,8 94,90 6,90" fill={payload.color} stroke="#1E1B3A" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
}
