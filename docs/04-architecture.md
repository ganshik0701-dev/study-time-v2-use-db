# 04. 아키텍처 다이어그램

## 1. 전체 구성

```mermaid
flowchart LR
    U["사용자 브라우저 / PWA"]
    subgraph CF["Cloudflare Pages"]
        S["정적 파일: HTML, JS, CSS"]
    end
    subgraph SB["Supabase"]
        A["Auth"]
        R["Data API"]
        D[("PostgreSQL + RLS")]
    end
    G["Google 로그인"]
    GH["GitHub 저장소"]
    MS["Microsoft Store"]

    U -->|"앱 다운로드"| S
    U -->|"로그인"| A
    A <-->|"OAuth"| G
    U -->|"조회, 저장 (JWT)"| R
    R -->|"본인 행만 허용"| D
    A --> D
    GH -->|"push 시 자동 배포"| S
    MS -->|"앱 설치"| U
```

직접 운영하는 서버는 없습니다. 타이머는 브라우저에서 동작하고, 세션이 끝날 때만 DB에 저장합니다.

## 2. 로그인 흐름

```mermaid
sequenceDiagram
    actor U as 사용자
    participant W as 웹앱
    participant A as Supabase Auth
    participant G as Google
    participant D as DB
    U->>W: 구글로 로그인 클릭
    W->>A: signInWithOAuth (PKCE)
    A->>G: 동의 화면으로 이동
    U->>G: 계정 선택
    G-->>A: 인증 결과
    opt 첫 로그인
        A->>D: 사용자 생성, 트리거가 기본 설정 생성
    end
    A-->>W: /auth/callback?code=...
    W->>A: code를 세션으로 교환
    A-->>W: access token, refresh token
    W->>D: 설정, 카드, 오늘의 카드 조회
```

세션이 저장되는 흐름은 [타이머 설계](08-timer-state.md) 6장에 있습니다.

## 3. 프론트엔드 구조

```mermaid
flowchart TB
    P["pages: 화면"] --> S["lib/session: 공통 훅"]
    S --> E["timer/engine: 타이머와 기록 전송"]
    E --> C["timer/core: 순수 계산 함수"]
    E --> O["timer/outbox: 미전송 기록"]
    S --> API["lib/api: 저장 인터페이스"]
    O --> API
    API --> SB["Supabase"]
    API --> D["체험 모드: 브라우저 저장"]
```

```text
src/
  App.tsx           로그인 여부에 따른 화면 연결
  pages/            Login, Today, Cards, Stats, Settings
  components/       위쪽 메뉴, 창
  timer/
    core.ts         시간 계산(순수 함수)
    store.ts        브라우저 저장과 여러 탭 공유
    outbox.ts       아직 보내지 못한 기록
    engine.ts       위 세 가지와 알림, Worker를 연결
  lib/
    api.ts          저장 인터페이스와 오류
    supabaseApi.ts  운영용 구현
    demoApi.ts      체험 모드 구현
    auth.tsx        로그인 상태
    session.tsx     화면이 쓰는 공통 훅
supabase/
  migrations/       DB 변경 이력
tests/              단위, DB 권한, e2e(브라우저)
```

**지킬 규칙**
- `timer/core.ts`에서는 React, 저장소, 네트워크를 사용하지 않습니다.
- 화면에서 Supabase를 직접 부르지 않고 `lib/api.ts`의 인터페이스를 거칩니다.
- 서버 데이터는 TanStack Query가 관리합니다. 별도 전역 상태 라이브러리는 쓰지 않습니다.

## 4. 장애가 났을 때

| 장애 | 사용자에게 보이는 동작 |
|---|---|
| 인터넷 끊김 | 타이머 계속 동작. 끝난 세션은 보관 후 전송 |
| Supabase 정지 또는 장애 | 이미 로그인한 기기에서는 타이머 사용 가능. 통계는 오류와 재시도 버튼 표시 |
| Cloudflare 장애 | 설치했거나 방문했던 기기에서는 캐시된 앱 실행 |
