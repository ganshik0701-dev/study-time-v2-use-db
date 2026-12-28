# 03. 배포 계획서

## 1. 사용 도구

| 역할 | 도구 | 비용 |
|---|---|---|
| 코드와 자동 검사 | GitHub, GitHub Actions | 무료 |
| 웹 배포 | Cloudflare Pages | 무료 |
| 로그인과 DB | Supabase | 무료 |
| Windows 앱 배포 | Microsoft Store, PWABuilder | 개인 계정 무료 |

선택 이유와 무료 조건은 [기술 결정 기록](10-decisions.md)에 있습니다. 도메인은 Cloudflare가 주는 `*.pages.dev` 주소로 시작하고, 자체 도메인을 쓰려면 **스토어 제출 전에** 정합니다. 스토어 앱이 이 주소를 여므로 출시 후 바꾸면 다시 포장해 제출해야 합니다.

## 2. 환경

| 환경 | 웹 | Supabase | 용도 |
|---|---|---|---|
| 로컬 | `localhost:5173` | 개발 프로젝트 | 개발 |
| 미리보기 | PR마다 생성되는 주소 | 개발 프로젝트 | 병합 전 확인 |
| 운영 | `main` 브랜치 | 운영 프로젝트 | 실제 사용 |

Supabase 무료 플랜은 활성 프로젝트가 2개까지이므로 개발용과 운영용으로 모두 사용합니다. 이미 다른 활성 프로젝트가 있다면 먼저 정리해야 합니다.

**환경변수:** Cloudflare의 Preview와 Production에 각각 다른 값을 넣습니다.

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

## 3. 배포 흐름

```mermaid
flowchart LR
    B["기능 브랜치"] --> PR["Pull Request"]
    PR --> CI["GitHub Actions: 검사, 테스트, 빌드"]
    PR --> PV["Cloudflare 미리보기"]
    CI --> M{"통과?"}
    PV --> M
    M -->|"아니오"| B
    M -->|"예"| DB["DB 변경이 있으면 운영에 먼저 적용"]
    DB --> MG["main에 병합"]
    MG --> P["Cloudflare 운영 배포"]
    P --> C["배포 후 확인"]
```

Cloudflare 설정: 빌드 명령 `npm run build`, 결과 폴더 `dist`. `404.html`을 만들지 않으면 `/stats` 같은 주소로 직접 접속해도 앱이 열립니다.

GitHub Actions는 PR마다 `npm ci` → lint → 타입 검사 → 테스트 → 빌드 → 용량 검사를 실행합니다. `main`은 이 검사를 통과해야 병합되도록 보호합니다.

## 4. DB 변경

```bash
npx supabase link --project-ref <개발 프로젝트>
npx supabase db push --dry-run   # 적용할 내용 확인
npx supabase db push
```

개발 프로젝트에서 확인한 뒤 운영 프로젝트로 `link`를 바꿔 같은 순서로 적용합니다. 1차에서는 실수를 막기 위해 자동화하지 않고, 대상 프로젝트를 확인한 뒤 직접 실행합니다. 새 DB는 이전 버전의 웹에서도 동작해야 합니다.

## 5. 되돌리기

| 문제 | 방법 |
|---|---|
| 화면 오류 | Cloudflare의 배포 목록에서 이전 버전으로 Rollback |
| DB 구조 오류 | 되돌리는 새 마이그레이션 적용 |
| 데이터 손상 | 백업에서 필요한 데이터 복구 |

## 6. 무료 플랜의 약점 보완

**프로젝트 정지:** 활동이 적은 채 1주가 지나면 정지되며, 보통 정지 약 1주 전에 이메일이 옵니다. 데이터는 유지되고 대시보드에서 재개합니다. 며칠 이상 쓰지 않을 때는 이메일을 확인합니다. 정지되면 곤란할 정도로 사용자가 늘면 유료 플랜(월 25달러부터)을 검토합니다.

**백업:** 무료 플랜에는 자동 백업이 없습니다. 주 1회와 DB 변경 직전에 직접 백업합니다.

```bash
npx supabase db dump --data-only --schema auth,public -f backup-YYYYMMDD.sql
```

- Docker가 필요한 명령입니다. 없으면 PostgreSQL의 `pg_dump`를 사용합니다.
- 백업에는 이메일 등 개인정보가 있습니다. **공개 저장소나 GitHub Actions 결과물에 올리지 않고** 암호화된 개인 저장 공간에 둡니다.
- 최근 4개만 보관하고 오래된 것은 삭제합니다.
- 첫 배포 전에 개발 프로젝트로 복구를 한 번 연습합니다.

## 7. 첫 배포 체크리스트

- [ ] 운영 Supabase 프로젝트를 **서울 리전**으로 생성하고 마이그레이션 적용
- [ ] 운영용 구글 OAuth 설정([인증 설계](07-auth-security.md) 1장)
- [ ] Cloudflare Production 환경변수 설정
- [ ] 개인정보처리방침 게시, 구글 동의 화면 게시
- [ ] 보안 확인 목록 완료
- [ ] 백업과 복구 연습 완료
- [ ] 운영 주소에서 로그인 → 1분 세션 → 통계 → 다른 기기 확인
- [ ] 테스트용 새 계정에서 데이터가 보이지 않는지 확인 후 계정 삭제

## 8. Microsoft Store 출시

웹 배포가 끝난 뒤 진행합니다. 스토어 앱은 운영 주소의 PWA를 그대로 사용합니다.

1. **계정(T24):** 개인용 Microsoft 계정으로 개인 개발자에 가입합니다. 직장이나 학교 계정은 사용할 수 없습니다.
2. **이름(T24):** Partner Center에서 `MSIX or PWA app`을 만들고 이름을 예약합니다. Package ID, Publisher ID, Publisher display name을 보관합니다.
3. **검사(T25):** [PWABuilder](https://www.pwabuilder.com)에 운영 주소를 넣고 지적된 항목을 고칩니다.
4. **포장(T25):** Windows 패키지를 만들면 `.msixbundle`과 `.classic.appxbundle`이 나옵니다.
5. **설치 확인(T25):** Windows PC에서 설치, 구글 로그인, 타이머, 알림, 오프라인 실행, 삭제를 확인합니다.
6. **제출(T26):** 패키지, 가격(무료), 연령 등급, 설명, 스크린샷, 개인정보처리방침 주소를 입력합니다. 로그인이 필요한 앱이므로 심사 담당자가 확인할 방법을 심사 메모에 적습니다.

안내 문서상 심사는 보통 24~48시간입니다. 거절되면 사유를 고쳐 다시 제출하며, 그동안 웹은 계속 사용할 수 있습니다.

| 변경 내용 | 해야 할 일 |
|---|---|
| 화면, 기능, 서비스 워커 | 웹에 배포하면 다음 실행 때 반영 |
| 앱 이름, 아이콘 등 매니페스트 | 다시 포장해 스토어에 제출 |

출처: [PWA를 Microsoft Store에 게시](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/microsoft-store), [개인 개발자 무료 등록](https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-individual-developer)

## 9. 배포 후 확인

주 1회 Supabase의 DB 용량, 전송량, 로그 오류를 확인합니다. 화면 오류 수집 도구는 1차에 넣지 않고 사용자가 늘면 추가합니다.
