# 10. 기술 결정 기록(ADR)

무료 플랜 조건은 2026-12-28에 확인했습니다. 배포 직전에 다시 확인합니다.

## ADR-01. 앱 형태: 웹 + PWA
- **결정:** Electron 없이 웹앱으로 만들고, Microsoft Store와 브라우저의 설치 기능으로 바탕화면 아이콘을 제공합니다.
- **이유:** 앱에 Chromium을 포함하지 않아 용량 문제가 없습니다. 설치하면 일반 창으로 열리므로 옮기고 최소화할 수 있습니다.
- **감수할 점:** 트레이 상주는 할 수 없습니다. 꼭 필요해지면 같은 화면 코드를 Tauri로 감싸는 방법을 검토합니다.

## ADR-01b. 스토어: Microsoft Store 우선
- **결정:** 1차 목표에 Microsoft Store 출시를 포함하고, Chrome 웹 스토어는 2차로 미룹니다.
- **이유:** Microsoft Store에는 이 PWA를 코드 수정 없이 올릴 수 있고 개인 등록이 무료입니다. Chrome 웹 스토어는 확장 프로그램을 따로 만들어야 하며, 웹페이지를 열기만 하는 확장은 [정책상 금지](https://developer.chrome.com/docs/webstore/program-policies/minimum-functionality)입니다.
- **감수할 점:** 심사 일정에 영향을 받습니다. 그래서 웹을 먼저 공개합니다.

## ADR-02. DB와 로그인: Supabase
- **결정:** Supabase 무료 플랜을 사용합니다.

| 항목 | Supabase | Neon | Firebase |
|---|---|---|---|
| DB | PostgreSQL 500MB | PostgreSQL 1GB | Firestore(NoSQL) 1GiB |
| 미사용 시 | **1주 후 정지, 수동 재개** | 5분 후 절전, 요청이 오면 자동 재개 | 무료 플랜 안내에서 정지 조건을 찾지 못함 |
| 구글 로그인 | 정식 기능 | 제공하지만 관리형 인증이 **베타** | 정식 기능 |
| 무료 복구 | 없음 | 최근 6시간 | 이번 비교에서 확인하지 않음 |
| 통계 | SQL로 간단 | SQL로 간단 | 집계 구조를 별도로 설계해야 함 |

- **이유:** DB 조건만 보면 Neon이 더 좋습니다. 하지만 이 서비스는 로그인이 모든 데이터의 기준이므로 베타 인증에 의존하지 않는 쪽을 택했습니다. Firebase는 날짜별, 과목별 집계가 핵심인 이 앱과 덜 맞습니다.
- **감수할 점:** 1주 정지와 백업 부재가 있습니다. 매일 사용하면 대체로 정지되지 않으며, 백업은 [배포 계획](03-deployment.md) 6장의 방법으로 보완합니다.
- **다시 검토할 때:** Neon 인증이 정식 출시되거나 정지가 실제로 문제가 될 때. 둘 다 PostgreSQL이라 테이블과 통계 SQL은 대부분 옮길 수 있지만, 인증과 사용자 ID는 이전 작업이 필요합니다.
- **출처:** [Supabase 요금](https://supabase.com/pricing), [정지 조건](https://supabase.com/kb/faqs/platform/free-project-pausing), [Neon의 비교 문서](https://neon.com/guides/neon-vs-supabase-free-plan)(Neon이 작성), [Neon 인증 베타 표기](https://neon.com/docs/auth/overview.md), [Firebase 요금](https://firebase.google.com/pricing)

## ADR-03. 배포: Cloudflare Pages
- **결정:** 처음 제안한 Vercel 대신 Cloudflare Pages를 사용합니다.
- **이유:** 이 앱은 서버 코드가 없는 정적 사이트입니다. Cloudflare는 정적 파일 요청이 무료이고 무제한입니다. Vercel 무료 플랜은 비상업적 개인 용도로 제한됩니다.
- **감수할 점:** 무료 플랜의 빌드는 월 500회, 동시 1개입니다. 개인 개발에는 충분합니다.
- **출처:** [Pages 요금](https://www.cloudflare.com/developer-platform/pages/), [정적 요청](https://developers.cloudflare.com/pages/functions/pricing/), [Vercel 무료 플랜](https://vercel.com/docs/plans/hobby)

## ADR-04. 별도 API 서버 없음
- **결정:** 브라우저가 Supabase API를 직접 호출하고, 권한은 DB의 RLS로 검사합니다. 통계는 DB 함수로 계산합니다.
- **이유:** 1차 기능은 본인 데이터의 저장과 조회뿐이라 서버를 추가하면 관리할 것만 늘어납니다.
- **감수할 점:** RLS 설정이 틀리면 바로 유출로 이어지므로 권한 테스트를 필수로 둡니다.
- **다시 검토할 때:** 랭킹, 결제, 외부 비밀키가 필요한 기능을 추가할 때.

## ADR-05. 프론트엔드: React + Vite + TypeScript
- **결정:** v1의 React, Vite, styled-components를 유지하고 TypeScript를 추가합니다.
- **이유:** v1 화면과 알림음을 옮겨 쓸 수 있습니다. TypeScript는 DB 컬럼과 화면 코드가 어긋나는 실수를 줄입니다.
- **추가 라이브러리:** `@supabase/supabase-js`, `react-router`, `@tanstack/react-query`, `vite-plugin-pwa`. 통계 막대그래프는 차트 라이브러리 없이 직접 그립니다.

## ADR-06. 미전송 기록은 localStorage에 보관
- **결정:** 저장에 실패한 세션만 임시로 `localStorage`에 둡니다.
- **이유:** 보관량이 적어 IndexedDB의 복잡함이 필요 없습니다. 최종 저장소는 항상 DB입니다.

## ADR-07. 할 일 대신 타이머 카드와 시간표
- **결정:** 날짜별 할 일을 없애고, 저장해 둔 타이머 카드를 골라 오늘 시간표를 만드는 구조를 앱의 중심으로 둡니다.
- **이유:** 과목이나 상황에 따라 타이머를 자주 만들고 지우는 사용 방식에 맞습니다. 할 일과 시간표를 둘 다 두면 역할이 겹칩니다.
- **삭제 처리:** 카드는 자유롭게 삭제할 수 있어야 하므로, 공부 기록에 당시 카드 이름을 함께 저장합니다.
- **미룬 것:** 목표 분량과 마감 예측은 2차로 미룹니다. 1차에서 쌓인 카드별 기록을 그때 활용합니다.
- **감수할 점:** 카드 저장과 완료 시각 예상은 다른 앱에도 있어 1차의 차별성은 크지 않습니다. 사용하기 쉬운 정리 화면으로 경쟁하고, 2차의 마감 예측으로 차별화합니다.

## ADR-08. 교시 대신 쌓은 카드
- **결정:** 반복 교시와 시간표를 없애고, 카드 1장을 공부 1회로 봅니다. 하루의 성과는 쌓은 장수와 공부 시간으로 보여줍니다.
- **이유:** 놓고, 끝내고, 쌓이는 과정이 눈에 보여 이해하기 쉽고, 다른 타이머와 구별되는 화면이 됩니다. 반복 횟수 설정이 사라져 카드도 단순해집니다.
- **감수할 점:** 같은 공부를 여러 번 하려면 카드를 여러 장 놓아야 합니다. 끝나는 예상 시각은 표시하지 않습니다.
- ADR-07의 "오늘 시간표"는 이 결정의 "오늘의 카드"로 바뀌었습니다.
