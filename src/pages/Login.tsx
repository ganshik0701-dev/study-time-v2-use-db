import { useState } from 'react';
import { Link } from 'react-router';
import { isDemo, useAuth } from '../lib/auth';
import { pathOf, pattern } from '../lib/symbols';

const DECO = [['#9BE3B4', 'triangle'], ['#FFB8D2', 'circle'], ['#8FD3FF', 'diamond']] as const;

export function Login() {
  const { signIn } = useAuth();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    setError(false);
    try {
      await signIn();
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <main className="login">
      <div className="login-cards" aria-hidden="true">
        {DECO.map(([color, symbol]) => <span key={color} style={{ backgroundColor: color, backgroundImage: pattern(pathOf(symbol), 40) }} />)}
      </div>
      <h1>스터디 타임</h1>
      <p className="lead">카드를 한 장씩 놓아 공부하고, 끝낸 카드를 쌓아 보세요.</p>
      {error && <p className="error" role="alert">로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>}
      <button type="button" className="btn primary big" onClick={() => void go()} disabled={busy}>
        {isDemo ? '체험 모드로 시작' : 'Google로 로그인'}
      </button>
      {isDemo && <p className="hint">로그인 서버가 연결되지 않아 이 브라우저에만 저장돼요.</p>}
    </main>
  );
}

export function AuthCallback() {
  const failed = new URLSearchParams(location.search).has('error');
  // 성공하면 Supabase가 code를 처리한 뒤 로그인 상태로 바뀌어 이 화면이 사라진다.
  return (
    <main className="login">
      <h1>{failed ? '로그인하지 못했어요' : '로그인하는 중…'}</h1>
      <Link to="/login" replace>로그인 화면으로 돌아가기</Link>
    </main>
  );
}
