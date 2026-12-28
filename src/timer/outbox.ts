import { ApiError, type Api } from '../lib/api';
import type { Session } from '../lib/types';

/** 아직 서버에 저장하지 못한 기록. failed면 다시 보내도 실패하므로 자동 재시도하지 않는다. */
export interface Pending {
  session: Session;
  failed?: boolean;
}

const key = (userId: string) => `st2.outbox.${userId}`;

export function readOutbox(storage: Storage, userId: string): Pending[] {
  try {
    const list: unknown = JSON.parse(storage.getItem(key(userId)) ?? '[]');
    if (!Array.isArray(list)) return [];
    // stacked가 생기기 전에 보관한 기록도 읽는다.
    return (list as Pending[]).map((p) => ({
      ...p,
      session: { ...p.session, stacked: p.session.stacked ?? p.session.completed },
    }));
  } catch {
    return [];
  }
}

function writeOutbox(storage: Storage, userId: string, list: Pending[]) {
  if (list.length) storage.setItem(key(userId), JSON.stringify(list));
  else storage.removeItem(key(userId));
}

export function enqueue(storage: Storage, userId: string, session: Session) {
  const list = readOutbox(storage, userId);
  if (!list.some((p) => p.session.id === session.id)) writeOutbox(storage, userId, [...list, { session }]);
}

export function discard(storage: Storage, userId: string, id: string) {
  writeOutbox(storage, userId, readOutbox(storage, userId).filter((p) => p.session.id !== id));
}

const unlink = (s: Session): Session => ({ ...s, subject_id: null, card_id: null, plan_item_id: null });

async function send(api: Api, session: Session) {
  try {
    await api.saveSession(session);
  } catch (e) {
    // 다른 기기에서 카드를 지웠다면 연결만 비우고 저장한다. 카드 이름은 남는다.
    if (e instanceof ApiError && e.code === '23503') await api.saveSession(unlink(session));
    else throw e;
  }
}

const isPermanent = (e: unknown) =>
  e instanceof ApiError && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status);

/** 보관한 기록을 보낸다. 저장한 건수를 돌려준다. */
export async function flush(storage: Storage, userId: string, api: Api): Promise<number> {
  let saved = 0;
  for (const { session, failed } of readOutbox(storage, userId)) {
    if (failed) continue;
    try {
      await send(api, session);
      discard(storage, userId, session.id);
      saved += 1;
    } catch (e) {
      if (!isPermanent(e)) break; // 연결 문제라면 나머지도 다음에 보낸다.
      writeOutbox(
        storage,
        userId,
        readOutbox(storage, userId).map((p) => (p.session.id === session.id ? { ...p, failed: true } : p)),
      );
    }
  }
  return saved;
}
