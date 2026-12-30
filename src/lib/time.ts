/** 시간대 기준 날짜(YYYY-MM-DD) */
export function zonedDate(at: number | string, timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(at));
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 월요일에 시작하는 주의 첫날 */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

export function monthRange(date: string): [string, string] {
  const [y = 0, m = 1] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ym = date.slice(0, 7);
  return [`${ym}-01`, `${ym}-${String(last).padStart(2, '0')}`];
}

export function formatDuration(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function clampInt(value: string | number, min: number, max: number): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

/** 시계 시각. 예: 3:40 */
export function formatTime(at: number, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(at);
  const of = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${of('hour')}:${of('minute')}`;
}

const STEPS = [15, 30, 60, 120, 180, 240, 360].map((m) => m * 60);

/** 그래프의 눈금(초). 많아도 4칸이 되도록 간격을 고른다. */
export function chartTicks(max: number): number[] {
  const step = max <= 0 ? 3600 : STEPS.find((s) => max / s <= 4) ?? STEPS.at(-1)!;
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) }, (_, i) => step * (i + 1));
}
