import { createClient, type User } from '@supabase/supabase-js';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Api } from './api';
import { demoApi } from './demoApi';
import { supabaseApi } from './supabaseApi';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const db = url && publishableKey ? createClient(url, publishableKey, { auth: { flowType: 'pkce' } }) : null;

/** Supabase 설정이 없으면 이 브라우저에만 저장하는 체험 모드 */
export const isDemo = !db;

export interface AppUser {
  id: string;
  name: string;
  email: string;
}

interface Auth {
  status: 'loading' | 'out' | 'in';
  user: AppUser | null;
  api: Api | null;
  signIn(): Promise<void>;
  /** 계정을 삭제했으면 이 브라우저의 데이터도 지운다. */
  signOut(options?: { wipe: boolean }): Promise<void>;
}

const LAST_USER = 'st2.user';
const AuthContext = createContext<Auth | null>(null);

const toUser = (u: User): AppUser => ({
  id: u.id,
  name: String(u.user_metadata.full_name ?? u.user_metadata.name ?? u.email ?? ''),
  email: u.email ?? '',
});

function lastUser(): AppUser | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER) ?? 'null') as AppUser | null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(() => (isDemo ? lastUser() : null));
  const [loading, setLoading] = useState(!isDemo);

  useEffect(() => {
    if (!db) return;
    const keep = (next: AppUser | null) => {
      if (next) localStorage.setItem(LAST_USER, JSON.stringify(next));
      // 토큰만 갱신됐을 때 화면 전체를 다시 만들지 않는다.
      setUser((prev) => (prev?.id === next?.id ? prev : next));
      setLoading(false);
    };
    void db.auth.getSession().then(({ data, error }) => {
      // 오프라인이라 토큰을 갱신하지 못했으면 마지막 사용자로 연다.
      if (!data.session && error && error.name === 'AuthRetryableFetchError') keep(lastUser());
      else keep(data.session ? toUser(data.session.user) : null);
    });
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') keep(null);
      else if (session) keep(toUser(session.user));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<Auth>(() => {
    const api = !user
      ? null
      : db
        ? supabaseApi(db, user.id)
        : demoApi(localStorage, Intl.DateTimeFormat().resolvedOptions().timeZone);
    return {
      status: loading ? 'loading' : user ? 'in' : 'out',
      user,
      api,
      async signIn() {
        if (!db) {
          const demo = { id: 'demo', name: '체험 사용자', email: '' };
          localStorage.setItem(LAST_USER, JSON.stringify(demo));
          setUser(demo);
          return;
        }
        const { error } = await db.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${location.origin}/auth/callback` },
        });
        if (error) throw error;
      },
      async signOut(options) {
        if (user) {
          localStorage.removeItem(`st2.cache.${user.id}`);
          if (options?.wipe) {
            localStorage.removeItem(`st2.timer.${user.id}`);
            localStorage.removeItem(`st2.outbox.${user.id}`);
          }
        }
        localStorage.removeItem(LAST_USER);
        if (db) await db.auth.signOut({ scope: 'local' });
        setUser(null);
      },
    };
  }, [user, loading]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('AuthProvider가 필요합니다.');
  return auth;
}
