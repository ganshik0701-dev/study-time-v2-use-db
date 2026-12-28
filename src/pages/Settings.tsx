import { useState } from 'react';
import { Confirm, Dialog } from '../components/Dialog';
import { TypeEditor } from '../components/TypeEditor';
import { errorMessage } from '../lib/api';
import { isDemo, useAuth } from '../lib/auth';
import { useApi, useEngine, useSave, useSettings, useSubjects } from '../lib/session';
import { clampInt } from '../lib/time';
import { toast } from '../lib/toast';
import type { Settings as SettingsRow, Subject } from '../lib/types';
import { askNotification } from '../timer/alerts';

const ZONES = [
  ['Asia/Seoul', '서울'], ['Asia/Tokyo', '도쿄'], ['Asia/Shanghai', '상하이'], ['Asia/Singapore', '싱가포르'],
  ['Europe/London', '런던'], ['Europe/Paris', '파리'], ['America/New_York', '뉴욕'], ['America/Los_Angeles', '로스앤젤레스'],
  ['Australia/Sydney', '시드니'],
] as const;

function Defaults({ settings }: { settings: SettingsRow }) {
  const save = useSave();
  const [focus, setFocus] = useState(String(settings.focus_minutes));
  const [rest, setRest] = useState(String(settings.break_minutes));
  const put = (patch: Partial<SettingsRow>) => void save((api) => api.updateSettings(patch));
  const zones = ZONES.some(([z]) => z === settings.timezone) ? ZONES : [[settings.timezone, settings.timezone] as const, ...ZONES];
  return (
    <section className="box yellow">
      <h2>새 카드 기본값</h2>
      <div>
        <p className="hint">새 카드와 빠른 시작에 쓰여요. 이미 만든 카드는 각 카드의 설정에서 바꾸세요.</p>
        <div className="two">
          <label>공부(분)
            <input type="number" min={1} max={180} value={focus} onChange={(e) => setFocus(e.target.value)} onBlur={() => { const n = clampInt(focus, 1, 180); setFocus(String(n)); if (n !== settings.focus_minutes) put({ focus_minutes: n }); }} />
          </label>
          <label>휴식(분)
            <input type="number" min={1} max={60} value={rest} onChange={(e) => setRest(e.target.value)} onBlur={() => { const n = clampInt(rest, 1, 60); setRest(String(n)); if (n !== settings.break_minutes) put({ break_minutes: n }); }} />
          </label>
        </div>
        {([['알림음', 'sound_enabled'], ['브라우저 알림', 'notify_enabled']] as const).map(([label, key]) => (
          <div key={key} className="row between">
            <span>{label}</span>
            <button
              type="button" role="switch" aria-checked={settings[key]} aria-label={label} className={settings[key] ? 'switch on' : 'switch'}
              onClick={() => {
                const on = !settings[key];
                if (key === 'notify_enabled' && on) void askNotification().then((p) => p !== 'granted' && toast('브라우저에서 알림이 막혀 있어요. 사이트 설정에서 허용해 주세요.', true));
                put({ [key]: on });
              }}
            >
              {settings[key] ? '켜짐' : '꺼짐'}
            </button>
          </div>
        ))}
        <label className="row between">시간대
          <select value={settings.timezone} onChange={(e) => put({ timezone: e.target.value })}>
            {zones.map(([z, name]) => <option key={z} value={z}>{name}</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}

function Types() {
  const save = useSave();
  const { data: subjects = [] } = useSubjects();
  const [editing, setEditing] = useState<Subject | 'new' | null>(null);
  return (
    <section className="box sky">
      <h2>카드 유형</h2>
      <div>
        {subjects.filter((s) => !s.archived_at).map((s) => (
          <div key={s.id} className="row">
            <span className="dot" style={{ background: s.color }} />
            <b className="grow">{s.name}</b>
            <button type="button" className="btn small" aria-label={`${s.name} 수정·삭제`} onClick={() => setEditing(s)}>수정·삭제</button>
          </div>
        ))}
        <button type="button" className="add" onClick={() => setEditing('new')}>유형 추가</button>
        {subjects.filter((s) => s.archived_at).map((s) => (
          <div key={s.id} className="row">
            <span className="grow">{s.name} (보관됨)</span>
            <button type="button" className="btn small" aria-label={`${s.name} 다시 사용`} onClick={() => void save((api) => api.updateSubject(s.id, { archived_at: null }))}>다시 사용</button>
          </div>
        ))}
      </div>
      {editing && <TypeEditor type={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function Import({ settings }: { settings: SettingsRow }) {
  const save = useSave();
  const [h, setH] = useState(String(Math.floor(settings.legacy_focus_seconds / 3600)));
  const [m, setM] = useState(String(Math.floor((settings.legacy_focus_seconds % 3600) / 60)));
  const [n, setN] = useState(String(settings.legacy_session_count));
  return (
    <section className="box pink">
      <h2>이전 기록 가져오기</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const legacy_focus_seconds = clampInt(h, 0, 100_000) * 3600 + clampInt(m, 0, 59) * 60;
          void save((api) => api.updateSettings({ legacy_focus_seconds, legacy_session_count: clampInt(n, 0, 1_000_000) }), '전체 누적에 반영했어요.');
        }}
      >
        <p>이전 버전 화면에 보이는 숫자를 입력하세요. 1교시는 카드 1장으로 세고, 전체 누적에만 더해져요. 다시 입력하면 바뀌어요.</p>
        <div className="three">
          <label>시간<input type="number" min={0} value={h} onChange={(e) => setH(e.target.value)} /></label>
          <label>분<input type="number" min={0} max={59} value={m} onChange={(e) => setM(e.target.value)} /></label>
          <label>교시<input type="number" min={0} value={n} onChange={(e) => setN(e.target.value)} /></label>
        </div>
        <button type="submit" className="btn primary">누적에 반영</button>
      </form>
    </section>
  );
}

function Account() {
  const { user, signOut } = useAuth();
  const engine = useEngine();
  const api = useApi();
  const [leaving, setLeaving] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');

  const logout = async () => {
    await engine.send();
    const left = engine.getPending().length;
    if (left) setLeaving(left);
    else await signOut();
  };
  const remove = async () => {
    try {
      await api.deleteAccount();
      await signOut({ wipe: true });
    } catch (e) {
      toast(errorMessage(e), true);
      setDeleting(false);
    }
  };
  return (
    <section className="box black">
      <h2>계정</h2>
      <div>
        <p><span>{isDemo ? '체험 모드' : 'Google 계정으로 로그인됨'}</span><br /><b>{user?.email || user?.name}</b></p>
        <button type="button" className="btn" onClick={() => void logout()}>로그아웃</button>
        <button type="button" className="btn danger" onClick={() => setDeleting(true)}>{isDemo ? '모든 기록 삭제' : '계정과 모든 기록 삭제'}</button>
      </div>
      {leaving > 0 && (
        <Confirm
          title="저장하지 못한 기록이 있어요"
          text={`기록 ${leaving}건이 아직 저장되지 않았어요. 이 브라우저에 남겨 두고 다음에 로그인하면 저장할게요.`}
          action="로그아웃"
          onConfirm={() => void signOut()}
          onClose={() => setLeaving(0)}
        />
      )}
      {deleting && (
        <Dialog title="모두 삭제할까요?" onClose={() => { setDeleting(false); setTyped(''); }}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); if (typed.trim() === '삭제') void remove(); }}>
            <p className="lead">카드, 공부 기록, 설정이 모두 사라지고 되돌릴 수 없어요.</p>
            <label>계속하려면 ‘삭제’를 입력하세요<input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
            <button type="submit" className="btn danger-fill" disabled={typed.trim() !== '삭제'}>영구 삭제</button>
          </form>
        </Dialog>
      )}
    </section>
  );
}

export function Settings() {
  const { data: settings, error } = useSettings();
  return (
    <>
      <h1>설정</h1>
      {error && <p className="error">설정을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}
      <div className="boxes">
        {settings && <Defaults settings={settings} />}
        <Types />
        {settings && <Import settings={settings} />}
        <Account />
      </div>
    </>
  );
}
