import { useId } from 'react';
import { clampInt } from '../lib/time';

interface TimeProps {
  label: string;
  value: string;
  max: number;
  step: number;
  presets: readonly number[];
  onChange(value: string): void;
  /** 값이 정해졌을 때(버튼을 누르거나 입력을 마쳤을 때) */
  onCommit?(minutes: number): void;
}

/** 분 단위 시간. 직접 입력하거나, 조금 바꾸거나, 자주 쓰는 값을 고른다. */
export function TimeField({ label, value, max, step, presets, onChange, onCommit }: TimeProps) {
  const now = clampInt(value, 1, max);
  const set = (n: number) => {
    const next = clampInt(n, 1, max);
    onChange(String(next));
    onCommit?.(next);
  };
  return (
    <div className="time" role="group" aria-label={label}>
      <b aria-hidden="true">{label}</b>
      <div className="stepper">
        <button type="button" aria-label={`${step}분 줄이기`} disabled={now <= 1} onClick={() => set((Math.ceil(now / step) - 1) * step)}>−</button>
        <label>
          <input
            type="number" inputMode="numeric" aria-label={label} min={1} max={max} value={value}
            style={{ width: `${Math.max(2, value.length)}ch` }}
            onChange={(e) => onChange(e.target.value)} onBlur={() => set(now)}
          />분
        </label>
        <button type="button" aria-label={`${step}분 늘리기`} disabled={now >= max} onClick={() => set((Math.floor(now / step) + 1) * step)}>+</button>
      </div>
      <div className="presets">
        {presets.map((n) => <button key={n} type="button" aria-label={`${n}분`} aria-pressed={now === n} onClick={() => set(n)}>{n}</button>)}
      </div>
    </div>
  );
}

interface ToggleProps {
  label: string;
  hint: string;
  on: boolean;
  onChange(on: boolean): void;
}

/** 누르면 바로 적용되는 설정에만 쓴다. */
export function Switch({ label, hint, on, onChange }: ToggleProps) {
  const id = useId();
  return (
    <div className="row between">
      <span><b>{label}</b><small id={id} className="sub">{hint}</small></span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} aria-describedby={id} className={on ? 'switch on' : 'switch'} onClick={() => onChange(!on)}>
        <span aria-hidden="true">{on ? '켬' : '끔'}</span><i />
      </button>
    </div>
  );
}

/** 저장을 눌러야 적용되는 설정에 쓴다. */
export function Check({ label, hint, on, onChange }: ToggleProps) {
  const id = useId();
  return (
    <label className="check">
      <input type="checkbox" checked={on} aria-label={label} aria-describedby={id} onChange={(e) => onChange(e.target.checked)} />
      <span><b>{label}</b><small id={id} className="sub">{hint}</small></span>
    </label>
  );
}
