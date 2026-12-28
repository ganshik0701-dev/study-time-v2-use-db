# 개발 규칙

## 작업 순서

1. [개발 DAG](docs/02-development-dag.md)에서 앞 작업이 끝난 작업을 고릅니다.
2. `main`에서 브랜치를 만듭니다.
3. 구현하고 테스트합니다. 동작이 바뀌면 문서도 같은 PR에서 고칩니다.
4. PR을 열고 자동 검사와 미리보기를 확인한 뒤 Squash merge합니다.

혼자 개발해도 `main`에 직접 푸시하지 않습니다. 푸시하면 바로 운영에 배포되기 때문입니다.

## 이름

| 대상 | 형식 | 예 |
|---|---|---|
| 브랜치 | `종류/작업번호-설명` | `feat/T08-timer-core` |
| 커밋, PR 제목 | `종류: 설명` | `feat: 타이머 계산 로직 추가` |
| 컴포넌트 | PascalCase | `TimerCard.tsx` |
| 함수, 변수 | camelCase | `advanceTimer` |
| DB | snake_case | `study_sessions` |

종류: `feat` 기능, `fix` 버그, `docs` 문서, `test` 테스트, `refactor` 구조 개선, `chore` 설정

## 코드

- TypeScript `strict`를 사용하고 `any`를 피합니다.
- 시간 변수에는 단위를 붙입니다. 예: `elapsedMs`, `focusedSeconds`
- 시간 계산은 `timer/core.ts`에, DB 호출은 `lib/api.ts` 인터페이스 뒤에 둡니다. 저장 기능을 바꾸면 `supabaseApi`와 `demoApi`를 함께 고칩니다.
- 버그를 고칠 때는 그 버그를 재현하는 테스트를 먼저 추가합니다.
- DB는 마이그레이션 파일로만 변경하고, 적용한 파일은 수정하지 않습니다.

## 명령

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run lint` | 코드 검사 |
| `npm run typecheck` | 타입 검사 |
| `npm test` | 단위, DB 테스트 |
| `npm run test:e2e` | 브라우저 테스트 |
| `npm run build` | 운영 빌드 |
| `npm run size` | 빌드 후 첫 화면 용량 확인 |

## PR 확인

- [ ] 관련 요구사항 ID를 적었다
- [ ] 검사와 테스트를 통과했다
- [ ] 새 테이블이면 RLS, 정책, `GRANT`와 권한 테스트를 넣었다
- [ ] 비밀키나 개인정보가 없다
- [ ] 화면이 바뀌었으면 360px 너비에서 확인했다
