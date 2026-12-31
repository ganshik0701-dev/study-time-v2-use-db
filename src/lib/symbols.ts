import type { Subject } from './types';

const circle = (x: number, y: number, r: number) => `M${x} ${y - r}a${r} ${r} 0 1 1-.01 0z`;

/** [저장하는 값, 이름, 24x24 도형]. 저장하는 값은 바꾸지 않는다. */
export const SYMBOLS = [
  ['diamond', '마름모', 'M12 1L23 12L12 23L1 12Z'],
  ['circle', '원', 'M12 1.5a10.5 10.5 0 1 0 .01 0z'],
  ['triangle', '세모', 'M12 2L23.5 22H0.5z'],
  ['square', '네모', 'M2 2h20v20H2z'],
  ['star', '별', 'M12 1l3.2 7.3 7.8.8-5.9 5.2 1.7 7.7L12 18l-6.8 4 1.7-7.7L1 9.1l7.8-.8z'],
  ['heart', '하트', 'M12 22C5 16.5 1 12.6 1 8a6 6 0 0 1 11-3.3A6 6 0 0 1 23 8c0 4.6-4 8.5-11 14z'],
  ['club', '클로버', `${circle(12, 6.4, 5.2)}${circle(6.4, 14, 5.2)}${circle(17.6, 14, 5.2)}M10.5 10h3l2.5 13h-8z`],
  ['spade', '스페이드', 'M12 1C17 6 22 9.5 22 14a5 5 0 0 1-8.6 3.5L15.5 23h-7l2.1-5.5A5 5 0 0 1 2 14C2 9.5 7 6 12 1z'],
  ['moon', '달', 'M21 15.5A10.7 10.7 0 1 1 9.5 1.5 9 9 0 0 0 21 15.5z'],
  ['bolt', '번개', 'M14.5 1L3 14h7.5L9 23 21 9.5h-7.5z'],
  ['drop', '물방울', 'M12 1c4.5 5.5 8 9.5 8 14a8 8 0 0 1-16 0C4 10.5 7.5 6.5 12 1z'],
  ['flower', '꽃', `${circle(12, 5.4, 4.4)}${circle(17.7, 8.7, 4.4)}${circle(17.7, 15.3, 4.4)}${circle(12, 18.6, 4.4)}${circle(6.3, 15.3, 4.4)}${circle(6.3, 8.7, 4.4)}`],
  ['hexagon', '육각형', 'M12 1l9.5 5.5v11L12 23l-9.5-5.5v-11z'],
  ['book', '책', 'M1 4c4-1.5 7.5-1 10 1v16c-2.5-2-6-2.5-10-1zM23 4c-4-1.5-7.5-1-10 1v16c2.5-2 6-2.5 10-1z'],
  ['pencil', '연필', 'M17 1.5l5.5 5.5-3 3L14 4.5zM12.5 6l5.5 5.5L7.5 22 1 23l1-6.5z'],
  ['flask', '플라스크', 'M8 1h8v3h-1.5v5L22 20a2 2 0 0 1-1.8 3H3.8A2 2 0 0 1 2 20L9.5 9V4H8z'],
  ['note', '음표', 'M9 3l13-2.5v16a4 4 0 1 1-3-3.9V7L12 8.3v10.7a4 4 0 1 1-3-3.9z'],
  ['talk', '말풍선', 'M3 2h18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H12l-6 5v-5H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z'],
  ['temple', '기둥', 'M12 1l11 6v2H1V7zM3 11h4v7H3zM10 11h4v7h-4zM17 11h4v7h-4zM1 20h22v3H1z'],
  ['code', '코드', 'M8 4l2.5 2.5L5 12l5.5 5.5L8 20 0 12zM16 4l8 8-8 8-2.5-2.5L19 12l-5.5-5.5z'],
  ['dumbbell', '아령', 'M0 9h3.5v6H0zM4 5h4.5v14H4zM8.5 10.3h7v3.4h-7zM15.5 5H20v14h-4.5zM20.5 9H24v6h-3.5z'],
] as const;

/** 유형이 없는 카드와 빠른 시작 */
export const NO_TYPE_SYMBOL = 'M12 1a11 11 0 1 0 .01 0zM12 6.5a5.5 5.5 0 1 1-.01 0z';

export const pathOf = (symbol: string | undefined): string => SYMBOLS.find(([id]) => id === symbol)?.[2] ?? NO_TYPE_SYMBOL;

/** 카드에 그릴 유형의 문양 */
export const symbolOf = (subjectId: string | null, subjects: Subject[]): string =>
  pathOf(subjects.find((s) => s.id === subjectId)?.symbol);

/** 카드 바탕에 까는 무늬 */
export function pattern(path: string, size = 52, opacity = 0.11): string {
  const scale = size / 80;
  const at = (n: number) => `translate(${size * n} ${size * n}) scale(${scale})`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><g fill='#111' fill-opacity='${opacity}'><path transform='${at(0.09)}' d='${path}'/><path transform='${at(0.59)}' d='${path}'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** 아직 쓰지 않은 첫 값. 모두 썼으면 처음부터 다시 돈다. */
export function firstUnused<T>(all: readonly T[], used: readonly unknown[]): T {
  return all.find((x) => !used.includes(x)) ?? all[used.length % all.length]!;
}
