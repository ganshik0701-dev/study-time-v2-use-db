import { expect, test, type Page } from '@playwright/test';

const field = (root: Page | ReturnType<Page['getByRole']>, name: string) => root.getByRole('spinbutton', { name });
const more = async (page: Page, card: string, item: string) => {
  await page.getByRole('button', { name: `${card} 더보기` }).click();
  await page.getByRole('button', { name: `${card} ${item}`, exact: true }).click();
};

const start = async (page: Page) => {
  await page.clock.install({ time: new Date('2026-12-28T10:00:00+09:00') });
  await page.goto('/');
  await page.getByRole('button', { name: '체험 모드로 시작' }).click();
  await expect(page.getByRole('button', { name: /카드 놓기/ })).toBeVisible();
};
const place = async (page: Page, name: string, button = '카드 예약') => {
  await page.getByRole('button', { name: button }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};
const pile = (page: Page) => page.getByRole('region', { name: '오늘 쌓은 카드' });
const minutes = (page: Page, m: number) => page.clock.runFor(m * 60_000);

test('E-01 로그인하지 않으면 로그인 화면으로 간다', async ({ page }) => {
  await page.goto('/stats');
  await expect(page).toHaveURL(/\/login$/);
});

test('E-02 E-08 E-09 카드를 놓고 끝내면 쌓이고 다음 카드가 나온다', async ({ page }) => {
  await start(page);
  await place(page, '이동 중 복습');
  await place(page, '영어 단어');
  await place(page, '이동 중 복습');
  await expect(page.getByText('2장 · 40분')).toBeVisible();
  await page.getByRole('button', { name: '이동 중 복습 앞으로 옮기기' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '이동 중 복습' })).toBeVisible();

  await page.getByRole('button', { name: '시작', exact: true }).click();
  await expect(page.getByText('공부 중', { exact: true })).toBeVisible();
  await minutes(page, 5);
  await expect(page).toHaveTitle(/\[(10:00|09:5\d)\] 이동 중 복습/);
  await page.getByRole('button', { name: '일시정지' }).click();
  await minutes(page, 60);
  await expect(page.getByRole('timer')).toHaveText(/10:00|09:5\d/);
  await page.getByRole('button', { name: '이어서 하기' }).click();
  await minutes(page, 10.1);

  await expect(page.getByText('쉬는 시간')).toBeVisible();
  await expect(pile(page)).toContainText('1장');
  await expect(pile(page)).toContainText('15분');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await expect(page.getByRole('heading', { name: '이동 중 복습' })).toBeVisible();
  await page.getByRole('button', { name: '빼기', exact: true }).click();
  await expect(page.getByRole('heading', { name: '영어 단어' })).toBeVisible();

  await page.getByRole('link', { name: '통계' }).click();
  await expect(page.getByRole('heading', { name: '1장, 15분' })).toBeVisible();
  await page.getByRole('button', { name: /기록 삭제/ }).click();
  await page.getByRole('button', { name: '삭제하기' }).click();
  await expect(page.getByRole('heading', { name: '0장, 0분' })).toBeVisible();
});

test('E-14 중간에 그만둘 때 쌓을지 고른다', async ({ page }) => {
  await start(page);
  await place(page, '수학 문제풀이');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await page.clock.runFor(30_000);
  await page.getByRole('button', { name: '그만하기' }).click();
  await expect(page.getByText(/1분이 안 돼 기록되지 않고/)).toBeVisible();
  await expect(page.getByRole('button', { name: '쌓고 끝내기' })).toHaveCount(0);
  await page.getByRole('button', { name: '계속 공부하기' }).click();
  await minutes(page, 12);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '쌓지 않고 그만하기' }).click();
  await expect(pile(page)).toContainText('0장');
  await expect(pile(page)).toContainText('12분');
  await expect(page.getByRole('heading', { name: '수학 문제풀이' })).toBeVisible();

  // E-14 쌓고 끝내면 장수가 늘고 예약에서 빠진다.
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 5);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '쌓고 끝내기' }).click();
  await expect(pile(page)).toContainText('1장');
  await expect(pile(page)).toContainText('17분');
  await expect(page.getByRole('button', { name: /카드 놓기/ })).toBeVisible();
});

test('새로고침과 절전 뒤에도 이어지고, 두 탭이 함께 움직인다', async ({ page, context }) => {
  await start(page);
  await place(page, '영어 단어');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 5);
  await page.reload();
  await expect(page.getByRole('timer')).toHaveText(/20:00|19:5\d/);

  const other = await context.newPage();
  await other.clock.install({ time: new Date('2026-12-28T10:05:00+09:00') });
  await other.goto('/');
  await expect(other.getByText('공부 중', { exact: true })).toBeVisible();
  await other.getByRole('button', { name: '일시정지' }).click();
  await expect(page.getByText('일시정지', { exact: true }).first()).toBeVisible();
  await other.getByRole('button', { name: '이어서 하기' }).click();
  await other.close();

  await page.clock.fastForward('05:00:00');
  await expect(pile(page)).toContainText('1장');
  await expect(pile(page)).toContainText('25분');
  await expect(page.getByRole('button', { name: /카드 놓기/ })).toBeVisible();
});

test('E-05 E-07 E-11 카드마다 다르게 설정하고, 기본값은 새 카드에만 쓴다', async ({ page }) => {
  await start(page);
  await page.getByRole('link', { name: '카드' }).click();
  await page.getByRole('button', { name: '영어 단어 설정' }).click();
  const dialog = page.getByRole('dialog');
  await field(dialog, '공부 시간').fill('999');
  await field(dialog, '휴식 시간').fill('7');
  await dialog.getByRole('button', { name: '보라' }).click();
  await dialog.getByRole('checkbox', { name: '알림음' }).uncheck();
  await dialog.getByRole('button', { name: '이 카드에 저장' }).click();
  const english = page.getByRole('article').filter({ hasText: '영어 단어' });
  await expect(english).toContainText('180분');
  await expect(english).toContainText('알림음 끔');
  await expect(page.getByRole('article').filter({ hasText: '수학 문제풀이' })).toContainText('알림음 켬');

  await page.getByRole('link', { name: '설정' }).click();
  await field(page, '공부 시간').fill('50');
  await field(page, '공부 시간').blur();
  await page.getByRole('group', { name: '공부 시간' }).getByRole('button', { name: '5분 늘리기' }).click();
  await page.getByRole('switch', { name: '알림음' }).click();
  await expect(page.getByRole('switch', { name: '알림음' })).not.toBeChecked();
  await page.getByRole('switch', { name: '알림음' }).click();
  await page.getByRole('button', { name: '유형 추가' }).click();
  await dialog.getByLabel('유형 이름').fill('한국사');
  await dialog.getByRole('button', { name: '유형 추가' }).click();
  await expect(page.getByRole('button', { name: '한국사 수정·삭제' })).toBeVisible();
  await page.reload();
  await expect(field(page, '공부 시간')).toHaveValue('55');

  await page.getByRole('link', { name: '카드' }).click();
  await page.getByRole('button', { name: '새 카드', exact: true }).click();
  await expect(field(dialog, '공부 시간')).toHaveValue('55');
  await dialog.getByLabel('카드 이름').fill('연표 외우기');
  await dialog.getByLabel('유형').selectOption({ label: '한국사' });
  await dialog.getByRole('button', { name: '카드 만들기' }).click();
  const history = page.getByRole('article').filter({ hasText: '연표 외우기' });
  await expect(history).toContainText('한국사');
  await expect(english).toContainText('180분');

  await more(page, '연표 외우기', '복제');
  await expect(page.getByRole('article').filter({ hasText: '연표 외우기 사본' })).toBeVisible();
  await page.getByRole('button', { name: '연표 외우기 사본 설정' }).click();
  await dialog.getByRole('button', { name: '보관하기' }).click();
  await expect(page.getByRole('article').filter({ hasText: '사본' })).toHaveCount(0);
  await more(page, '연표 외우기', '삭제');
  await dialog.getByRole('button', { name: '삭제하기' }).click();
  await expect(history).toHaveCount(0);
});

test('E-10 빠른 시작과 이어할 내용', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: /카드 놓기/ }).click();
  await page.getByRole('button', { name: /빠른 시작/ }).click();
  await minutes(page, 30.1);
  await expect(pile(page)).toContainText('빠른 시작');
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await place(page, '이동 중 복습');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 15.1);
  await page.getByLabel('다음에 이어할 내용').fill('38번부터');
  await page.getByRole('button', { name: '적어 두기' }).click();
  await page.getByRole('button', { name: '건너뛰기' }).click();
  await place(page, '이동 중 복습');
  await expect(page.getByText('이어서: 38번부터')).toBeVisible();
});

test('이전 기록을 가져오고 모든 기록을 삭제한다', async ({ page }) => {
  await start(page);
  await page.getByRole('link', { name: '설정' }).click();
  await page.getByLabel('시간', { exact: true }).fill('36');
  await page.getByLabel('교시').fill('70');
  await page.getByRole('button', { name: '누적에 반영' }).click();
  await page.getByRole('link', { name: '통계' }).click();
  await expect(page.getByText('전체 70장 · 36시간')).toBeVisible();
  await page.getByRole('link', { name: '설정' }).click();
  await page.getByRole('button', { name: '모든 기록 삭제' }).click();
  await expect(page.getByRole('button', { name: '영구 삭제' })).toBeDisabled();
  await page.getByLabel(/계속하려면/).fill('삭제');
  await page.getByRole('button', { name: '영구 삭제' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test('좁은 화면에서 가로로 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page);
  await place(page, '수학 문제풀이');
  for (const path of ['오늘', '카드', '통계', '설정']) {
    await page.getByRole('link', { name: path }).click();
    await expect(page.getByRole('main')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});

test('E-12 바로 추가한 카드가 지금 카드를 덮고, 예약한 카드는 그다음에 나온다', async ({ page }) => {
  await start(page);
  await place(page, '수학 문제풀이');
  await place(page, '영어 단어');
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 12);

  await page.getByRole('button', { name: '다른 카드로 바꾸기' }).click();
  await expect(page.getByText(/12분 공부한 카드로 쌓이고/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /이동 중 복습/ }).click();
  await expect(page.getByRole('heading', { name: '이동 중 복습' })).toBeVisible();
  await expect(page.getByText('공부 중', { exact: true })).toBeVisible();
  await expect(pile(page)).toContainText('1장');
  await expect(pile(page)).toContainText('12분');
  await expect(page.getByText('1장 · 25분')).toBeVisible();

  await minutes(page, 15.1);
  await expect(pile(page)).toContainText('2장');
  await expect(pile(page)).toContainText('27분');
  await minutes(page, 5.1);
  await expect(page.getByRole('heading', { name: '영어 단어' })).toBeVisible();
  await expect(page.getByText('예약한 카드', { exact: true }).first()).toBeVisible();

  await page.getByRole('link', { name: '통계' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '수학 문제풀이' })).toContainText('일찍 끝냄');
});

test('공부 중에 새 카드를 만들어 바로 시작한다', async ({ page }) => {
  await start(page);
  await place(page, '영어 단어', '카드 놓기');
  await expect(page.getByText('공부 중', { exact: true })).toBeVisible();
  await minutes(page, 3);
  await page.getByRole('button', { name: '다른 카드로 바꾸기' }).click();
  await page.getByRole('button', { name: '새 카드 만들기' }).click();
  await page.getByRole('dialog').getByLabel('카드 이름').fill('갑자기 생긴 과제');
  await page.getByRole('dialog').getByRole('button', { name: '카드 만들기' }).click();
  await expect(page.getByRole('heading', { name: '갑자기 생긴 과제' })).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/30:00|29:5\d/);
  await expect(pile(page)).toContainText('3분');
});

test('E-13 카드 화면에서 유형을 추가, 수정, 삭제한다', async ({ page }) => {
  await start(page);
  await page.getByRole('link', { name: '카드' }).click();
  const dialog = page.getByRole('dialog');
  const types = page.getByRole('group', { name: '유형' });
  await page.getByRole('button', { name: '유형 추가' }).click();
  await dialog.getByLabel('유형 이름').fill('영어');
  await dialog.getByRole('button', { name: '유형 추가' }).click();
  await expect(page.getByText('이미 있는 유형이에요.')).toBeVisible();
  await dialog.getByLabel('유형 이름').fill('주말');
  await dialog.getByRole('button', { name: '플라스크' }).click();
  await dialog.getByRole('button', { name: '민트' }).click();
  await dialog.getByRole('button', { name: '유형 추가' }).click();
  await types.getByRole('button', { name: '주말' }).click();
  await page.getByRole('button', { name: '‘주말’ 수정·삭제' }).click();
  await expect(dialog.getByRole('button', { name: '플라스크' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: '민트' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByLabel('유형 이름').fill('주말 공부');
  await dialog.getByRole('button', { name: '저장' }).click();
  await expect(types.getByRole('button', { name: '주말 공부' })).toBeVisible();

  await types.getByRole('button', { name: '수학' }).click();
  await page.getByRole('button', { name: '‘수학’ 수정·삭제' }).click();
  await dialog.getByRole('button', { name: '삭제', exact: true }).click();
  await dialog.getByRole('button', { name: '삭제하기' }).click();
  await expect(types.getByRole('button', { name: '수학' })).toHaveCount(0);
  await expect(page.getByRole('article').filter({ hasText: '수학 문제풀이' })).toContainText('미분류');
  await expect(types.getByRole('button', { name: '미분류' })).toBeVisible();
});

test('E-15 카드가 공부한 만큼 차오르고, 쌓은 카드는 같은 것끼리 묶인다', async ({ page }) => {
  await start(page);
  for (const name of ['이동 중 복습', '이동 중 복습', '영어 단어']) await place(page, name);
  const front = page.locator('.front');
  const fill = async () => {
    const [part, card] = [await front.locator('.fill').boundingBox(), await front.boundingBox()];
    return part!.height / card!.height;
  };
  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 5);
  await expect(front).toContainText('5분 지남 · 10:15 끝');
  const early = await fill();
  await minutes(page, 5);
  await expect.poll(fill).toBeGreaterThan(early);
  await page.getByRole('button', { name: '일시정지' }).click();
  await expect(front).toContainText('10분 지남');
  await expect(front).not.toContainText('끝');
  await page.getByRole('button', { name: '이어서 하기' }).click();
  await page.getByRole('button', { name: '그만하기' }).click();
  await expect(page.getByRole('dialog')).toContainText('오늘 0장 → 1장');
  await page.getByRole('button', { name: '쌓고 끝내기' }).click();

  await page.getByRole('button', { name: '시작', exact: true }).click();
  await minutes(page, 15.1);
  const row = pile(page).getByRole('listitem').filter({ hasText: '이동 중 복습' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('2장');
  await expect(row).toContainText('25분');
});

test('좁은 화면의 기록과 시간 입력이 상자 안에 들어간다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await start(page);
  await place(page, '수학 문제풀이', '카드 놓기');
  await minutes(page, 5);
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '쌓고 끝내기' }).click();
  const inside = (outer: string, inner: string) => page.evaluate(([o, i]) => {
    const box = document.querySelector(o!)!.getBoundingClientRect();
    return [...document.querySelectorAll(`${o} ${i}`)].every((e) => e.getBoundingClientRect().right <= box.right);
  }, [outer, inner]);
  await page.getByRole('link', { name: '통계' }).click();
  await expect(page.getByText('일찍 끝냄')).toBeVisible();
  expect(await inside('.log', 'li, h3, button')).toBe(true);
  await page.getByRole('link', { name: '설정' }).click();
  await expect(field(page, '공부 시간')).toBeVisible();
  expect(await inside('.stepper', 'input')).toBe(true);
  expect((await field(page, '공부 시간').boundingBox())!.width).toBeGreaterThan(30);
});
