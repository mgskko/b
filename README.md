# FC 버니즈 연말 시상식 투표

멤버 19명이 두 부문에 투표하는 사이트입니다.

- **올해의 푸스카스상**: 후보 골 영상 중 1개 선택
- **올해의 발롱도르**: 본인을 뺀 18명 중 1·2·3위 선택 (3·2·1점)

배포 주소: **https://mgskko.github.io/b/**

Supabase 주소를 아직 넣지 않았으면 이 주소는 **모의 모드(미리보기)**로 뜹니다. 데이터는 각 브라우저에만 저장됩니다. 아래 [6. GitHub Pages 배포](#6-github-pages-배포)의 Variables를 넣으면 실제 서비스로 바뀝니다.

---

## 목차
1. [로컬에서 보기 (모의 모드)](#1-로컬에서-보기-모의-모드)
2. [폴더 구조와 동작 방식](#2-폴더-구조와-동작-방식)
3. [익명성 설계와 한계](#3-익명성-설계와-한계)
4. [Supabase 설정](#4-supabase-설정)
5. [카카오 로그인 설정](#5-카카오-로그인-설정)
6. [GitHub Pages 배포](#6-github-pages-배포)
7. [푸스카스 후보 영상 추가하기](#7-푸스카스-후보-영상-추가하기)
8. [테스트](#8-테스트)
9. [시상식 당일 운영 순서](#9-시상식-당일-운영-순서)
10. [영어 버전과 선수 스탯](#10-영어-버전과-선수-스탯)

---

## 1. 로컬에서 보기 (모의 모드)

```bash
npm install
npm run dev:mock
```

- 모의 로그인 화면에서 계정을 고릅니다. "관리자(나)"가 관리자 계정입니다.
- 관리 화면의 **"나머지 멤버 무작위 투표 채우기"**를 누르면 결과 발표 연출을 바로 볼 수 있습니다.
- 상단 바의 **초기화**를 누르면 모의 데이터가 지워집니다.

## 2. 폴더 구조와 동작 방식

```
public/clips/            후보 영상(mp4) + clips.json(모의 모드용 후보 목록)
src/lib/api.ts           VITE_MOCK 에 따라 mockApi / supabaseApi 선택
src/lib/mockApi.ts       브라우저 저장소로 서버 규칙을 흉내 낸 가짜 백엔드
src/lib/supabaseApi.ts   실제 백엔드. 모든 데이터 접근은 RPC 로만
src/pages/               로그인, 본인 확인, 투표 3단계, 완료, 결과, 관리자
supabase/migrations/     테이블, RLS, RPC (실제 DB에 그대로 실행)
supabase/seed.sql        멤버 19명 + 샘플 후보 3개
supabase/tests/          투표 규칙/익명성 SQL 테스트
supabase/functions/      (B안) 카카오 로그인 우회용 Edge Function
.github/workflows/       GitHub Pages 배포
```

화면 흐름은 다음과 같습니다.

```
로그인 → 이름 선택(잠김) → 푸스카스 → 발롱도르 → 확인·제출 → 완료
                                              결과(공개 후) / 관리자(/admin)
```

추가 라이브러리는 두 개뿐입니다.
- `react-router-dom`: HashRouter에 필요합니다. GitHub Pages는 서버 라우팅이 없어서 `#/경로` 방식을 씁니다.
- `@supabase/supabase-js`: Supabase 공식 클라이언트입니다.

## 3. 익명성 설계와 한계

> **현재 상태 (2026-12): 관리자는 누가 무엇을 골랐는지 볼 수 있습니다.**
> 재투표를 허용하면서 `voters`에 각 멤버의 투표지(`ballot_id`)와 푸스카스 표(`puskas_ids`)를 연결해 두었고,
> 관리자 전용 `admin_ballots` RPC가 이 연결을 따라 멤버별 투표 내용을 관리자 화면에 보여 줍니다.
> 일반 사용자와 결과 화면에는 여전히 집계값만 나옵니다. 아래 내용은 이 변경 전의 설계이며, 참고용으로 남겨 둡니다.

### 앱에서 보장하는 것
- **`voters`와 `ballots`는 분리되어 있습니다.**
  - `voters`에는 투표한 멤버 id만 있습니다(시각 없음).
  - `ballots`에는 랜덤 uuid, 고른 영상, 1·2·3위만 있습니다. user_id, 시각, 순차 id가 없고, 두 테이블을 잇는 컬럼이나 외래키도 없습니다.
- **클라이언트는 테이블을 직접 읽거나 쓸 수 없습니다.** RLS를 켜고 정책을 두지 않았고, 테이블 권한도 회수했습니다. 모든 동작은 `security definer` RPC로만 합니다.
- **투표 제출은 `submit_vote` RPC 하나**로 처리합니다. 로그인, 멤버 연결, 중복 투표, 투표 오픈과 마감, 본인 선택, 중복 선택을 서버에서 검증한 뒤 `voters`와 `ballots`를 한 트랜잭션에 기록합니다.
- **결과는 집계값만 반환합니다.** `results_public = true`일 때만 `get_results` RPC가 득표 수와 점수를 줍니다. 개별 투표지는 반환하지 않습니다.
- ~~**관리자 화면은 참여 여부만 보여 줍니다.**~~ 지금은 관리자 화면에 멤버별 투표 내용도 나옵니다(위 안내 참고).
- **영상의 득점자는 결과 공개 전까지 클라이언트로 가지 않습니다.**

### 이름 선택 (초대 코드 없음)
카카오로 로그인하면 바로 명단에서 이름을 고릅니다. 초대 코드가 없으므로 링크를 아는 카카오 사용자라면 누구나 이름을 고를 수 있습니다. 대신 다음 장치가 있습니다.
- 한 이름은 한 계정만 잡을 수 있고, 한 계정은 한 이름만 잡을 수 있습니다.
- 관리자 화면에서 누가 연결됐는지 보고, 잘못된 연결을 해제할 수 있습니다(투표 전까지).

링크는 팀 단톡방에만 공유하세요.

### 솔직한 한계 (DB에 직접 접근하는 경우)
Supabase 대시보드(SQL Editor/Table Editor)는 프로젝트 소유자 권한으로 모든 테이블을 볼 수 있습니다. 이 경우 **이론상 누가 무엇을 골랐는지 추정할 수 있습니다.**

- `voters`와 `ballots`는 한 트랜잭션에서 기록되므로 Postgres 내부 시스템 컬럼(`xmin` 트랜잭션 번호, `ctid` 물리 위치)이 같거나 인접합니다. 이를 비교하면 짝을 맞출 수 있습니다.
- DB 로그나 백업에도 비슷한 정보가 남을 수 있습니다.
- 투표자가 아주 적을 때(예: 1명만 투표)는 집계 결과만으로도 추정이 됩니다.

정리하면 **"앱 안에서는 관리자를 포함해 아무도 볼 수 없지만, DB 소유자가 마음먹고 들여다보면 볼 수 있는 구조"**입니다. 이 점을 멤버들에게 미리 알리고, 관리자는 투표 기간 중 대시보드의 `ballots`/`voters` 테이블을 열지 않는 것을 원칙으로 하세요.

## 4. Supabase 설정

> 키는 직접 넣으세요. 이 저장소에는 비밀 값이 없고, 넣어서도 안 됩니다(공개 저장소).

1. https://supabase.com 에서 새 프로젝트를 만듭니다. 리전은 Seoul(ap-northeast-2)을 권장합니다.
2. 대시보드 **SQL Editor**에서 아래 파일 내용을 **순서대로** 붙여 넣고 실행합니다.
   1. `supabase/migrations/20261214000000_awards.sql`
   2. `supabase/seed.sql`
   3. `supabase/migrations/20261215000000_remove_invite_code.sql` (초대 코드 단계 제거)
3. **API 키를 확인**합니다. 대시보드 **Settings > API Keys**에서 다음 두 값을 확인합니다.
   - Project URL (`https://xxxx.supabase.co`)
   - **Publishable key** (`sb_publishable_...`, 없으면 기존 anon 키)

   **Secret key / service_role 키는 절대 사이트에 넣지 마세요.**
4. **URL Configuration**(Authentication 메뉴)을 설정합니다.
   - Site URL: `https://mgskko.github.io/b/`
   - Redirect URLs: `https://mgskko.github.io/b/`, `http://localhost:5173/`
5. [5. 카카오 로그인 설정](#5-카카오-로그인-설정)을 진행합니다.
6. **관리자를 등록**합니다. 사이트에서 본인 카카오로 한 번 로그인한 뒤 SQL Editor에서 실행합니다.
   ```sql
   -- 최근 가입자 확인 (닉네임으로 본인 찾기)
   select id, raw_user_meta_data->>'name' as name, raw_user_meta_data->>'nickname' as nickname, created_at
     from auth.users order by created_at desc limit 5;
   -- 본인 id 로 관리자 등록
   insert into public.admins (user_id) values ('여기에-본인-uuid');
   ```
7. 멤버 이름을 바꾸려면 다음을 실행합니다.
   ```sql
   update public.members set name = '새이름' where id = 3;
   ```

### `.env`(로컬) / GitHub Variables(배포)에 넣을 값

| 이름 | 값 | 비고 |
|---|---|---|
| `VITE_MOCK` | `false` | 로컬 `.env` 전용. 배포에서는 자동 |
| `VITE_SUPABASE_URL` | `https://xxxx.supabase.co` | |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | 공개돼도 되는 키 |
| `VITE_KAKAO_LOGIN` | 비워 두기(= `edge`, 기본) 또는 `supabase` | `supabase`는 이메일 동의항목이 있는 비즈 앱에서만 동작 |

로컬에서는 `.env.example`을 `.env`로 복사해서 채웁니다. `.env`는 git에 올라가지 않습니다.

## 5. 카카오 로그인 설정

### 공식 문서로 확인한 사실 (2026-12 기준)
- **Supabase 문서**: 이메일이 필요 없으면 카카오 동의항목에서 `account_email`을 빼고, Supabase Kakao provider 설정에서 **"Allow users without an email"**을 켜라고 안내합니다. 이메일 동의항목은 **비즈 앱**에서만 쓸 수 있습니다.
- **Supabase Auth 소스** (`internal/api/provider/kakao.go`): Kakao provider는 `account_email, profile_image, profile_nickname`을 **항상** 요청합니다. `signInWithOAuth`의 `scopes` 옵션은 이 기본값을 **대체하지 않고 덧붙이기만** 합니다. 그래서 `scopes` 옵션으로는 이메일 요청을 뺄 수 없습니다.
- **카카오 문서**: 앱에 설정하지 않은 동의항목을 요청하면 **KOE205 (invalid_scope)** 오류가 납니다.

실제로 A안을 시도했을 때 **KOE205가 발생**해서, 지금은 **B안(Edge Function)이 기본**입니다. A안은 비즈 앱으로 전환해 이메일 동의항목을 설정한 경우에만 쓸 수 있습니다.

### 공통: 카카오 디벨로퍼스 앱 만들기
메뉴 이름은 카카오/Supabase 공식 문서 기준입니다.

1. https://developers.kakao.com 에 로그인합니다. **앱 > 앱 만들기**에서 앱 이름(예: FC 버니즈 시상식), 회사명, 카테고리를 입력하고 저장합니다.
2. **[앱] > [플랫폼 키] > [REST API 키]**에서 REST API 키를 확인합니다. 이 키가 Client ID입니다.
3. 같은 REST API 키 편집 화면에서 **클라이언트 시크릿** 코드를 확인하고, **활성화** 상태인지 확인합니다. 이 값이 Client Secret입니다.
4. **[카카오 로그인] > [사용 설정]**에서 **상태를 ON**으로 바꿉니다. OFF면 KOE004 오류가 납니다.
5. **[카카오 로그인] > [동의항목]**에서 **닉네임(profile_nickname)**을 설정합니다.

### A안: Supabase Kakao provider (`VITE_KAKAO_LOGIN=supabase`, 비즈 앱 전용)
1. **[동의항목]**에서 **프로필 사진(profile_image)**도 **선택 동의**로 설정합니다. Supabase가 항상 요청하기 때문이고, 선택 동의라서 사용자는 거부해도 됩니다.
2. **리다이렉트 URI**를 등록합니다.
   - REST API 키 편집 화면의 **카카오 로그인 리다이렉트 URI**에 입력합니다.
   - 값은 `https://<project-ref>.supabase.co/auth/v1/callback`입니다.
   - 정확한 주소는 Supabase **Authentication > Sign In / Providers > Kakao**를 펼치면 나오는 Callback URL을 복사하세요.
3. Supabase **Authentication > Sign In / Providers > Kakao**를 설정합니다.
   - **Kakao Enabled** ON
   - Client ID = REST API 키
   - Client Secret = 클라이언트 시크릿
   - **Allow users without an email** ON
   - 저장
4. 사이트에서 카카오 로그인을 해 봅니다.
   - **성공**: 끝났습니다.
   - **`KOE205` / `invalid_scope` / "설정하지 않은 동의항목: account_email"**: 아래 둘 중 하나를 고릅니다.
     - **B안**으로 전환합니다(권장, 이메일 불필요).
     - 또는 비즈 앱으로 전환한 뒤([앱] > [일반] > 비즈니스 정보) 이메일을 **선택 동의**로 설정합니다. 카카오 문서상 일부 동의항목은 **추가 기능 신청(심사)**이 필요합니다.

### B안: Edge Function (기본, 닉네임만 요청)
사이트가 Edge Function에게서 카카오 인증 주소(`scope=profile_nickname`만 요청)를 받아 엽니다. 돌아온 인가 코드는 Edge Function `kakao-login`이 처리합니다.
- 카카오 토큰과 닉네임을 받습니다.
- Supabase 사용자를 만들고, 메일은 보내지 않는 내부 주소 `kakao-<회원번호>@kakao.invalid`를 씁니다.
- 일회용 로그인 토큰을 돌려줍니다.

1. 카카오 **리다이렉트 URI**에 사이트 주소를 **추가**합니다(정확히 일치해야 함).
   - `https://mgskko.github.io/b/`
   - `http://localhost:5173/` (로컬 테스트용)
2. Supabase **Edge Functions > Deploy a new function > Via Editor**를 엽니다.
   - 함수 이름: `kakao-login`
   - 내용: `supabase/functions/kakao-login/index.ts` 전체를 붙여 넣고 배포합니다.
   - CLI를 쓸 수 있으면 `supabase functions deploy kakao-login --no-verify-jwt`로 배포해도 됩니다.
3. 이 함수의 **JWT 검증을 끕니다**(`verify_jwt = false`). 로그인 전에 호출되는 함수이기 때문입니다.
   - 저장소의 `supabase/config.toml`에 이미 설정이 있어서 CLI로 배포하면 적용됩니다.
   - 대시보드에서 배포했다면 함수 설정 화면에서 JWT 검증 옵션을 끄세요. 대시보드 메뉴 이름은 문서에서 확인하지 못했습니다.
4. **Edge Function Secrets**(대시보드 Edge Functions > Secrets)에 다음 값을 넣습니다. 저장소에는 넣지 않습니다.
   - `KAKAO_REST_KEY` = REST API 키
   - `KAKAO_CLIENT_SECRET` = 클라이언트 시크릿
   - `ALLOWED_REDIRECTS` = `https://mgskko.github.io/b/,http://localhost:5173/`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`는 Supabase가 자동으로 넣어 주므로 따로 입력하지 않습니다.
5. Supabase **Authentication > Sign In / Providers > Email**은 **꺼 둬도** 됩니다. 함수가 관리자 API로 사용자를 만들고 일회용 토큰을 발급하므로 이메일 가입이 꺼져 있어도 로그인됩니다(실제 확인). 외부 가입을 막으려고 **Allow new users to sign up**도 꺼 두었습니다.
   - 대신 **새 사용자 가입은 끄는 것을 권장**합니다(Authentication 설정의 "Allow new users to sign up" OFF = `disable_signup`). 관리자 API로 만드는 사용자에는 영향이 없습니다. 다른 사람이 `kakao-…@kakao.invalid` 주소를 선점하는 것을 막기 위해서입니다.
   - 함수도 `app_metadata.kakao_id`가 일치하지 않으면 로그인을 거부합니다.
6. GitHub Variables에는 Supabase 주소와 publishable 키만 있으면 됩니다. REST API 키는 함수 비밀값에서 읽습니다.

> 카카오 토큰 교환에서 `KOE010 Bad client credentials`가 나오면 `KAKAO_CLIENT_SECRET` 값이 틀린 것입니다. 카카오 [앱] > [플랫폼 키] > [REST API 키]의 클라이언트 시크릿을 다시 복사해 넣으세요.

### 카카오톡 인앱 브라우저 메모
- 단톡방 링크는 카카오톡 인앱 브라우저로 열립니다. 로그인 흐름은 같은 창 안에서 이동하는 방식이라 그대로 동작하도록 만들었습니다(팝업 미사용).
- PKCE 방식이라 로그인을 **시작한 브라우저에서 끝나야** 합니다. 도중에 "다른 브라우저로 열기"를 하면 실패하니, 그 경우 그 브라우저에서 처음부터 다시 로그인하면 됩니다.
- 영상은 `playsinline`으로 화면 안에서 재생됩니다.

## 6. GitHub Pages 배포

워크플로: `.github/workflows/deploy.yml`. 기본 브랜치에 push되거나 Actions 탭에서 수동 실행하면 빌드 후 배포합니다.

**처음 한 번만** 다음을 설정합니다(GitHub 공식 문서 기준).
1. 저장소 **Settings > Pages**를 엽니다.
2. **Build and deployment > Source**를 **GitHub Actions**로 선택합니다.
3. **Actions** 탭 > **Deploy to GitHub Pages** > **Run workflow**를 누릅니다. 설정 전에 실패한 실행이 있으면 다시 실행하면 됩니다.

실제 서비스로 전환할 때는 **Settings > Secrets and variables > Actions > Variables** 탭에서 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (A안을 쓸 때만 `VITE_KAKAO_LOGIN=supabase`)를 추가하고 워크플로를 다시 실행합니다.
- publishable 키는 공개 키라서 Secrets가 아니라 Variables에 둡니다.
- `VITE_SUPABASE_URL`이 비어 있으면 자동으로 모의 모드로 배포됩니다.

## 7. 푸스카스 후보 영상 추가하기

12/27 경기 이후 실제 영상을 추가하는 순서입니다.

1. **영상 압축**: 아래 [ffmpeg 명령](#영상-압축-ffmpeg)으로 720p, 15초 안팎, 3MB 이하로 줄입니다.
2. **파일 이름**: 영문, 숫자, `-`, `_`만 씁니다. 예: `goal01.mp4`, `goal02.mp4`.
3. **저장소에 넣기**: GitHub 웹에서 `public/clips/` 폴더로 이동한 뒤 **Add file > Upload files**로 올리고 커밋합니다. Actions가 자동으로 다시 배포합니다.
4. **`public/clips/clips.json`도 같이 수정**합니다(모의 모드와 기록용).
   ```json
   { "number": 4, "file": "goal01.mp4", "scorerMemberId": 13 }
   ```
   `scorerMemberId`는 `seed.sql`의 멤버 id입니다(1 오수환 … 19 권세준).
5. **DB에 후보 등록**: 둘 중 하나로 합니다.
   - 사이트 **관리 화면 > 푸스카스 후보 > 후보 추가**에 파일명을 입력하고 득점자를 선택합니다. 번호는 자동으로 붙습니다.
   - 또는 SQL Editor에서 실행합니다.
     ```sql
     insert into public.clips (number, file, scorer_member_id) values (4, 'goal01.mp4', 13);
     ```
6. **샘플 영상 숨기기**: 관리 화면에서 `sample1~3`을 **비활성화**합니다.
7. **반드시 투표를 열기 전에** 후보를 확정하세요. 투표가 한 건이라도 들어오면 후보 활성/비활성 변경이 막힙니다(공정성).

### 영상 압축 (ffmpeg)

```bash
# 720p, 15초로 자르기(시작 지점 -ss 조정), 약 3MB 이하 목표, 웹 재생 최적화
ffmpeg -ss 00:00:05 -i 원본.mp4 -t 15 \
  -vf "scale=-2:720,fps=30" \
  -c:v libx264 -preset slow -crf 28 -maxrate 1500k -bufsize 3000k -pix_fmt yuv420p \
  -c:a aac -b:a 96k -ac 2 \
  -movflags +faststart goal01.mp4
```
- 3MB를 넘으면 `-crf`를 30~32로 올리거나 `-maxrate`를 `1200k`로 낮춥니다.
- 세로 영상은 `scale=-2:720` 대신 `scale=720:-2`를 씁니다.
- 소리가 필요 없으면 `-c:a aac -b:a 96k -ac 2` 대신 `-an`을 씁니다(용량 감소).
- 결과 크기 확인: `ls -lh goal01.mp4`

## 8. 테스트

### SQL 규칙 테스트 (로컬 Postgres 15+)
```bash
PGHOST=localhost PGUSER=postgres ./supabase/tests/run.sh
```
임시 DB를 만들고 다음 순서로 실행합니다.
1. Supabase 흉내 스텁
2. 마이그레이션
3. 시드
4. 테스트 59개

검증 항목은 비로그인 투표, 멤버 미연결, 본인 선택, 중복 선택, 중복 투표, 마감 후 제출, 닫힌 투표, 관리자 권한, 테이블 직접 접근 차단, 결과 비공개, 동점 판정(1위표 → 2위표), 익명성 구조입니다. **실제 Supabase 프로젝트에는 실행하지 마세요.**

### 타입 검사 / 빌드
```bash
npm run build
```

## 9. 시상식 당일 운영 순서

1. **투표 전**: 후보 영상을 확정하고, 관리 화면에서 마감 시각을 설정한 뒤 **투표 열기** ON.
2. 단톡방에 **사이트 주소**를 공유합니다.
3. 관리 화면 **참여 현황**에서 아직 안 한 사람을 확인하고 독려합니다.
4. 마감되면 **투표 열기** OFF. 마감 시각이 지나면 자동으로도 막힙니다.
5. 시상식에서 **결과 공개** ON → 결과 화면에서 **발표 시작**을 누릅니다. 푸스카스 → 발롱도르 3위 → 2위 → 1위 순서로 발표합니다.

이름을 잘못 고른 멤버가 있으면 **관리 화면 > 멤버 연결 > 해제** 후 다시 고르게 합니다. 이미 투표한 멤버는 해제할 수 없습니다.

## 10. 영어 버전과 선수 스탯

### 한/EN 전환
- 화면 오른쪽 위 **한 / EN** 버튼으로 바꿉니다. 선택은 브라우저에 저장되고, 처음에는 휴대폰 언어를 따라갑니다.
- 번역은 `src/lib/i18n.tsx`의 사전에 있습니다(라이브러리 없이 직접 구현). 서버 오류 메시지도 영어로 바꿔 보여 줍니다.
- 영어 모드에서는 이름이 영문(큰 글씨) + 한글(작은 글씨)로 나옵니다. 영문 이름은 `public/data/roster.json`의 `nameEn`입니다.
- 관리 화면(`/admin`)은 한국어만 지원합니다.

### 스탯 업데이트 (12/27 경기 이후)
- 발롱도르 후보 카드와 결과 화면의 스탯(경기·골·도움·👑·평점)은 `public/data/roster.json`에서 읽습니다. DB와는 무관해서 투표 중에 바꿔도 됩니다.
- GitHub 웹에서 이 파일을 열고 연필 아이콘으로 숫자와 `updatedAt`을 고친 뒤 커밋하면 자동 배포됩니다.
- `id`는 `seed.sql`의 멤버 id와 같아야 합니다. 이름 자체를 바꾸려면 DB의 `members`도 같이 고쳐야 합니다.

### 글꼴
- 시상식 느낌의 세리프 글꼴(Cormorant Garamond, Noto Serif KR)을 Google Fonts에서 불러옵니다(`index.html`). npm 패키지를 추가하지 않았고, 글꼴을 못 받으면 기본 글꼴로 표시됩니다.

## 11. 부문 3개와 특별 규칙

| 부문 | 후보 | 투표 |
|---|---|---|
| 올해의 푸스카스상 | 골 영상 | 보통 1표. **서현석은 3표**(같은 영상에 몰아줘도 됨) |
| 올해의 골든보이 | 올해 영입: 박동우, 아이삭, 임정민, 권세준, 김형주, 손창민, 허제욱 | 본인 제외 1·2·3위(3·2·1점) |
| 올해의 발롱도르 | 선수 19명(**서현석 제외**) | 본인 제외 1·2·3위(3·2·1점) |

- 서현석은 이름을 골라 로그인할 수 있고, 발롱도르·골든보이 투표도 합니다. 후보로는 나오지 않습니다.
- 규칙은 서버(`submit_vote`)가 검증합니다. 표 수, 후보 여부, 본인 제외, 중복 금지를 화면과 무관하게 막습니다.
- 설정 값은 `members` 테이블의 `ballon_eligible`, `golden_boy`, `puskas_votes` 컬럼입니다(`20261217000000_golden_boy_and_special_voter.sql`). 명단을 바꾸려면 SQL Editor에서 수정합니다.
  ```sql
  update public.members set golden_boy = true where id = 5;      -- 골든보이 후보 추가
  update public.members set puskas_votes = 3 where id = 20;      -- 푸스카스 표 수
  ```
- **익명성**: 푸스카스 표는 `puskas_votes` 테이블에 영상 id만 따로 저장합니다. 투표자·투표지(`ballots`)와 연결 정보가 없어서 3표를 가진 사람의 투표지가 구별되지 않습니다.
- 결과 발표 순서: 푸스카스 → 골든보이 3·2·1위 → 발롱도르 3·2·1위.

