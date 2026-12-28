import { COLORS } from '../lib/colors';

export function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange(color: string): void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="row wrap-row">
        {COLORS.map(([name, color]) => (
          <button key={color} type="button" className="swatch" style={{ background: color }} aria-label={name} aria-pressed={value === color} onClick={() => onChange(color)}>
            {value === color && (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#111" strokeWidth="3.2" aria-hidden="true"><path d="M3.5 10.5l4.3 4.2L16.5 5.5" /></svg>
            )}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
