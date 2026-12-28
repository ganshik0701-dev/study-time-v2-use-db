export interface Settings {
  timezone: string;
  focus_minutes: number;
  break_minutes: number;
  sound_enabled: boolean;
  notify_enabled: boolean;
  legacy_focus_seconds: number;
  legacy_session_count: number;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  archived_at: string | null;
}

export interface CardInput {
  name: string;
  subject_id: string | null;
  focus_minutes: number;
  break_minutes: number;
  color: string;
  sound_enabled: boolean;
  notify_enabled: boolean;
  note: string;
}

export interface Card extends CardInput {
  id: string;
  archived_at: string | null;
}

/** 오늘 놓은 카드 1장 */
export interface PlanItem {
  id: string;
  card_id: string;
  plan_date: string;
  position: number;
}

/**
 * 공부 1회의 기록.
 * completed: 계획 시간을 다 채움. stacked: 카드 1장으로 쌓임(다 채웠거나 새 카드로 덮음)
 */
export interface Session {
  id: string;
  subject_id: string | null;
  card_id: string | null;
  card_name: string | null;
  plan_item_id: string | null;
  started_at: string;
  ended_at: string;
  planned_seconds: number;
  focused_seconds: number;
  completed: boolean;
  stacked: boolean;
}

export interface Summary {
  today_seconds: number;
  today_completed: number;
  total_seconds: number;
  total_completed: number;
}

export interface DayStat {
  day: string;
  focus_seconds: number;
  completed_count: number;
}

export interface GroupStat {
  id: string | null;
  name: string | null;
  color: string | null;
  focus_seconds: number;
  completed_count: number;
}
