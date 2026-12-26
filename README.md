# MY LIFE 공동 개발
이 브랜치의 화면 코드는 실제 비공개 MY LIFE 앱과 연결되는 공동 개발 원본입니다. 기존 main/GitHub Pages 앱은 별도이며, 수정 대상은 `shared-ui`입니다.

## 두 사람의 ChatGPT 사용법
1. GitHub `vb0103-art/My-life`에 연결합니다.
2. `shared-ui` 브랜치에서 변경용 브랜치를 생성합니다.
3. `assets/`의 화면 코드만 수정하고 `shared-ui`를 대상으로 Pull Request를 생성합니다.
4. PR 링크를 소유자에게 전달합니다. 소유자가 변경 내용을 확인한 후 자신의 ChatGPT에 “MY LIFE shared-ui PR #번호 검토하고 공동 앱에 배포해 줘”라고 요청합니다.
5. 비공개 앱에 성공적으로 재배포됐다는 확인이 나올 때만 완료입니다. GitHub 커밋/병합 자체는 실제 앱 배포가 아닙니다.

실제 앱: https://mylife-private-sync.vinousredwood32.chatgpt.site

## 수정할 수 있는 화면 코드
- `assets/index.html`, `app.js`: 홈, 여행, 투자, 월급, 전체 앱
- `assets/planner.js`, `planner.css`, `schedule-import.js`: 일정 및 홈 카드
- `assets/wedding.js`: 결혼 비용, 잔금 현황
- `assets/ui.css`, `manifest.webmanifest`, `icon.svg`: 공통 디자인 및 앱 아이콘

`private-config.js`와 `cloud-sync.js`는 로컬 미리보기용 모형이며 실제 비공개 앱에 복사하지 않습니다. DB, 인증, 권한, 실제 개인정보, 계약, 여행 데이터, 비공개 자산, 비공개 설정은 GitHub에 올리지 마세요. 이 저장소는 공개입니다.

개발 미리보기: 저장소를 내려받아 `assets`를 정적 HTTP 서버로 열면 예시 데이터로 화면을 볼 수 있습니다. 실제 데이터와 동기화되지 않습니다. 단순 일정/비용 변경은 개발 코드에 하드코딩하지 말고 비공개 앱에 등록하세요.
