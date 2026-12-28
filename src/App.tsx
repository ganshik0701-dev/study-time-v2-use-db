import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { ApiError } from './lib/api';
import { AuthProvider, useAuth } from './lib/auth';
import { EngineProvider } from './lib/session';
import { Cards } from './pages/Cards';
import { AuthCallback, Login } from './pages/Login';
import { Settings } from './pages/Settings';
import { Stats } from './pages/Stats';
import { Today } from './pages/Today';

const WEEK = 7 * 86_400_000;

function SignedIn({ userId }: { userId: string }) {
  // 오프라인에서도 카드와 설정이 보이도록 마지막으로 받은 내용을 보관한다.
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            gcTime: WEEK,
            staleTime: 30_000,
            networkMode: 'offlineFirst',
            retry: (count, e) => count < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
          },
        },
      }),
  );
  const [persister] = useState(() => createSyncStoragePersister({ storage: localStorage, key: `st2.cache.${userId}` }));
  return (
    <PersistQueryClientProvider client={client} persistOptions={{ persister, maxAge: WEEK, buster: '1' }}>
      <EngineProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Today />} />
            <Route path="cards" element={<Cards />} />
            <Route path="stats" element={<Stats />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </EngineProvider>
    </PersistQueryClientProvider>
  );
}

function Gate() {
  const { status, user } = useAuth();
  if (status === 'loading') return <p className="center">불러오는 중…</p>;
  if (user) return <SignedIn key={user.id} userId={user.id} />;
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  );
}
