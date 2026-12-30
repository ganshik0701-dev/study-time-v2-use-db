import { COLORS } from '../lib/colors';
import { SYMBOLS } from '../lib/symbols';
import { Mark } from './CardArt';
import { CheckIcon } from './Icons';

export function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange(color: string): void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {COLORS.map(([name, color]) => (
          <button key={color} type="button" className="swatch" style={{ background: color }} aria-label={name} aria-pressed={value === color} onClick={() => onChange(color)}>
            {value === color && <CheckIcon />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SymbolPicker({ value, onChange }: { value: string; onChange(symbol: string): void }) {
  return (
    <fieldset>
      <legend>문양</legend>
      <div className="swatches symbols">
        {SYMBOLS.map(([id, name, path]) => (
          <button key={id} type="button" className="swatch" aria-label={name} title={name} aria-pressed={value === id} onClick={() => onChange(id)}><Mark path={path} /></button>
        ))}
      </div>
    </fieldset>
  );
}
