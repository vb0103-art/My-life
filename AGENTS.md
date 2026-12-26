# MY LIFE 공동 관리
- 공동 앱은 https://mylife-couple.vb0103.workers.dev 에서 운영 중이다. 소유자가 DB 이전 및 기존 데이터 표시를 확인했다. 데이터 이전을 다시 실행하거나 운영 DB를 초기화하지 않는다.
- Cloudflare 운영 브랜치는 `cloudflare`; 기존 main과 shared-ui는 다른 배포/개발 경로이므로 수정하지 않는다.
- 사용자 요청에 필요한 변경만 브랜치에서 개발하고 기존 기능, 한국어 모바일 라이트 UI, 데이터 스키마를 보존한다.
- 실제 개인 데이터는 Access로 보호된 D1에만 있다. 이메일, 키, 비공개 설정·여행 정보, 계약, 백업 및 SQL을 공개 GitHub에 넣지 않는다.
- 인증은 서명된 Access JWT로만 검증한다. 인증 우회, CORS 완화, allowlist 공개, 데이터 미이전 상태의 빈 데이터 초기화를 금지한다.
- `npm test`와 변경 기능 검증을 거쳐 cloudflare 대상으로 PR을 만든다. 운영 브랜치 병합 이후 Cloudflare 배포 상태를 확인하고 실제 성공 전에는 완료됐다고 주장하지 않는다.
- 두 계정 모두 자기 ChatGPT/GitHub 계정으로 개발한다. 로그인 공유 불필요.
