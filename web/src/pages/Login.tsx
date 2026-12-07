import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { errorText, supabase } from '../lib/supabase';

// Bật nút Google khi project Supabase đã cấu hình provider Google
const GOOGLE = import.meta.env.VITE_ENABLE_GOOGLE === 'true';
// Chỉ kiểm tra định dạng (tên@miền.đuôi), không gửi mail xác nhận
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export default function Login() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'in' | 'up'>(params.get('mode') === 'up' ? 'up' : 'in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    const addr = email.trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) return setEmailErr(addr ? 'Email chưa đúng định dạng, ví dụ: ten@gmail.com' : 'Nhập email của bạn.');
    if (mode === 'up' && password.length < 6) return setErr('Mật khẩu cần ít nhất 6 ký tự.');
    if (!password) return setErr('Nhập mật khẩu.');
    setBusy(true);
    const { error } = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email: addr, password })
      : await supabase.auth.signUp({ email: addr, password });
    setBusy(false);
    if (error) setErr(errorText(error));
  }

  async function google() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + import.meta.env.BASE_URL } });
    if (error) setErr(errorText(error));
  }

  return (
    <div className="center-screen">
      <div className="card" style={{ width: 'min(440px, 100%)', padding: 32 }}>
        <Link to="/" className="brand" style={{ padding: 0, marginBottom: 20, textDecoration: 'none' }}>
          <span className="brand-mark"><Zap size={20} aria-hidden="true" /></span>Pauz
        </Link>
        <h1 style={{ fontSize: '1.9rem' }}>{mode === 'in' ? 'Chào mừng trở lại!' : 'Tạo tài khoản'}</h1>
        <p className="muted" style={{ margin: '6px 0 20px' }}>Lướt ít lại, sống nhiều hơn. Kiếm phút lướt bằng chính nỗ lực của bạn.</p>

        {GOOGLE && (
          <>
            <button className="btn block" onClick={google} type="button">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Tiếp tục với Google
            </button>
            <div className="row muted small" style={{ margin: '16px 0' }}>
              <hr style={{ flex: 1, border: 0, borderTop: '1px solid #ccc' }} />hoặc<hr style={{ flex: 1, border: 0, borderTop: '1px solid #ccc' }} />
            </div>
          </>
        )}

        <form className="stack" onSubmit={submit} noValidate>
          <label className="field">Email
            <input className="input" type="email" autoComplete="email" required value={email} placeholder="ten@gmail.com"
              aria-invalid={!!emailErr} aria-describedby={emailErr ? 'email-err' : undefined}
              onChange={(e) => { setEmail(e.target.value); setEmailErr(''); }}
              onBlur={() => setEmailErr(email.trim() && !EMAIL_RE.test(email.trim()) ? 'Email chưa đúng định dạng, ví dụ: ten@gmail.com' : '')} />
            {emailErr && <span id="email-err" className="error" role="alert">{emailErr}</span>}
          </label>
          <label className="field">Mật khẩu
            <input className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            {mode === 'up' && <span className="hint">Ít nhất 6 ký tự.</span>}
          </label>
          {err && <p className="error" role="alert">{err}</p>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Đang xử lý…' : mode === 'in' ? 'Đăng nhập' : 'Đăng ký'}</button>
        </form>

        <p className="small" style={{ marginTop: 16, textAlign: 'center' }}>
          {mode === 'in' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
          <button className="btn ghost sm" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); }}>
            {mode === 'in' ? 'Đăng ký' : 'Đăng nhập'}
          </button>
        </p>
        <p className="small muted" style={{ textAlign: 'center' }}><Link to="/faq">Câu hỏi thường gặp</Link></p>
      </div>
    </div>
  );
}
