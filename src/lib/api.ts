import type { Card, CardInput, DayStat, DaySubjectStat, GroupStat, PlanItem, Session, Settings, Subject, SubjectInput, Summary } from './types';

/** 화면은 이 인터페이스만 사용한다. 구현: supabaseApi(운영), demoApi(체험 모드) */
export interface Api {
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<void>;

  listSubjects(): Promise<Subject[]>;
  addSubject(input: SubjectInput): Promise<void>;
  /** 카드와 지난 기록은 남고 유형만 비워진다. */
  deleteSubject(id: string): Promise<void>;
  updateSubject(id: string, patch: Partial<SubjectInput & Pick<Subject, 'archived_at'>>): Promise<void>;

  listCards(): Promise<Card[]>;
  addCard(input: CardInput): Promise<Card>;
  updateCard(id: string, patch: Partial<CardInput & { archived_at: string | null }>): Promise<void>;
  deleteCard(id: string): Promise<void>;

  listPlan(date: string): Promise<PlanItem[]>;
  addPlan(cardId: string, date: string, position: number): Promise<void>;
  movePlan(id: string, position: number): Promise<void>;
  removePlan(id: string): Promise<void>;

  /** 같은 id를 다시 보내도 한 번만 저장된다. */
  saveSession(session: Session): Promise<void>;
  /** 최신순 */
  listSessions(options: { since?: string; before?: string; limit: number }): Promise<Session[]>;
  deleteSession(id: string): Promise<void>;

  getSummary(): Promise<Summary>;
  getDaily(from: string, to: string): Promise<DayStat[]>;
  getDailyBySubject(from: string, to: string): Promise<DaySubjectStat[]>;
  getBySubject(from: string, to: string): Promise<GroupStat[]>;
  getByCard(from: string, to: string): Promise<GroupStat[]>;

  deleteAccount(): Promise<void>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP 상태. 0이면 연결 실패 */
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return '문제가 생겼어요. 다시 시도해 주세요.';
  if (error.code === '23505') return '이미 있는 유형이에요.';
  if (error.code === '23514' || error.code === '22P02') return '입력한 값을 확인해 주세요.';
  if (error.status === 401) return '로그인이 만료됐어요. 다시 로그인해 주세요.';
  if (error.status === 0) return '인터넷에 연결되지 않았어요. 연결되면 다시 시도해 주세요.';
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
}
