import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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

const Loading = () => <div className="center-screen muted">Đang tải…</div>;

function Routed() {
  const { profile } = useApp();
  // Trang cài extension mở được giữa chừng onboarding (nút "Cài extension" ở bước quyền mở nó trong tab mới).
  if (!profile.onboarded || !profile.committed_at) return (
    <Routes>
      <Route path="extension" element={<main className="main"><Extension /></main>} />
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
          <Route path="*" element={<Login />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
