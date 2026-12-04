# 트립볼트 · 여행 추억 보관함 (MVP)

여행에서 찍은 사진·동영상을 보관하고, **여행 장소 메뉴**와 **대략적인 시기 검색**으로 추억을 바로 꺼내 보는 PWA.
서버가 없고, 사진·동영상·메모는 전부 이 기기의 **IndexedDB** 에만 저장됩니다.

- 라이브: https://tyche0813-svg.github.io/ai-office-dashboard/travel-memory/
- 폰에서 열고 브라우저 메뉴 → **홈 화면에 추가** 하면 앱처럼 설치됩니다.

## 구현된 기능

| 기능 | 설명 |
| --- | --- |
| 여행 장소 메뉴 | `전체` · `제주도` · `도쿄` · `강릉` · `부산` 기본 탭 + `+ 추가` 로 직접 생성 |
| 대략 시기 검색 | `2025년 여름`, `작년 가을`, `2024년 10월`, `2025.07`, `이번 봄`, `겨울`, `3월`, `최근 3개월`, `3년 전` … |
| 함께 검색 | 남은 낱말은 장소명·메모·파일명 키워드로 동시에 걸립니다 (`작년 가을 도쿄`) |
| 업로드 | 다중 선택 / 드래그 앤 드롭, 사진·동영상 |
| EXIF | 순수 JS JPEG 파서로 `DateTimeOriginal` · GPS · 카메라 추출 (외부 라이브러리·CDN 없음). 없으면 파일 `lastModified` 사용 |
| 장소 추천 | GPS 좌표를 국내·일본 주요 여행지 중심점과 비교해 장소를 자동 추천 |
| 저장 | IndexedDB (`items` / `blobs` / `trips` / `meta`) — localStorage 5MB 제한 없음 |
| 상세 | 사진 라이트박스(크게 보기·촬영일·장소·메모 수정·삭제), 동영상 인라인 재생 |
| 샘플 | Canvas 로 그린 감성 여행 사진 8장(제주 여름·도쿄 가을·강릉 봄·부산 겨울). 숨기기/되돌리기 가능 |
| PWA | `manifest.json` + `sw.js`(상대 경로 `./` 기준) + 아이콘. 오프라인에서도 앱 껍데기 실행 |
| Drive 준비 | `drive.file` 스코프 OAuth 구조. Client ID 만 넣으면 `TripVault` 폴더에만 백업 |

## Google Drive 백업 켜는 법 (선택)

1. https://console.cloud.google.com → 프로젝트 선택 → **API 및 서비스 → 라이브러리** 에서 **Google Drive API** 사용 설정
2. **사용자 인증 정보 → OAuth 클라이언트 ID 만들기 → 웹 애플리케이션**
3. **승인된 JavaScript 출처** 에 아래를 추가
   - `https://tyche0813-svg.github.io`
4. 앱의 ⚙️ 설정 → Google Drive 백업에 클라이언트 ID(`….apps.googleusercontent.com`)를 붙여넣고 **저장** → **드라이브 연결**
5. 이후 **지금 백업** 을 누르면 아직 안 올린 추억만 `TripVault` 폴더로 올라갑니다.

`drive.file` 스코프라서 **이 앱이 만들었거나 사용자가 직접 고른 파일에만** 접근합니다. 드라이브의 다른 파일은 목록도 읽지 못합니다.
Client ID 를 넣지 않으면 앱은 로컬 체험 모드로 100% 동작합니다.

## 파일 구성

```
travel-memory/
├── index.html          화면 뼈대(검색·장소 메뉴·모달)
├── css/app.css         모바일 우선(390×844) + 데스크톱 그리드
├── js/exif.js          JPEG EXIF 파서 (DateTimeOriginal·GPS·카메라)
├── js/db.js            IndexedDB 래퍼
├── js/datesearch.js    "2025년 여름" 류 자연어 시기 파서
├── js/samples.js       Canvas 샘플 여행 사진 8장 생성
├── js/drive.js         Google Drive(drive.file) 업로드·백업
├── js/app.js           화면 로직
├── manifest.json  sw.js  icons/
└── README.md
```

## 계절 정의

봄 3~5월 · 여름 6~8월 · 가을 9~11월 · 겨울 12~2월.
`2024년 겨울` 은 2024년 12월 ~ 2025년 2월로 해석합니다. 연도 없이 `겨울` 이라고 쓰면 모든 해의 12·1·2월을 찾습니다.
