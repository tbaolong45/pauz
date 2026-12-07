import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Flag, Flame, Heart, KeyRound, PartyPopper, Send, ThumbsUp, type LucideIcon } from 'lucide-react';
import { rpc, supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import type { Message } from '../lib/types';
import { Avatar } from './ui';
import type { Look } from '../lib/avatar';

export type People = Record<string, Look>;
type Reaction = { message_id: number; user_id: string; kind: string };

const REACTIONS: [string, LucideIcon, string][] = [
  ['heart', Heart, 'Thả tim'], ['flame', Flame, 'Lửa'], ['thumbs', ThumbsUp, 'Thích'], ['party', PartyPopper, 'Chúc mừng'],
];

/** Chat realtime cho nhóm (group_id) hoặc phòng học (room_id). */
export default function Chat({ column, id, people, onStranger }: {
  column: 'group_id' | 'room_id'; id: string; people: People;
  /** gọi khi có tin (kể cả tin hệ thống "đã vào/rời") để trang cha tải lại danh sách thành viên */
  onStranger?: () => void;
}) {
  const { session } = useApp();
  const me = session.user.id;
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const idsRef = useRef<number[]>([]);
  const peopleRef = useRef(people);
  const strangerRef = useRef(onStranger);
  useEffect(() => { peopleRef.current = people; strangerRef.current = onStranger; }, [people, onStranger]);
  useEffect(() => { idsRef.current = msgs.map((m) => m.id); }, [msgs]);

  useEffect(() => {
    let alive = true;
    const loadReactions = async (ids: number[]) => {
      if (!ids.length) return;
      const { data } = await supabase.from('message_reactions').select('*').in('message_id', ids);
      if (alive) setReactions((data ?? []) as Reaction[]);
    };
    supabase.from('messages').select('id, user_id, kind, body, created_at, meta').eq(column, id).order('id', { ascending: false }).limit(100)
      .then(({ data }) => {
        const list = ((data ?? []) as Message[]).reverse();
        if (!alive) return;
        setMsgs(list);
        loadReactions(list.map((m) => m.id));
      });

    const ch = supabase.channel(`chat:${column}:${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `${column}=eq.${id}` },
        (p) => {
          const m = p.new as Message;
          if (m.kind === 'system' || (m.user_id && !peopleRef.current[m.user_id])) strangerRef.current?.();
          if (m.meta?.type === 'unlock_request' && m.user_id !== me && document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted')
            new Notification('Pauz: bạn bè cần mã duyệt', { body: m.body });
          setMsgs((xs) => (xs.some((x) => x.id === m.id) ? xs : [...xs, m]));
        })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' },
        () => loadReactions(idsRef.current))
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [column, id, me]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    const { data } = await supabase.from('messages').insert({ [column]: id, body }).select('id, user_id, kind, body, created_at, meta').single();
    if (data) setMsgs((xs) => (xs.some((x) => x.id === data.id) ? xs : [...xs, data as Message]));
  }

  async function react(messageId: number, kind: string) {
    const mine = reactions.find((r) => r.message_id === messageId && r.user_id === me && r.kind === kind);
    if (mine) {
      setReactions((rs) => rs.filter((r) => r !== mine));
      await supabase.from('message_reactions').delete().match({ message_id: messageId, user_id: me, kind });
    } else {
      setReactions((rs) => [...rs, { message_id: messageId, user_id: me, kind }]);
      await supabase.from('message_reactions').insert({ message_id: messageId, kind });
    }
  }

  // yêu cầu xin mã đã xong (có tin unlock_done) thì thẻ không còn nút cấp mã
  const done = new Set(msgs.filter((x) => x.meta?.type === 'unlock_done').map((x) => x.meta?.request_id));
  return (
    <div className="card chat-card">
      <div ref={listRef} className="stack" style={{ flex: 1, overflowY: 'auto', padding: 20, gap: 14 }} aria-live="polite">
        {msgs.length === 0 && <p className="empty">Chưa có tin nhắn. Gửi lời chào đầu tiên nhé!</p>}
        {msgs.map((m) => {
          const p = m.user_id ? people[m.user_id] : undefined;
          const name = p?.display_name ?? 'Thành viên cũ';
          const mineMsg = m.user_id === me;
          const rs = reactions.filter((r) => r.message_id === m.id);
          if (m.kind === 'system') return <SystemCard key={m.id} m={m} mine={mineMsg} closed={done.has(m.meta?.request_id)} />;
          return (
            <div key={m.id} className="row msg-in" style={{ alignItems: 'flex-start', flexDirection: mineMsg ? 'row-reverse' : 'row' }}>
              <Avatar id={m.user_id ?? undefined} p={p ?? { display_name: name, avatar_color: '#5B5876' }} size={34} />
              <div style={{ maxWidth: '75%' }}>
                <div className="small muted" style={{ textAlign: mineMsg ? 'right' : 'left' }}>
                  <span className="name-tag">{mineMsg ? 'Bạn' : name}</span> · {new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                </div>
                <div style={{ background: mineMsg ? 'var(--violet)' : 'var(--pink-soft)', color: mineMsg ? '#fff' : 'inherit',
                  border: 'var(--line)', borderRadius: 16, padding: '8px 14px', overflowWrap: 'anywhere' }}>{m.body}</div>
                <div className="row" style={{ gap: 4, marginTop: 4, justifyContent: mineMsg ? 'flex-end' : 'flex-start' }}>
                  {REACTIONS.map(([kind, Icon, label]) => {
                    const n = rs.filter((r) => r.kind === kind).length;
                    const on = rs.some((r) => r.kind === kind && r.user_id === me);
                    return (
                      <button key={`${kind}-${on}`} className={on ? 'pop' : undefined} onClick={() => react(m.id, kind)} aria-label={`${label}${n ? ` (${n})` : ''}`} aria-pressed={on}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 2, minHeight: 28, minWidth: 28, padding: '0 6px', borderRadius: 999,
                          border: on ? '2px solid var(--ink)' : '2px solid transparent', background: on ? 'var(--yellow)' : 'transparent', cursor: 'pointer',
                          opacity: n || on ? 1 : 0.45, fontSize: '0.8rem', fontWeight: 700 }}>
                        <Icon size={14} aria-hidden="true" />{n > 0 && n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form className="row" onSubmit={send} style={{ borderTop: 'var(--line)', padding: 12 }}>
        <label className="sr-only" htmlFor={`msg-${id}`}>Tin nhắn</label>
        <input id={`msg-${id}`} className="input" maxLength={1000} placeholder="Nhắn gì đó…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary icon-btn" aria-label="Gửi"><Send size={18} /></button>
      </form>
    </div>
  );
}

/** Tin hệ thống. Có meta thì hiện thành thẻ: bỏ cuộc (kèm lý do), xin mã duyệt (bạn khác bấm cấp mã), cảnh báo. */
function SystemCard({ m, mine, closed }: { m: Message; mine: boolean; closed: boolean }) {
  const t = m.meta?.type;
  if (t === 'giveup')
    return (
      <div className="sys-card msg-in" style={{ background: '#FFE4E8' }}>
        <div className="row" style={{ fontWeight: 700, gap: 8 }}><Flag size={16} color="var(--red)" aria-hidden="true" /> {m.body}</div>
        <p className="small" style={{ marginTop: 6 }}>Lý do: <i>“{String(m.meta?.reason ?? '')}”</i></p>
      </div>
    );
  if (t === 'unlock_request') return <UnlockCard m={m} mine={mine} closed={closed} />;
  const warn = (t === 'uninstall' && !m.meta?.approved) || t === 'study_violation';
  return (
    <div className="chip msg-in" style={{ alignSelf: 'center', background: warn ? '#FFE4E8' : 'var(--yellow-soft)', fontWeight: 600, whiteSpace: 'normal', textAlign: 'center' }}>
      {t?.startsWith('unlock') && <KeyRound size={14} aria-hidden="true" />}{m.body}
    </div>
  );
}

function UnlockCard({ m, mine, closed }: { m: Message; mine: boolean; closed: boolean }) {
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const reason = m.meta?.reason ? String(m.meta.reason) : '';
  async function issue() {
    setBusy(true);
    setErr('');
    try { setCode(await rpc<{ code: string; expires_at: string }>('issue_unlock_code', { p_request: m.meta?.request_id })); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="sys-card msg-in stack" style={{ background: 'var(--violet-soft)', gap: 8 }}>
      <div className="row" style={{ fontWeight: 700, gap: 8 }}><KeyRound size={16} color="var(--violet)" aria-hidden="true" /> {m.body}</div>
      {reason && <p className="small">Lý do: <i>“{reason}”</i></p>}
      {closed && !code ? (
        <p className="small muted">Yêu cầu này đã xong.</p>
      ) : mine ? (
        <p className="small muted">Đang chờ một bạn trong nhóm cấp mã. Nhập mã trong extension, hoặc chờ đủ 24 giờ để tự mở.</p>
      ) : code ? (
        <div>
          <div className="otp" aria-label={`Mã duyệt ${code.code.split('').join(' ')}`}>{code.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>
          <p className="small">Gửi mã này cho bạn ấy. Hết hạn lúc {new Date(code.expires_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}.</p>
        </div>
      ) : (
        <>
          <p className="small muted">Chỉ cấp khi bạn thấy lý do hợp lý. Mã có hiệu lực 10 phút.</p>
          <button className="btn sm primary" disabled={busy} onClick={issue} style={{ alignSelf: 'flex-start' }}>Cấp mã 6 số</button>
        </>
      )}
      {err && <p className="error small" role="alert">{err}</p>}
    </div>
  );
}
