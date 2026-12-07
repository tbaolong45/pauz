import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, Shuffle } from 'lucide-react';
import { topicKind, topicLook } from '../lib/topics';
import { useApp } from '../lib/app';
import { rpc } from '../lib/supabase';
import { useToast } from '../components/ui';

export default function Training() {
  const { topics, profile } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();

  async function start(slug: string) {
    setBusy(true);
    try {
      const id = await rpc<string>('start_round', { p_topic: slug });
      nav(`/training/${id}`);
    } catch (e) {
      showToast((e as Error).message);
      setBusy(false);
    }
  }

  const sorted = [...topics].sort((a, b) => +profile.interests.includes(b.slug) - +profile.interests.includes(a.slug));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Mini training</h1>
          <p className="muted">10 câu mỗi lượt, mỗi câu 15–90 giây tùy độ dài và độ khó (Toán lớp 5–12: tới 3 phút). Trả lời càng nhanh càng nhiều điểm.</p>
        </div>
      </div>

      <div className="card tint-violet" style={{ marginBottom: 18 }}>
        <div className="grid grid-4" style={{ gap: 12 }}>
          {[['Dễ', '5đ'], ['Trung bình', '10đ'], ['Khó', '15đ'], ['Rất khó', '20đ']].map(([k, v]) => (
            <div key={k}><span className="num" style={{ fontSize: '1.5rem' }}>{v}</span> <span className="small muted">{k}</span></div>
          ))}
        </div>
        <p className="small" style={{ marginTop: 12 }}>
          Nhanh trong 1/3 thời gian: <b>×1.5</b> · trong 2/3: <b>×1.2</b> · Combo đúng liên tiếp 3 / 5 / 10 câu: thưởng <b>+5 / +10 / +20</b>
        </p>
      </div>

      <div className="topic-grid">
        {sorted.map((t) => {
          const [Icon, tint] = topicLook(t.slug);
          const fav = profile.interests.includes(t.slug);
          return (
            <button key={t.slug} className={`card lift tint-${tint} topic-card`} disabled={busy} onClick={() => start(t.slug)}>
              <span className="row between" style={{ width: '100%', alignItems: 'flex-start' }}>
                <span className="icon-chip" style={{ background: `var(--${tint})`, width: 56, height: 56 }}><Icon size={26} aria-hidden="true" /></span>
                {fav && <span className="chip" style={{ background: '#fff' }}><Heart size={14} aria-hidden="true" /> Bạn thích</span>}
              </span>
              <span style={{ marginTop: 'auto' }}>
                <h3>{t.name}</h3>
                <span className="small muted">{topicKind(t)}</span>
              </span>
              <span className="row small" style={{ fontWeight: 700, gap: 6 }}>Chơi 10 câu <ArrowRight size={16} aria-hidden="true" /></span>
            </button>
          );
        })}
        <button className="card lift topic-card" disabled={busy} onClick={() => start('random')} style={{ background: 'var(--violet)', color: '#fff' }}>
          <span className="icon-chip" style={{ background: '#fff', color: 'var(--violet)', width: 56, height: 56 }}><Shuffle size={26} aria-hidden="true" /></span>
          <span style={{ marginTop: 'auto' }}>
            <h3 style={{ color: '#fff' }}>Ngẫu nhiên</h3>
            <span className="small" style={{ opacity: 0.85 }}>Trộn câu hỏi từ các chủ đề bạn thích</span>
          </span>
          <span className="row small" style={{ fontWeight: 700, gap: 6 }}>Chơi 10 câu <ArrowRight size={16} aria-hidden="true" /></span>
        </button>
      </div>
      {toast}
    </>
  );
}
