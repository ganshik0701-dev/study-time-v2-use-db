# 05. API 명세

별도 서버를 만들지 않고 Supabase가 제공하는 API를 사용합니다. 실제 코드에서는 `supabase-js`로 호출하며, 이 문서는 어떤 요청이 허용되는지 정한 계약입니다.

## 1. 공통

| 항목 | 값 |
|---|---|
| 주소 | `https://<project-ref>.supabase.co` |
| 헤더 | `apikey: <publishable key>`, `Authorization: Bearer <access token>` |
| 형식 | JSON. 시각은 UTC ISO 8601, 날짜는 `YYYY-MM-DD` |
| 권한 | 로그인한 사용자의 본인 데이터만 |

`user_id`는 요청에 넣지 않습니다. DB가 토큰을 보고 채웁니다.
추가나 수정 후 결과가 필요하면 `Prefer: return=representation` 헤더를 붙입니다(`supabase-js`의 `.select()`).

## 2. 한눈에 보기

| 기능 | 요청 | 요구사항 |
|---|---|---|
| 구글 로그인 | `auth.signInWithOAuth` | AUTH-01 |
| 로그아웃 | `auth.signOut` | AUTH-03 |
| 계정 삭제 | `POST /rest/v1/rpc/delete_my_account` | AUTH-04 |
| 설정 조회, 수정 | `GET`, `PATCH /rest/v1/user_settings` | SET-01, IMP-01 |
| 유형 | `GET`, `POST`, `PATCH`, `DELETE /rest/v1/subjects` | SUBJ-01 |
| 타이머 카드 | `GET`, `POST`, `PATCH`, `DELETE /rest/v1/timer_cards` | CARD-01, CARD-02, CARD-03, CARD-05 |
| 오늘의 카드 | `GET`, `POST`, `PATCH`, `DELETE /rest/v1/plan_items` | PLAN-01, PLAN-02, PLAN-03 |
| 세션 저장 | `POST /rest/v1/study_sessions` | SESS-01, SESS-04, CARD-04 |
| 세션 목록, 삭제 | `GET`, `DELETE /rest/v1/study_sessions` | SESS-05 |
| 세션 유형 변경 | `PATCH /rest/v1/study_sessions` | SUBJ-01 |
| 요약 | `POST /rest/v1/rpc/get_summary` | STAT-01 |
| 날짜별 통계 | `POST /rest/v1/rpc/get_daily_stats` | STAT-02 |
| 날짜와 유형별 통계 | `POST /rest/v1/rpc/get_daily_subject_stats` | STAT-02, STAT-03 |
| 유형별 통계 | `POST /rest/v1/rpc/get_subject_stats` | STAT-03 |
| 카드별 통계 | `POST /rest/v1/rpc/get_card_stats` | STAT-04 |

## 3. 로그인

```ts
await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: { redirectTo: `${location.origin}/auth/callback` },
});
await supabase.auth.signOut({ scope: 'local' }); // 현재 기기만 로그아웃
```

이름, 이메일, 사진은 로그인 세션의 `user.email`과 `user.user_metadata`에서 읽습니다.

## 4. 설정

**조회** `GET /rest/v1/user_settings?select=*`

```json
[{
  "user_id": "6f1c...", "timezone": "Asia/Seoul",
  "focus_minutes": 30, "break_minutes": 10,
  "sound_enabled": true, "notify_enabled": false,
  "legacy_focus_seconds": 0, "legacy_session_count": 0,
  "updated_at": "2026-12-28T01:00:00Z"
}]
```

**수정** `PATCH /rest/v1/user_settings?user_id=eq.<내 ID>`: 바꿀 값만 보냅니다.

```json
{ "focus_minutes": 50, "break_minutes": 10 }
```

기존 기록 가져오기도 같은 요청입니다. v1에서 1시간 30분, 3교시였다면 다음과 같습니다.

```json
{ "legacy_focus_seconds": 5400, "legacy_session_count": 3 }
```

## 5. 유형

| 동작 | 요청 | 본문 |
|---|---|---|
| 목록 | `GET /subjects?archived_at=is.null&order=created_at` | |
| 추가 | `POST /subjects` | `{"name":"수학","color":"#8FD3FF","symbol":"diamond"}` |
| 수정 | `PATCH /subjects?id=eq.<id>` | `{"name":"수학 II"}`, `{"symbol":"flask"}` |
| 보관 | `PATCH /subjects?id=eq.<id>` | `{"archived_at":"2026-12-28T01:00:00Z"}` |
| 삭제 | `DELETE /subjects?id=eq.<id>` | |

이름은 1~40자, 색은 `#RRGGBB`, 문양(`symbol`)은 영어 소문자 1~20자입니다. 사용 중인 유형과 이름이 같으면 409입니다. 삭제하면 카드와 공부 기록은 남고 `subject_id`만 비워집니다.

## 6. 타이머 카드와 오늘의 카드

### 카드
| 동작 | 요청 | 본문 |
|---|---|---|
| 목록 | `GET /timer_cards?select=*,subjects(name,color)&archived_at=is.null&order=created_at` | |
| 추가, 복제 | `POST /timer_cards` | `{"name":"수학 문제풀이","focus_minutes":40,"break_minutes":10,"color":"#8FD3FF","sound_enabled":true,"notify_enabled":true,"subject_id":null}` |
| 수정 | `PATCH /timer_cards?id=eq.<id>` | `{"focus_minutes":50}`, `{"sound_enabled":false}` |
| 이어할 내용 | `PATCH /timer_cards?id=eq.<id>` | `{"note":"38번부터"}` |
| 보관, 복원 | `PATCH /timer_cards?id=eq.<id>` | `{"archived_at":"2026-12-28T01:00:00Z"}`, `{"archived_at":null}` |
| 삭제 | `DELETE /timer_cards?id=eq.<id>` | |

이름은 1~40자이며 겹쳐도 됩니다. 새 카드에는 화면에서 `user_settings`의 기본값을 채워 보냅니다. 삭제하면 예약에서도 빠지지만 공부 기록은 이름과 함께 남습니다.

### 오늘의 카드
| 동작 | 요청 | 본문 |
|---|---|---|
| 하루의 카드 | `GET /plan_items?select=*,timer_cards(*),study_sessions(id,stacked)&plan_date=eq.2026-12-28&order=position` | |
| 카드 추가 | `POST /plan_items` | `{"card_id":"<id>","plan_date":"2026-12-28","position":3}` |
| 순서 변경 | `PATCH /plan_items?id=eq.<id>` | `{"position":1.5}` |
| 제거 | `DELETE /plan_items?id=eq.<id>` | |

- 예약한 카드를 다룹니다. 함께 받은 `study_sessions`에 `stacked`가 `true`인 기록이 있으면 이미 쌓인 카드이므로 예약에서 뺍니다.
- **바로 추가한 카드**는 이 표에 넣지 않고 바로 시작하며, 세션의 `plan_item_id`를 비워 저장합니다.
- **오늘 쌓은 카드**는 `study_sessions`에서 오늘 시작한 `stacked` 기록을 `started_at` 순서로 조회합니다. 장수와 시간은 `get_summary`의 `today_*` 값입니다.
- 맨 뒤에 추가할 때 `position`은 마지막 값 + 1입니다. 날짜는 사용자의 시간대를 기준으로 화면에서 정합니다.

## 7. 공부 세션

**저장** `POST /rest/v1/study_sessions?on_conflict=id`
헤더: `Prefer: resolution=ignore-duplicates`

```json
{
  "id": "0b8e4a52-6d0c-4a53-9b51-0d7a3f6b2c11",
  "subject_id": null,
  "card_id": "3d5f0c1e-8a55-4c0e-9d59-5a4b8f6f7a10",
  "card_name": "수학 문제풀이",
  "plan_item_id": null,
  "started_at": "2026-12-28T01:00:00.000Z",
  "ended_at": "2026-12-28T01:32:10.000Z",
  "planned_seconds": 1800,
  "focused_seconds": 1800,
  "completed": true,
  "stacked": true
}
```

```ts
await supabase.from('study_sessions')
  .upsert(session, { onConflict: 'id', ignoreDuplicates: true });
```

같은 `id`가 이미 있으면 바꾸지 않고 성공으로 처리합니다. 그래서 응답을 못 받았을 때 그대로 다시 보내도 안전합니다.

| 규칙 | 어기면 |
|---|---|
| `planned_seconds`는 60~10800 | 400 |
| `focused_seconds`는 60 이상, `planned_seconds` 이하 | 400 |
| `completed`는 두 값이 같을 때만 `true` | 400 |
| `completed`가 `true`면 `stacked`도 `true` | 400 |
| 시작부터 종료까지의 시간이 `focused_seconds`보다 짧을 수 없음(1초 허용) | 400 |
| `card_id`가 있으면 `card_name`도 필요 | 400 |
| 본인의 유형, 카드, 놓은 카드만 연결 | 409 |

**목록** `GET /study_sessions?select=*,subjects(name,color)&order=started_at.desc&limit=30`
다음 페이지는 마지막 항목의 시각으로 `&started_at=lt.<시각>`을 추가합니다.

**삭제** `DELETE /study_sessions?id=eq.<id>`

**유형 변경** `PATCH /study_sessions?id=eq.<id>`, 본문 `{"subject_id":"<id>"}`. 시간은 수정할 수 없습니다.

## 8. 통계

**요약** `POST /rpc/get_summary`, 본문 `{}`

```json
[{ "today_seconds": 5400, "today_completed": 3,
   "total_seconds": 129600, "total_completed": 70 }]
```

`*_completed`와 아래의 `completed_count`는 **쌓은 카드 수**(`stacked`)입니다. `total_*`에는 v1에서 가져온 값이 포함됩니다.

**날짜별** `POST /rpc/get_daily_stats`

```json
{ "p_from": "2026-12-22", "p_to": "2026-12-28" }
```

```json
[{ "day": "2026-12-22", "focus_seconds": 3600, "completed_count": 2 },
 { "day": "2026-12-23", "focus_seconds": 0, "completed_count": 0 }]
```

(응답은 일부만 표시) 양 끝 날짜를 포함하며, 시작일과 종료일의 차이는 최대 366일입니다. 주와 월 합계는 이 결과를 화면에서 더합니다.

**날짜와 유형별** `POST /rpc/get_daily_subject_stats`: 요청은 날짜별과 같습니다. 그래프 막대를 유형별 색으로 나눌 때 씁니다.

```json
[{ "day": "2026-12-22", "subject_id": "a1b2...", "focus_seconds": 2400 },
 { "day": "2026-12-22", "subject_id": null, "focus_seconds": 1200 }]
```

기록이 없는 날은 빠집니다.

**유형별** `POST /rpc/get_subject_stats`: 요청은 날짜별과 같습니다.

```json
[{ "subject_id": "a1b2...", "name": "수학", "color": "#76B9D6",
   "focus_seconds": 7200, "completed_count": 4 },
 { "subject_id": null, "name": null, "color": null,
   "focus_seconds": 1800, "completed_count": 1 }]
```

`subject_id`가 `null`이면 화면에 "미분류"로 표시합니다.

**카드별** `POST /rpc/get_card_stats`: 요청은 날짜별과 같습니다.

```json
[{ "card_id": "3d5f...", "name": "수학 문제풀이", "focus_seconds": 7200, "completed_count": 3 },
 { "card_id": null, "name": "지난 시험 정리", "focus_seconds": 3000, "completed_count": 1 },
 { "card_id": null, "name": null, "focus_seconds": 1800, "completed_count": 1 }]
```

이름만 있으면 삭제한 카드이고, 둘 다 `null`이면 "빠른 시작"입니다.

## 9. 계정 삭제

`POST /rpc/delete_my_account`, 본문 `{}`. 성공하면 204이며 되돌릴 수 없습니다.
성공한 뒤 브라우저의 `st2.*.<userId>` 값을 지우고 로컬 로그아웃합니다.

## 10. 오류

| HTTP | DB 코드 | 의미 | 화면 처리 |
|---|---|---|---|
| 400 | `23514`, `22023`, `22P02` | 값이 규칙에 맞지 않음 | 입력 오류 표시 |
| 401 | | 로그인이 만료됨 | 토큰 갱신, 실패하면 다시 로그인 |
| 401, 403 | `42501` | 권한 없음 | 오류 표시, 재시도하지 않음 |
| 409 | `23505` | 이미 있는 유형 이름 | "이미 있는 유형이에요" |
| 409 | `23503` | 연결한 유형, 카드, 놓은 카드가 없음 | 연결을 비우고 재시도 |
| 429, 5xx, 연결 실패 | | 일시적인 문제 | 세션은 보관 후 재전송 |

다른 사용자의 행을 조회하거나 수정하면 오류 대신 **빈 결과**가 나옵니다. 수정과 삭제는 `.select()`로 결과가 1건인지 확인합니다.

```json
{ "code": "23514", "message": "new row for relation ... violates check constraint ...",
  "details": null, "hint": null }
```

DB 메시지를 사용자에게 그대로 보여주지 않습니다.
