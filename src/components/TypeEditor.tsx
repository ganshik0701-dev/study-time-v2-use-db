import { useState } from 'react';
import { COLORS } from '../lib/colors';
import { useSave, useSubjects } from '../lib/session';
import { SYMBOLS, firstUnused } from '../lib/symbols';
import type { Subject } from '../lib/types';
import { ColorPicker, SymbolPicker } from './ColorPicker';
import { Confirm, Dialog } from './Dialog';

/** 유형 추가, 수정, 보관, 삭제 */
export function TypeEditor({ type, onClose }: { type: Subject | null; onClose(): void }) {
  const save = useSave();
  const { data: subjects = [] } = useSubjects();
  const [name, setName] = useState(type?.name ?? '');
  const [color, setColor] = useState<string>(type?.color ?? firstUnused(COLORS.map(([, c]) => c), subjects.map((s) => s.color)));
  const [symbol, setSymbol] = useState<string>(type?.symbol ?? firstUnused(SYMBOLS.map(([id]) => id), subjects.map((s) => s.symbol)));
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const submit = async () => {
    const value = name.trim();
    if (!value) return setError('유형 이름을 입력해 주세요.');
    const ok = type
      ? await save((api) => api.updateSubject(type.id, { name: value, color, symbol }), '유형을 수정했어요.')
      : await save((api) => api.addSubject({ name: value, color, symbol }), '유형을 추가했어요.');
    if (ok) onClose();
  };

  if (type && deleting) {
    return (
      <Confirm
        title="유형을 삭제할까요?"
        text={`카드와 공부 기록은 남지만, 지난 통계에서도 ‘${type.name}’ 대신 미분류로 보여요. 통계에 이름을 남기려면 삭제 대신 보관하세요.`}
        action="삭제하기"
        onConfirm={() => void save((api) => api.deleteSubject(type.id), '유형을 삭제했어요.')}
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog title={type ? '유형 수정' : '새 유형'} color={color} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label>유형 이름
          <input autoFocus value={name} maxLength={40} placeholder="예: 한국사, 주말" onChange={(e) => { setName(e.target.value); setError(''); }} />
        </label>
        <ColorPicker label="새 카드의 기본 색" value={color} onChange={setColor} />
        <SymbolPicker value={symbol} onChange={setSymbol} />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row wrap-row">
          <button type="submit" className="btn primary grow">{type ? '저장' : '유형 추가'}</button>
          {type && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => void save((api) => api.updateSubject(type.id, { archived_at: new Date().toISOString() }), '유형을 보관했어요. 설정에서 다시 꺼낼 수 있어요.').then((ok) => ok && onClose())}
              >
                보관
              </button>
              <button type="button" className="btn" onClick={() => setDeleting(true)}>삭제</button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}
