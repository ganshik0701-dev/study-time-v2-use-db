import { expect, it } from 'vitest';
import { demoApi } from '../src/lib/demoApi';
import { SYMBOLS, firstUnused, pathOf, NO_TYPE_SYMBOL } from '../src/lib/symbols';
import { memoryStorage } from './helpers';

it('카드를 삭제해도 기록과 이름이 남고, 가져온 기록은 누적에만 더한다', async () => {
  const api = demoApi(memoryStorage(), 'Asia/Seoul');
  const [card] = await api.listCards();
  await api.addPlan(card!.id, '2026-12-27', 1);
  const base = {
    id: '1', subject_id: card!.subject_id, card_id: card!.id, card_name: card!.name, plan_item_id: null,
    started_at: '2026-12-27T14:50:00.000Z', ended_at: '2026-12-27T15:30:00.000Z',
    planned_seconds: 2400, focused_seconds: 2400, completed: true, stacked: true,
  };
  await api.saveSession(base);
  await api.saveSession(base);
  await api.deleteCard(card!.id);
  expect(await api.listPlan('2026-12-27')).toHaveLength(0);
  expect(await api.getByCard('2026-12-27', '2026-12-28')).toMatchObject([{ id: null, name: card!.name, focus_seconds: 2400 }]);
  expect((await api.getDaily('2026-12-26', '2026-12-28')).map((d) => d.focus_seconds)).toEqual([0, 2400, 0]);
  await api.updateSettings({ legacy_focus_seconds: 3600, legacy_session_count: 2 });
  expect(await api.getSummary()).toMatchObject({ total_seconds: 6000, total_completed: 3 });
  await expect(api.addSubject({ name: ' 수학 ', color: '#ffffff', symbol: 'heart' })).rejects.toMatchObject({ code: '23505' });
});

it('유형을 삭제해도 카드와 기록은 남는다', async () => {
  const api = demoApi(memoryStorage(), 'Asia/Seoul');
  const [math] = await api.listSubjects();
  const [card] = await api.listCards();
  await api.saveSession({
    id: '1', subject_id: math!.id, card_id: card!.id, card_name: card!.name, plan_item_id: null,
    started_at: '2026-12-27T01:00:00.000Z', ended_at: '2026-12-27T01:12:00.000Z',
    planned_seconds: 2400, focused_seconds: 720, completed: false, stacked: true,
  });
  expect(await api.getDailyBySubject('2026-12-26', '2026-12-27')).toEqual([{ day: '2026-12-27', subject_id: math!.id, focus_seconds: 720 }]);
  await api.deleteSubject(math!.id);
  expect(await api.getDailyBySubject('2026-12-26', '2026-12-27')).toEqual([{ day: '2026-12-27', subject_id: null, focus_seconds: 720 }]);
  expect((await api.listCards())[0]).toMatchObject({ id: card!.id, subject_id: null });
  expect(await api.getBySubject('2026-12-27', '2026-12-27')).toEqual([
    { id: null, name: null, color: null, focus_seconds: 720, completed_count: 1 },
  ]);
});

it('문양을 고를 수 없던 때의 유형은 그때 보이던 문양을 이어서 쓴다', async () => {
  const storage = memoryStorage();
  await demoApi(storage, 'Asia/Seoul').addSubject({ name: '과학', color: '#6FDCD0', symbol: 'flask' });
  const data = JSON.parse(storage.getItem('st2.demo')!);
  for (const s of data.subjects) delete s.symbol;
  storage.setItem('st2.demo', JSON.stringify(data));
  expect((await demoApi(storage, 'Asia/Seoul').listSubjects()).map((s) => s.symbol)).toEqual(['diamond', 'circle', 'triangle', 'square']);
});

it('새 유형에는 아직 쓰지 않은 문양을 고르고, 모르는 문양은 미분류로 그린다', () => {
  const ids = SYMBOLS.map(([id]) => id);
  expect(ids).toHaveLength(21);
  expect(new Set(ids).size).toBe(21);
  expect(ids.every((id) => /^[a-z]{1,20}$/.test(id))).toBe(true);
  expect(firstUnused(ids, ['diamond', 'triangle'])).toBe('circle');
  expect(firstUnused(['a', 'b'], ['a', 'b', 'a'])).toBe('b');
  expect(pathOf('없는 문양')).toBe(NO_TYPE_SYMBOL);
});
