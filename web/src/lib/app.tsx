import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { rpc, supabase } from './supabase';
import { syncExtension } from './extension';
import type { Profile, Summary, Topic } from './types';

type AppCtx = {
  session: Session;
  profile: Profile;
  summary: Summary | null;
  topics: Topic[];
  /** ms cần cộng vào Date.now() để ra giờ server */
  clockOffset: number;
  refresh: () => Promise<void>;
  saveProfile: (patch: Partial<Profile>) => Promise<void>;
};

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp ngoài AppProvider');
  return v;
}

export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export function AppProvider({ session, children, fallback }: { session: Session; children: ReactNode; fallback: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [clockOffset, setClockOffset] = useState(0);

  const refresh = useCallback(async () => {
    const t0 = Date.now();
    const s = await rpc<Summary>('my_summary');
    setClockOffset(new Date(s.server_now).getTime() - (t0 + Date.now()) / 2);
    setSummary(s);
  }, []);

  useEffect(() => {
    const uid = session.user.id;
    supabase.from('profiles').select('*').eq('id', uid).single().then(({ data }) => setProfile(data as Profile));
    supabase.from('topics').select('*').order('sort').then(({ data }) => setTopics((data ?? []) as Topic[]));
    refresh();
  }, [session.user.id, refresh]);

  useEffect(() => syncExtension(session.user.id), [session.user.id]);

  const saveProfile = useCallback(async (patch: Partial<Profile>) => {
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', session.user.id).select().single();
    if (error) throw error;
    setProfile(data as Profile);
  }, [session.user.id]);

  if (!profile) return <>{fallback}</>;
  return (
    <Ctx.Provider value={{ session, profile, summary, topics, clockOffset, refresh, saveProfile }}>
      {children}
    </Ctx.Provider>
  );
}
