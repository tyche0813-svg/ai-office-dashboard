# 🏠 우리 집 스마트 홈 · 가족 실시간 대화방

가족 구성원 카드, 개인 코너(메모·체크리스트), 아빠 AI 사무실, 사진·위치·텍스트 대화를
한 화면에서 쓰는 **모바일 반응형 PWA**입니다. 설치나 서버 없이 파일만 열어도 바로 동작하고,
원하면 Firebase 또는 Supabase를 붙여 가족 스마트폰끼리 실시간으로 맞출 수 있습니다.

---

## 1. 바로 실행하기

### 방법 A. 파일로 열기 (가장 빠름)
`index.html`을 더블클릭하면 끝입니다. 로컬 모드로 바로 사용할 수 있습니다.
> `file://`에서는 알림 권한·홈 화면 설치·서비스 워커가 제한됩니다. 아래 방법 B를 권장합니다.

### 방법 B. 내 컴퓨터에서 서버로 띄우기
이 폴더에서 터미널을 열고:

```bash
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000` 접속. 같은 Wi-Fi의 가족 폰에서는
`http://내PC의IP:8000` 으로도 열립니다. (PC 방화벽에서 8000 포트 허용 필요)

### 방법 C. 인터넷에 배포 (가족 폰에서 사용 · 추천)
→ 아래 **4. 5분 배포 가이드** 참고. HTTPS 주소가 생기면 홈 화면에 앱처럼 설치할 수 있습니다.

---

## 2. 무엇이 들어 있나

### 상단 바
- **🏠 가족 홈 / 💼 아빠 AI 사무실** 탭 전환
- **🔔 알람 켜기** — 브라우저 알림 권한을 요청하고, 다른 가족의 새 메시지를 알림으로 받습니다.
  (탭을 보고 있지 않을 때만 알림이 뜹니다.)
- **실시간 동기화 중** 배지 + **⚙️** 동기화 설정
  - **로컬 모드**(기본): 이 기기의 브라우저 저장소에만 저장. 같은 브라우저의 여러 탭끼리는 즉시 공유.
  - **Firebase Realtime Database**: 주소(URL) 하나만 넣으면 가족 폰끼리 3초마다 자동 동기화.
  - **Supabase**: 프로젝트 URL + anon key로 같은 방식 동기화.

### 가족 홈 대시보드
- 기본 카드 **아빠 · 엄마 · 아이** + **＋ 구성원 추가** 카드
- 각 카드의 **⚙️** 로 이름, 역할 배지, 배지 색, 설명, 아바타(사진/이모지/URL), 연결 링크를 수정·삭제
- 카드 클릭 시
  - **아빠**: `아빠 AI 사무실` 탭으로 이동
  - **엄마 / 아이 등**: 개인 코너 모달(아이디어 메모 + 체크리스트)이 열리고 자동 저장·동기화
  - **연결 링크가 있는 구성원**: 카드 버튼이 `링크 열기`로 바뀌어 새 창에서 링크(예: 구글 패밀리 링크)를 엽니다.
- 구성원을 추가하면 대화방의 `말하는 사람` 칩에도 바로 나타납니다.

### 우리 집 실시간 가족 대화방
- **말하는 사람** 칩으로 지금 보내는 사람을 선택 (가족마다 자기 폰에서 자기 이름을 고르면 됩니다)
- 내 화자 → 오른쪽 **파란 말풍선**, 다른 가족 → 왼쪽 **흰 말풍선**, 날짜·시각(`12/01 08:39`) 표시
- **📷 사진**: 선택한 사진을 최대 1000px·JPEG로 자동 축소해 전송 (전송량·저장 공간 절약)
- **📍 현재 위치**: 브라우저 위치 권한으로 좌표를 받아 구글 지도 링크 메시지로 전송
- **3초 자동 동기화**: 앱이 열려 있는 동안 3초마다 새 내용을 확인합니다.

### 아빠 AI 사무실
- **📋 오늘의 한 줄 요약** 보드 (자동 저장)
- **📢 가족 공지** · **✅ 할 일** 목록 (추가 / 완료 체크 / 삭제)
- **📝 메모장** (자동 저장)
- 모든 내용이 가족 홈과 같은 저장소에 보관되어 가족 기기와 동기화됩니다.

### PWA
- `manifest.json`, `sw.js`, 아이콘 포함 → Android Chrome / iPhone Safari에서 **홈 화면에 추가** 가능
- 한 번 열면 앱 껍데기(HTML/CSS/JS/이미지)는 오프라인에서도 뜹니다.
  (대화 내용은 열 때마다 동기화)

---

## 3. 5분 Firebase Realtime Database 연결 가이드

> Firebase Spark(무료) 요금제로 충분합니다. (동시 접속 100, 저장 1GB, 전송 10GB/월)

1. <https://console.firebase.google.com> 접속 → **프로젝트 추가**
   - 이름 예: `family-home` → Google Analytics는 꺼도 됩니다.
2. 왼쪽 메뉴 **빌드 → Realtime Database → 데이터베이스 만들기**
   - 위치: `asia-southeast1` 정도면 충분
   - 보안 규칙: **테스트 모드로 시작** 선택
3. 데이터 탭 상단의 URL을 복사합니다.
   - 예: `https://family-home-1a2b3-default-rtdb.asia-southeast1.firebasedatabase.app`
   - (끝에 `/`는 빼고 복사해도 됩니다.)
4. 앱에서 **⚙️ → Firebase Realtime Database → URL 붙여넣기 → 연결 테스트 → 저장하고 연결**
   - `✓ 연결 성공` 이 뜨면 끝. 이제 가족 폰에서도 같은 주소를 입력하면 서로의 카드·메모·대화가 3초마다 맞춰집니다.
5. **보안 규칙 설정 (권장)**
   데이터 탭 → **규칙** 탭에서 아래로 바꿉니다.

   ```json
   {
     "rules": {
       ".read": true,
       ".write": true
     }
   }
   ```

   테스트 모드는 30일 뒤 자동으로 막힙니다. 위 규칙은 URL을 아는 사람이면 읽고 쓸 수 있으므로,
   **URL 끝에 추측하기 어려운 경로를 붙여** 쓰는 것을 권합니다. 예:

   ```
   https://family-home-1a2b3-default-rtdb.asia-southeast1.firebasedatabase.app/family-7f3k9q
   ```

   이 경우 실제 데이터는 `/family-7f3k9q/state.json` 에 저장되어 주소를 모르면 접근이 어렵습니다.
   (앱의 URL 입력란에 경로까지 포함해 넣으면 됩니다.)

> ⚠️ Firebase 보안 규칙은 "로그인 없이 이 앱만 쓰는" 가족용으로 단순화한 예시입니다.
> 더 엄격하게 하려면 Firebase Authentication을 붙이고 규칙에 `auth != null` 조건을 추가하세요.

---

## 3-1. (대안) Supabase 연결 가이드

1. <https://supabase.com> 가입 → **New project** (Region: `Northeast Asia (Seoul)` 권장)
2. 왼쪽 **SQL Editor** → 아래 SQL 실행

   ```sql
   create table if not exists public.home_state (
     id text primary key,
     data jsonb not null default '{}'::jsonb,
     updated_at timestamptz not null default now()
   );

   alter table public.home_state enable row level security;

   drop policy if exists "family read write" on public.home_state;
   create policy "family read write" on public.home_state
     for all to anon
     using (true)
     with check (true);

   insert into public.home_state (id, data)
   values ('main', '{}'::jsonb)
   on conflict (id) do nothing;
   ```

3. **Project Settings → API** 에서
   - `Project URL` (예: `https://abcdefgh.supabase.co`)
   - `anon public` 키
   를 복사
4. 앱 **⚙️ → Supabase → 두 값 입력 → 연결 테스트 → 저장하고 연결**

> `anon` 키는 공개되어도 되는 키입니다. 위 정책은 `home_state` 표 하나만 익명 읽기/쓰기를 허용합니다.
> 가족 외 접근을 막으려면 Supabase Auth를 붙이는 것이 정석입니다.

---

## 4. 5분 배포 가이드

### GitHub Pages (무료 · HTTPS)
1. <https://github.com/new> 에서 새 저장소 생성 (Public)
2. 이 폴더의 파일 전체를 업로드 (`Add file → Upload files`)
   - `index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, `README.md`, `assets/`, `icons/`
3. 저장소 **Settings → Pages**
   - Source: `Deploy from a branch` → Branch: `main` / `/(root)` → **Save**
4. 1~2분 뒤 `https://아이디.github.io/저장소이름/` 접속 → 완료

### Vercel (무료 · HTTPS)
- <https://vercel.com/new> 에서 이 폴더를 드래그하거나,
  터미널에서 `npx vercel` 실행 후 안내대로 배포
- Framework Preset은 **Other**, Build Command는 비워 두면 됩니다.

### Netlify Drop
- <https://app.netlify.com/drop> 에 폴더를 끌어다 놓으면 끝.

배포 후 주소를 가족 단톡방에 공유하고, 각자 폰에서 **홈 화면에 추가**하면 앱처럼 실행됩니다.
- Android Chrome: 주소창 오른쪽 `⋮` → **홈 화면에 추가**
- iPhone Safari: 공유 버튼 → **홈 화면에 추가**

> PWA 설치와 서비스 워커는 **HTTPS 또는 localhost**에서만 동작합니다.
> GitHub Pages / Vercel / Netlify 모두 HTTPS라 바로 됩니다.

---

## 5. 사용 팁

- **가족마다 자기 이름을 `말하는 사람`에서 고르세요.** 같은 기기에서 여러 사람이 테스트할 때도 칩만 바꾸면 됩니다.
- **사진은 자동으로 줄여서** 저장합니다(최대 1000px, 장당 약 100~180KB). 브라우저 저장 공간은 보통 5MB이므로
  사진이 아주 많아지면 오래된 대화(최근 300개까지만 보관)가 정리됩니다.
- **로컬 모드는 그 브라우저에만** 저장됩니다. 브라우저 데이터를 지우면 사라집니다.
- **위치 공유**는 HTTPS에서만 동작합니다(브라우저 보안 정책). 권한을 거부하면 토스트로 안내합니다.
- **알람**은 탭이 숨겨져 있을 때만 뜹니다. iPhone은 iOS 16.4 이상 + 홈 화면에 추가한 상태에서 가장 안정적입니다.
- 카드의 **⚙️**에서 이름을 바꾸면 대화방 이름표(`아빠`, `엄마` 등)는 이미 보낸 메시지에는 소급 적용되지 않습니다.

---

## 6. 파일 구조

```
family-smart-home/
├── index.html          # 화면 구조(대시보드·AI 사무실·모달)
├── styles.css          # 색감·레이아웃·애니메이션
├── app.js              # 상태·동기화·채팅·메모 로직
├── manifest.json       # PWA 매니페스트
├── sw.js               # 서비스 워커(오프라인 캐시)
├── icons/
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-maskable-512.png
│   └── apple-touch-icon.png
├── assets/
│   ├── dad.png         # 아빠 아바타
│   ├── mom.png         # 엄마 아바타
│   └── kid.png         # 아이 아바타
└── README.md
```

---

## 7. 문제 해결

| 증상 | 확인할 것 |
| --- | --- |
| `동기화 오류` 배지 | ⚙️에서 URL/키 확인 → **연결 테스트**. Firebase는 규칙 `.read/.write`, Supabase는 `home_state` 표와 RLS 정책 확인 |
| Firebase `401/403` | 데이터베이스 규칙이 `false`이거나 테스트 모드가 만료됨 → 규칙 수정 |
| Supabase `404` | README 3-1의 SQL을 실행해 `home_state` 표 생성 |
| 알람이 안 와요 | 브라우저 사이트 설정에서 알림 허용, iPhone은 홈 화면 앱에서 실행 |
| 위치가 안 돼요 | HTTPS 접속인지, 위치 권한을 허용했는지 확인 |
| 사진 전송 실패 | 15MB 이하 이미지인지 확인. 브라우저 저장 공간(약 5MB)이 부족하면 오래된 대화를 정리해야 합니다 |
| 카드가 안 보여요 | ⚙️에서 다른 사람이 삭제했을 수 있음 → **＋ 구성원 추가**로 복구 |
| 수정 내용이 안 보여요 | 로컬 모드는 다른 기기와 공유되지 않습니다. Firebase/Supabase 연결 필요 |

---

## 8. 데이터·개인정보 주의

- 대화·사진·메모는 **선택한 저장소**(이 기기 localStorage / 내 Firebase / 내 Supabase)에만 저장됩니다.
  이 앱은 별도 회사 서버로 아무것도 보내지 않습니다.
- Firebase/Supabase를 연결하면 그 프로젝트의 접근 권한을 가진 사람은 데이터를 볼 수 있습니다.
  가족 외에는 URL·키를 공유하지 마세요.
- 사진은 전송 전에 브라우저에서 축소되며, 원본 파일은 업로드되지 않습니다.
- 민감한 정보(주민등록번호, 비밀번호, 카드번호 등)는 대화방에 올리지 마세요.

---

즐거운 우리 집 스마트 홈 되세요! 🏡
