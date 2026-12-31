import { fillOf } from '../lib/colors';
import { pattern } from '../lib/symbols';

export const Mark = ({ path, size = 22 }: { path: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
);

/** 카드 모서리의 시간과 문양 */
export function Corner({ minutes, symbol, bottom }: { minutes: number; symbol: string; bottom?: boolean }) {
  return (
    <span className={bottom ? 'corner bottom' : 'corner'} aria-hidden={bottom}>
      <b>{minutes}</b>
      <Mark path={symbol} />
    </span>
  );
}

/** 공부한 만큼 아래부터 차오르는 카드 바탕. 색 차이가 약해도 보이도록 높이에 검은 눈금을 둔다. */
export function Fill({ color, symbol, percent, notch }: { color: string; symbol: string | null; percent: number; notch?: boolean }) {
  const height = `${Math.min(100, Math.max(0, percent))}%`;
  return (
    <>
      <span className="fill" style={{ height, backgroundColor: fillOf(color), backgroundImage: symbol ? pattern(symbol) : undefined }} />
      {notch && percent > 0 && percent < 100 && <><i className="notch" style={{ bottom: height }} /><i className="notch right" style={{ bottom: height }} /></>}
    </>
  );
}

/** 목록에서 카드를 나타내는 작은 칸 */
export const Chip = ({ color, symbol, big }: { color: string; symbol: string; big?: boolean }) => (
  <span className={big ? 'chip big' : 'chip'} style={{ background: color }}><Mark path={symbol} size={big ? 15 : 13} /></span>
);
