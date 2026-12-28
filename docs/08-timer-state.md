# 08. 타이머 상태 설계

## 1. v1에서 고칠 점

| v1의 문제 | 원인 | v2의 해결 |
|---|---|---|
| 절전 후 공부 시간이 부풀려짐 | 흐른 시간을 남은 시간과 비교하지 않고 더함 | 공부 시간은 계획 시간을 넘지 않음 |
| 새로고침하면 진행 상황이 사라짐 | 남은 시간을 저장하지 않음 | 시작 시각을 저장하고 다시 계산 |
| 날짜별 기록이 없음 | 합계만 저장 | 세션이 끝날 때마다 1건 기록 |

**핵심 규칙:** 남은 시간을 1초씩 빼지 않습니다. 시작 시각을 저장해 두고 `현재 시각 - 시작 시각`으로 매번 계산합니다. 화면 갱신이 늦어져도 시간은 틀어지지 않습니다.

## 2. 상태 전이

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> FocusRunning: 시작
    FocusRunning --> FocusPaused: 일시정지
    FocusPaused --> FocusRunning: 재개
    FocusRunning --> BreakRunning: 시간 종료 / 완료 세션 저장
    FocusRunning --> Idle: 그만하기 / 60초 이상이면 저장
    FocusPaused --> Idle: 그만하기 / 60초 이상이면 저장
    FocusRunning --> FocusRunning: 카드 바로 추가 / 덮인 카드 저장
    FocusPaused --> FocusRunning: 카드 바로 추가 / 덮인 카드 저장
    BreakRunning --> FocusRunning: 카드 바로 추가
    BreakRunning --> BreakPaused: 일시정지
    BreakPaused --> BreakRunning: 재개
    BreakRunning --> Idle: 시간 종료 또는 건너뛰기
    BreakPaused --> Idle: 건너뛰기
```

공부 시간이 끝난 카드는 그 순간 쌓입니다. 휴식이 끝나면 예약한 카드를 맨 앞에 올리고, 없으면 "카드 놓기" 자리를 보여줍니다. 다음 공부는 자동으로 시작하지 않습니다. 자리를 비운 시간이 기록되는 것을 막기 위해서이며 v1과 같습니다.

## 3. 상태 데이터

| 필드 | 의미 |
|---|---|
| `phase` | `idle`, `focus`, `break` |
| `running` | 진행 중이면 `true`, 일시정지면 `false` |
| `sessionId` | 공부를 시작할 때 만든 UUID. DB의 세션 ID가 됨 |
| `startedAt` | 공부를 시작한 시각(ms) |
| `plannedMs` | 현재 단계의 계획 시간 |
| `breakMs` | 이어질 휴식 시간 |
| `elapsedMs` | 마지막 재개 전까지 쌓인 시간 |
| `resumedAt` | 마지막으로 시작하거나 재개한 시각(ms) |
| `subjectId` | 카드의 유형 |
| `cardId`, `cardName` | 시작한 카드와 그때의 이름. 빠른 시작이면 비어 있음 |
| `planItemId` | 오늘 놓은 카드 중 시작한 것 |
| `sound`, `notify` | 시작한 카드의 알림음, 알림 설정. 빠른 시작이면 기본값 |

## 4. 계산 로직

화면이나 저장소와 분리한 순수 함수로 만듭니다. `now`를 인자로 받으므로 실제로 기다리지 않고 테스트할 수 있습니다.

```js
const IDLE = { phase: 'idle', running: false };

const elapsed = (s, now) =>
  Math.min(s.plannedMs, s.elapsedMs + (s.running ? Math.max(0, now - s.resumedAt) : 0));

const start = (o, now) => ({
  phase: 'focus', running: true, sessionId: o.sessionId, startedAt: now,
  plannedMs: o.focusMs, breakMs: o.breakMs, elapsedMs: 0, resumedAt: now,
  subjectId: o.subjectId ?? null, cardId: o.cardId ?? null,
  cardName: o.cardName ?? null, planItemId: o.planItemId ?? null,
  sound: o.sound ?? true, notify: o.notify ?? false,
});

const pause = (s, now) => ({ ...s, running: false, elapsedMs: elapsed(s, now) });
const resume = (s, now) => ({ ...s, running: true, resumedAt: now });

const toSession = (s, focusedMs, endedAt) => ({
  id: s.sessionId, subject_id: s.subjectId,
  card_id: s.cardId, card_name: s.cardName, plan_item_id: s.planItemId,
  started_at: new Date(s.startedAt).toISOString(),
  ended_at: new Date(endedAt).toISOString(),
  planned_seconds: s.plannedMs / 1000,
  focused_seconds: Math.floor(focusedMs / 1000),
  completed: focusedMs >= s.plannedMs,
  stacked: focusedMs >= s.plannedMs,
});

// 화면 갱신, 새로고침, 절전 해제 때 호출. 밀린 단계를 한 번에 처리한다.
function advance(s, now) {
  let session = null;
  if (s.phase === 'focus' && s.running && elapsed(s, now) >= s.plannedMs) {
    const endedAt = s.resumedAt + (s.plannedMs - s.elapsedMs); // 실제 종료 시각
    session = toSession(s, s.plannedMs, endedAt);
    s = { ...s, phase: 'break', plannedMs: s.breakMs, elapsedMs: 0, resumedAt: endedAt };
  }
  if (s.phase === 'break' && s.running && elapsed(s, now) >= s.plannedMs) s = IDLE;
  return { state: s, session };
}

// 그만하기, 휴식 건너뛰기
function stop(s, now, stack = false) {
  const done = advance(s, now);
  if (done.session || done.state.phase !== 'focus') return { state: IDLE, session: done.session };
  const ms = elapsed(s, now);
  const endedAt = Math.max(now, s.startedAt + ms); // PC 시계가 뒤로 바뀐 경우 대비
  return { state: IDLE, session: ms >= 60000
    ? { ...toSession(s, ms, endedAt), stacked: stack || ms >= s.plannedMs } : null };
}
```

### 카드 바로 추가와 예약

```js
// 지금 카드를 덮고 새 카드를 시작한다. 덮인 카드는 사용한 시간만큼 쌓인다.
function cover(s, next, now) {
  return { state: next, session: stop(s, now, true).session };
}
```

우선순위는 **바로 추가한 카드 → 예약한 카드 순서**입니다. 바로 추가해도 예약은 그대로 남고, 바로 추가한 카드와 그 휴식이 끝나면 첫 번째 예약 카드가 앞으로 나옵니다. 덮인 카드가 예약했던 카드라면 이미 쌓였으므로 다시 나오지 않습니다. 덮인 카드의 휴식은 건너뜁니다.

### 쌓은 카드와 공부 시간

| 상황 | 쌓은 카드 | 오늘 공부 시간 |
|---|---|---|
| 공부 시간을 다 채움 | +1장 | + 카드의 공부 시간 |
| 60초 이상 하고 새 카드로 덮음 | +1장 | + 실제 공부한 시간 |
| 60초 미만에 새 카드로 덮음 | 그대로 | 그대로 |
| 60초 이상 하고 "쌓고 끝내기" | +1장 | + 실제 공부한 시간 |
| 60초 이상 하고 "쌓지 않고 그만하기" | 그대로 | + 실제 공부한 시간 |
| 60초 미만에 그만둠 | 그대로 | 그대로 |
| 휴식을 건너뜀 | 그대로 | 그대로 |

예약했던 카드를 쌓지 않고 그만두면 처음 시간으로 되돌려 맨 앞에 남깁니다. 다시 시작하거나 뺄 수 있습니다. 진행 중인 카드의 시간은 끝나거나 그만둘 때 더합니다.

카드의 시간을 바꾸거나 카드를 삭제해도 **진행 중인 타이머는 시작할 때의 값으로 계속됩니다.**

## 5. 브라우저 저장소

| 키 | 내용 |
|---|---|
| `st2.timer.<userId>` | 현재 타이머 상태 |
| `st2.outbox.<userId>` | 아직 서버에 저장하지 못한 세션 목록 |

키에 사용자 ID를 넣어, 한 PC에서 여러 계정을 써도 기록이 섞이지 않게 합니다. 상태가 **바뀔 때만** 저장하고 매초 저장하지 않습니다.

## 6. 세션 저장 흐름

```mermaid
sequenceDiagram
    participant T as 타이머
    participant O as 미전송 목록(localStorage)
    participant D as Supabase
    T->>O: 세션 추가
    O->>D: 저장 요청(세션 ID 포함)
    alt 성공 또는 이미 저장됨
        D-->>O: 201 또는 200
        O->>O: 목록에서 제거
    else 오프라인, 5xx, 429
        O->>O: 유지하고 나중에 재시도
    else 연결한 카드가 삭제됨(23503)
        O->>D: 연결을 비우고 카드 이름은 유지해 재시도
    end
```

- **재시도 시점:** 앱 시작, 로그인, 온라인 복귀, 새 세션 추가, 60초마다(목록이 비어 있지 않을 때).
- **401:** 토큰 갱신 후 재시도하고, 실패하면 목록을 유지한 채 다시 로그인하도록 안내합니다.
- **그 밖의 4xx:** 반복해도 실패하므로 재시도를 멈추고 "저장하지 못한 기록 1건"을 표시합니다. 자동으로 지우지 않습니다.
- **로그아웃:** 먼저 전송을 시도하고, 남은 기록이 있으면 알린 뒤 로그아웃합니다. 기록은 다음 로그인 때 전송합니다.

## 7. 예외 상황

| 상황 | 동작 |
|---|---|
| 새로고침, 브라우저 종료 후 재실행 | 저장된 상태에 `advance`를 적용해 이어감 |
| 공부 중 절전 | 계획 시간까지만 기록. 깨어나면 휴식 또는 대기 상태 |
| 일시정지 중 종료 | 일시정지 상태로 복원 |
| 여러 탭 | `storage` 이벤트로 같은 상태를 표시. 조작 전에 최신 상태를 다시 읽음 |
| 두 탭이 동시에 종료 처리 | 세션 ID가 같아 DB에는 1건만 저장 |
| 여러 탭의 알림음 중복 | Web Locks로 한 탭에서만 재생 |
| 서로 다른 기기에서 동시 실행 | 1차에서는 동기화하지 않음. 각각 별도 세션으로 저장 |
| 진행 중 카드 수정, 삭제 | 현재 세션은 그대로 진행. 다음 세션부터 적용 |
| 카드 진행 중 자정이 지남 | 시작한 날에 쌓임. 이후에는 새 날짜의 빈 화면 표시 |

절전 중에는 자리를 비웠는지 알 수 없으므로, 남은 공부 시간은 채운 것으로 봅니다. 잘못된 기록은 기록 화면에서 삭제할 수 있습니다.

## 8. 알림의 한계

- 알림음과 알림은 카드마다 켜고 끄지만, **브라우저의 알림 권한은 앱 전체에 하나**입니다. 권한이 없으면 카드에서 켜도 표시되지 않으므로 카드 설정에 안내를 보여줍니다.
- 소리는 브라우저 정책상 사용자가 한 번 클릭한 뒤에만 재생됩니다. **시작 버튼을 누를 때** 오디오를 준비합니다.
- 숨겨진 탭에서는 브라우저가 타이머를 늦출 수 있습니다. Web Worker에서 시간을 확인해 지연을 줄입니다.
- 앱을 완전히 닫거나 PC가 절전이면 제시간에 알릴 수 없습니다. 기록은 정확하게 남습니다. 닫힌 상태의 알림에는 푸시 서버가 필요하므로 1차 범위에서 제외합니다.
