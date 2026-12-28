import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  color?: string;
  wide?: boolean;
  onClose(): void;
  children: ReactNode;
}

export function Dialog({ title, color = '#FFD93B', wide, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} className={wide ? 'dialog wide' : 'dialog'} aria-labelledby={id} onClose={onClose}>
      <div className="dialog-head" style={{ background: color }}>
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
          <Cross />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

export const Cross = () => (
  <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path d="M3 3l12 12M15 3L3 15" />
  </svg>
);

interface ConfirmProps {
  title: string;
  text: string;
  action: string;
  onConfirm(): void;
  onClose(): void;
}

export function Confirm({ title, text, action, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="lead">{text}</p>
      <div className="row">
        <button type="button" className="btn primary grow" onClick={() => { onConfirm(); onClose(); }}>{action}</button>
        <button type="button" className="btn" onClick={onClose}>취소</button>
      </div>
    </Dialog>
  );
}
