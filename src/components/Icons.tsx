import type { ReactNode } from 'react';

const line = (children: ReactNode, size = 18, width = 2.6) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const solid = (children: ReactNode, size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{children}</svg>
);

export const PauseIcon = ({ size = 20 }) => solid(<path d="M5 3h5v18H5zM14 3h5v18h-5z" />, size);
export const PlayIcon = () => solid(<path d="M5 2.5v19L21.5 12z" />, 20);
export const StopIcon = () => solid(<rect x="3" y="3" width="18" height="18" rx="3" />, 16);
export const DotsIcon = () => solid(<><circle cx="4.5" cy="12" r="2.4" /><circle cx="12" cy="12" r="2.4" /><circle cx="19.5" cy="12" r="2.4" /></>, 20);
export const PlusIcon = () => line(<path d="M12 4v16M4 12h16" />, 20, 3.4);
export const CrossIcon = () => line(<path d="M5 5l14 14M19 5L5 19" />, 18, 3.2);
export const UpIcon = () => line(<path d="M5 15l7-7 7 7" />, 18, 3);
export const CheckIcon = () => line(<path d="M4 12.5l5.5 5.5L20 6.5" />, 22, 3.6);
export const TrashIcon = () => line(<path d="M4 6.5h16M9 6V3.5h6V6M6 6.5l1 14.5h10l1-14.5M10 11v6M14 11v6" />, 19, 2.2);
export const SoundIcon = ({ on }: { on: boolean }) =>
  line(<><path d="M4 9v6h4l5 4V5L8 9z" />{on ? <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" /> : <path d="M17 9.5l5 5M22 9.5l-5 5" />}</>, 18, 2.2);
export const BellIcon = ({ on }: { on: boolean }) =>
  line(<><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21.5h4" />{!on && <path d="M3 3l18 18" />}</>, 18, 2.2);
export const CUP = 'M4 7h13v2h2a3.5 3.5 0 0 1 0 7h-2.5A6 6 0 0 1 11 20h-1a6 6 0 0 1-6-6zM17 11v3h2a1.5 1.5 0 0 0 0-3zM7 1.5h2v4H7zM12 1.5h2v4h-2z';

export const MenuIcon = ({ name }: { name: 'today' | 'cards' | 'stats' | 'settings' }) =>
  line({
    today: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></>,
    cards: <><rect x="4" y="6" width="11" height="15" rx="2" /><path d="M9 3h9a2 2 0 0 1 2 2v12" /></>,
    stats: <path d="M5 20v-7M12 20V5M19 20v-10" />,
    settings: <><path d="M4 7h9M18 7h2M4 17h3M12 17h8" /><circle cx="15.5" cy="7" r="2.4" /><circle cx="9.5" cy="17" r="2.4" /></>,
  }[name], 18, 2.4);
