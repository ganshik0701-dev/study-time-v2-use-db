# 07. 인증과 보안 설계

## 1. 구글 로그인 설정

개발용과 운영용 Supabase 프로젝트에 각각 설정합니다.

1. Google Cloud Console에서 프로젝트를 만들고 동의 화면을 설정합니다. 권한은 `openid`, `email`, `profile`만 요청합니다.
2. **웹 애플리케이션** OAuth 클라이언트를 만듭니다. 개발용과 운영용을 따로 만듭니다.
3. 승인된 리디렉션 URI에 `https://<project-ref>.supabase.co/auth/v1/callback`을 등록합니다.
4. Supabase의 Google 로그인 설정에 클라이언트 ID와 시크릿을 입력합니다.
5. Supabase의 URL 설정에 돌아올 주소를 등록합니다.

| 환경 | Site URL | 추가 Redirect URL |
|---|---|---|
| 개발 | `http://localhost:5173` | `http://localhost:5173/auth/callback`, `https://*.<pages 프로젝트>.pages.dev/auth/callback` |
| 운영 | 운영 주소 | `<운영 주소>/auth/callback`만. 와일드카드 사용 안 함 |

동의 화면이 "테스트" 상태이면 등록한 계정만 로그인할 수 있습니다. 일반에 공개하려면 게시 상태를 바꾸고 개인정보처리방침 주소를 준비합니다. Supabase 무료 플랜에서는 구글 화면에 서비스 도메인 대신 `<project-ref>.supabase.co`가 보일 수 있습니다.

## 2. 토큰

- 로그인은 PKCE 방식(`flowType: 'pkce'`)을 사용합니다.
- 토큰의 보관과 갱신은 `supabase-js`에 맡깁니다. 토큰은 `localStorage`에 저장되므로 아래의 스크립트 삽입(XSS) 방지가 중요합니다.
- 공용 PC에서는 로그아웃하도록 설정 화면에 안내합니다.

## 3. 데이터 격리

| 단계 | 역할 |
|---|---|
| `GRANT` | 로그인한 사용자만 접근하고, 허용한 컬럼만 수정 |
| RLS | 본인 `user_id`의 행만 조회, 추가, 수정, 삭제 |
| 복합 외래키 | 다른 사용자의 유형, 카드, 놓은 카드를 연결하지 못함 |
| CHECK | 불가능한 시간 값을 거부 |

화면에서 버튼을 숨기는 것은 보안이 아닙니다. 모든 제한은 DB에서 검사합니다.

## 4. 키 관리

| 값 | 브라우저 공개 | 보관 위치 |
|---|---|---|
| Supabase URL, publishable key | 가능 | 환경변수 |
| Supabase secret key(`service_role` 포함) | **절대 불가** | 이 앱에서는 사용하지 않음 |
| Google 클라이언트 시크릿 | **절대 불가** | Supabase 설정 화면 |
| DB 비밀번호 | **절대 불가** | 비밀번호 관리자 |

- `VITE_`로 시작하는 값은 빌드 결과에 그대로 들어갑니다. 비밀값에 이 이름을 쓰지 않습니다.
- `.env*`는 `.gitignore`에 넣고, 이름만 적은 `.env.example`을 커밋합니다.
- 저장소가 공개되어 있으므로 GitHub의 Secret scanning과 Push protection을 켭니다.
- 비밀값을 실수로 올렸다면 커밋을 지우는 것으로 끝내지 말고 **즉시 재발급**합니다.

## 5. 브라우저 보안 헤더

빌드할 때 `vite.config.ts`가 `dist/_headers` 파일을 만듭니다.

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://<project-ref>.supabase.co; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
```

- `'unsafe-inline'`은 카드 색과 기울기를 화면에서 정하기 때문에 **스타일에만** 허용합니다.
- Pretendard 글꼴은 외부 CDN 대신 앱에 포함합니다. 오프라인에서도 동작합니다.
- 미리보기와 운영의 Supabase 주소가 다르므로 `VITE_SUPABASE_URL` 환경변수에서 가져옵니다.
- 유형 이름, 카드 이름, 메모는 React의 기본 출력으로만 표시하고 `dangerouslySetInnerHTML`을 쓰지 않습니다.

## 6. 개인정보

| 항목 | 내용 |
|---|---|
| 수집 | 구글 계정의 이메일, 이름, 프로필 사진 주소(화면에는 표시하지 않음), 공부 기록, 카드, 놓은 카드 |
| 목적 | 로그인과 본인 기록 제공 |
| 보관 | 계정을 삭제할 때까지 |
| 삭제 | 설정 화면에서 직접 삭제. 백업본은 [배포 계획](03-deployment.md)의 보관 기간 후 삭제 |

일반 공개 전에 이 표를 바탕으로 개인정보처리방침을 작성합니다. 실제 법적 요건은 게시 전에 별도로 확인합니다.

## 7. 배포 전 보안 확인

- [ ] [테스트 계획](11-test-plan.md)의 권한 테스트 통과
- [ ] Supabase Security Advisor 경고 확인
- [ ] 빌드 결과물에 비밀키가 없음
- [ ] 운영 Redirect URL에 와일드카드가 없음
- [ ] GitHub, Supabase, Google, Cloudflare 계정에 2단계 인증 사용
