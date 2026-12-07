import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AppProvider, useApp, useSession } from './lib/app';
import Layout from './components/Layout';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import Home from './pages/Home';
import Training from './pages/Training';
import Play from './pages/Play';
import Study from './pages/Study';
import Room from './pages/Room';
import Group from './pages/Group';
import Profile from './pages/Profile';
import Faq from './pages/Faq';
import Extension from './pages/Extension';
import Uninstalled from './pages/Uninstalled';
import Privacy from './pages/Privacy';
import Welcome from './pages/Welcome';

const Loading = () => <div className="center-screen muted">Đang tải…</div>;

function Routed() {
  const { profile } = useApp();
  // Giữa chừng onboarding vẫn mở được: trang cài extension (nút "Cài extension" chuyển sang ngay trong tab), FAQ và chính sách quyền riêng tư (link công khai trên Chrome Web Store).
  if (!profile.onboarded || !profile.committed_at) return (
    <Routes>
      <Route path="extension" element={<main className="main">
        <Link to="/" className="btn ghost sm" style={{ alignSelf: 'flex-start', marginLeft: -14 }}><ArrowLeft size={16} aria-hidden="true" /> Quay lại thiết lập tài khoản</Link>
        <Extension />
      </main>} />
      <Route path="faq" element={<main className="main"><Faq /></main>} />
      <Route path="privacy" element={<main className="main"><Privacy /></main>} />
      <Route path="*" element={<Onboarding />} />
    </Routes>
  );
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="training" element={<Training />} />
        <Route path="training/:roundId" element={<Play />} />
        <Route path="study" element={<Study />} />
        <Route path="study/room/:roomId" element={<Room />} />
        <Route path="group" element={<Group />} />
        <Route path="profile" element={<Profile />} />
        <Route path="faq" element={<Faq />} />
        <Route path="extension" element={<Extension />} />
        <Route path="uninstalled" element={<Uninstalled />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const session = useSession();
  if (session === undefined) return <Loading />;
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      {session ? (
        <AppProvider key={session.user.id} session={session} fallback={<Loading />}>
          <Routed />
        </AppProvider>
      ) : (
        <Routes>
          <Route path="faq" element={<main className="main"><Faq /></main>} />
          <Route path="privacy" element={<main className="main"><Privacy /></main>} />
          <Route index element={<Welcome />} />
          {/* đường dẫn khác (vd. /uninstalled) giữ nguyên URL: đăng nhập xong trang đó hiện ra */}
          <Route path="*" element={<Login />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
