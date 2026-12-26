# MY LIFE 공동 개발 지침
- 이 작업의 기준 브랜치는 `shared-ui` (main 아님).
- 먼저 사용자가 요청한 화면 또는 기능을 읽고 변경용 브랜치에서 수정한다. 기존 기능 및 데이터 구조를 보존한다.
- 수정 가능 파일: assets/index.html, assets/app.js, assets/planner.js, assets/planner.css, assets/wedding.js, assets/ui.css, assets/schedule-import.js, assets/manifest.webmanifest, assets/icon.svg.
- 실제 DB 접근·인증·네트워크 동기화는 비공개 사이트가 담당한다. assets/cloud-sync.js와 private-config.js는 demo 전용이므로 수정해서 실제 앱에 반영하려 하지 않는다. 데이터나 개인정보, 계약 내역 및 비밀 토큰을 소스에 넣지 않는다.
- 한국어, 모바일 우선, 라이트 모드를 유지한다. 임의로 실사용 DB 데이터를 수정하지 않는다.
- 검증 후 shared-ui를 대상으로 PR을 연다. 실제 배포 권한은 소유자에게 있다. “PR 생성 완료, 소유자 검토 및 배포 대기”로 정확히 안내하고 PR URL을 제공한다. 배포했다고 허위 안내하지 않는다.
