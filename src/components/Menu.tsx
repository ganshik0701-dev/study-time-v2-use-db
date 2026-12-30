import { useId, useRef } from 'react';
import { DotsIcon } from './Icons';

/** 가끔 쓰는 기능을 모은 ⋯ 메뉴. popover라서 바깥을 누르거나 Esc를 누르면 닫힌다. */
export function Menu({ label, items }: { label: string; items: { label: string; name: string; onSelect(): void }[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        ref={button} type="button" className="icon-btn" aria-label={label} title={label} popoverTarget={id}
      ><DotsIcon /></button>
      <div
        ref={list} id={id} popover="auto" className="menu"
        onToggle={(e) => {
          if (e.newState !== 'open' || !button.current) return;
          const at = button.current.getBoundingClientRect();
          e.currentTarget.style.top = `${at.bottom + scrollY + 6}px`;
          e.currentTarget.style.left = `${Math.max(8, at.right + scrollX - e.currentTarget.offsetWidth)}px`;
        }}
      >
        {items.map((item) => (
          <button key={item.label} type="button" aria-label={item.name} onClick={() => { list.current?.hidePopover(); item.onSelect(); }}>{item.label}</button>
        ))}
      </div>
    </>
  );
}
