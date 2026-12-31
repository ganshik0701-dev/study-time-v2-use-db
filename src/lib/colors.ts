export const COLORS = [
  ['하늘', '#8FD3FF'], ['분홍', '#FFB8D2'], ['노랑', '#FFD93B'], ['초록', '#9BE3B4'], ['보라', '#CDB9FF'], ['주황', '#FFB672'],
  ['산호', '#FF978C'], ['라임', '#CDE85A'], ['민트', '#6FDCD0'], ['파랑', '#8EABFF'], ['자주', '#EC9BEA'], ['모래', '#DDC7A0'],
] as const;

/** 빠른 시작과 삭제한 카드의 색 */
export const WHITE = '#FFFFFF';

/** 카드가 채워진 부분의 색. 흰 카드는 채운 만큼이 보이도록 회색으로 칠한다. */
export const fillOf = (color: string) => (color.toUpperCase() === WHITE ? '#DFE4E9' : color);
/** 카드가 아직 비어 있는 부분의 색 */
export const tintOf = (color: string) => `color-mix(in srgb, ${color} 34%, #fff)`;
