# 스터디 타임 v2

구글 로그인과 DB 저장을 지원하는 뽀모도로 타이머입니다. [v1](https://github.com/ganshik0701-dev/study-time)을 다시 만든 버전입니다.

> **현재 상태:** 체험 모드로 1차 기능을 사용할 수 있습니다. 실제 Supabase와 구글 로그인 연결(T03, T06), 웹 배포, Microsoft Store 출시가 남아 있습니다.

## 1차 기능

- 구글 로그인, 기기 간 기록 공유
- 새로고침과 절전에도 정확한 공부/휴식 타이머
- 직접 만든 유형으로 묶는 타이머 카드, 끝낸 카드가 쌓이는 오늘 화면
- 공부한 만큼 차오르는 카드, 유형마다 고르는 색과 문양
- 공부 중에 카드를 바로 추가하거나 다음 카드를 예약
- 일/주/월, 유형별, 카드별 통계
- 오프라인 기록 보관과 자동 전송
- Microsoft Store와 브라우저에서 앱으로 설치(PWA)

## 기술

React, Vite, TypeScript / Supabase / Cloudflare Pages

## 문서

| 문서 | 내용 |
|---|---|
| [01 요구사항명세서](docs/01-requirements.md) | 기능과 완료 기준 |
| [02 개발 DAG](docs/02-development-dag.md) | 작업 순서와 단계 |
| [03 배포 계획](docs/03-deployment.md) | 환경, 배포, 백업 |
| [04 아키텍처](docs/04-architecture.md) | 전체 구성과 폴더 구조 |
| [05 API 명세](docs/05-api-spec.md) | 요청, 응답, 오류 |
| [06 DB 설계](docs/06-database.md) | ERD와 스키마 SQL |
| [07 인증과 보안](docs/07-auth-security.md) | 구글 로그인, 권한, 키 |
| [08 타이머 설계](docs/08-timer-state.md) | 상태, 계산, 예외 처리 |
| [09 화면 설계](docs/09-screens.md) | 이동 흐름, 화면 디자인 |
| [10 기술 결정](docs/10-decisions.md) | 선택 이유와 대안 |
| [11 테스트 계획](docs/11-test-plan.md) | 테스트와 완료 조건 |
| [12 디자인 개선 근거](docs/12-design-rationale.md) | 개선 전후 비교와 이유 |
| [개발 규칙](CONTRIBUTING.md) | 브랜치, 커밋, 코드 |

## 실행 방법

Node.js 22 이상이 필요합니다.

```bash
npm install
npm run dev
```

이대로 실행하면 이 브라우저에만 저장하는 **체험 모드**입니다. 로그인과 DB를 쓰려면 `.env.example`을 `.env.local`로 복사하고 값을 입력합니다.

| 환경변수 | 설명 |
|---|---|
| `VITE_SUPABASE_URL` | 개발용 Supabase 주소 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | 공개용 키(`sb_publishable_...`) |

Supabase의 secret key는 넣지 않습니다.
