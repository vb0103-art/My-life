# MY LIFE · 공동 운영 / Cloudflare 이전 준비

이 브랜치는 기존 MY LIFE의 화면과 기능을 Cloudflare Workers + D1 + Access로 이전하기 위한 **준비본**입니다. 기존 ChatGPT Sites는 실제 사용 중이며, 이 브랜치는 Cloudflare 계정과 DB가 연결되기 전까지 실서비스가 아닙니다.

## 한 번만 설정 (운영자)

1. `wrangler.jsonc`는 D1 ID를 지정하지 않습니다. Wrangler 4.45 이상이 첫 배포에서 D1 `DB` 바인딩 리소스를 자동 생성/연결하고 이후 배포는 같은 DB를 사용합니다. 배포 계정에 D1 생성/사용 권한이 필요합니다. API 토큰, 실제 이메일, 생활 기록, 비공개 데이터는 GitHub에 넣지 않습니다.
2. Workers 프로젝트 `mylife-couple`을 GitHub의 `vb0103-art/My-life` 저장소와 연결합니다. 운영 브랜치는 **cloudflare**, 루트는 저장소 루트, 빌드 명령은 `npm run build` (또는 `npm test`), 배포 명령은 `npm run deploy`로 지정합니다. 배포 명령이 Worker 배포 및 안전한 DB 마이그레이션을 연속 실행합니다. Node 24 사용을 권장합니다. 비운영 브랜치 미리보기 빌드/배포는 끄고, 운영 DB에 미리보기를 연결하지 않습니다.
3. Worker URL을 Cloudflare Access로 보호합니다. 두 사람의 실제 로그인 이메일만 Allow 정책에 등록합니다 (공개/Everyone 정책 금지). Worker 설정의 환경 변수/시크릿으로 `ACCESS_TEAM_DOMAIN` (예: team.cloudflareaccess.com, https 제외), `ACCESS_AUDIENCE` (Access 애플리케이션의 AUD), `ALLOWED_EMAILS` (실제 두 주소를 쉼표로 구분)를 설정합니다. 저장소에 값 공개 금지. Access 로그인과 별도로 Worker가 JWT 서명/발급자/대상/만료/두 이메일을 검증하며, 무설정 상태에서는 접근이 막힙니다.
4. 첫 배포가 끝난 뒤 Worker에 `DB` 바인딩이 실제로 연결됐는지 확인하고 D1 migration 성공 여부를 확인합니다. 기존 DB 데이터는 건드리지 않습니다. 기존 배포 설정이 `npx wrangler deploy`만 실행하도록 되어 있었다면 `npm run deploy`로 변경하고 다시 배포합니다. 실제 생성된 DB 이름과 ID는 대시보드에서 확인합니다.
5. 기존 사이트의 두 계정에서 최신 서버 기록을 확인하고 편집을 잠시 멈춥니다. 운영 Worker의 `/migrate.html`을 열면, 두 사람 중 로그인한 사용자가 기존 앱의 최신 `mylife-backup.json`과 비공개로 전달받은 원본 설정 파일을 선택하여 한 번만 이전할 수 있습니다. 기존 DB에 기록이 있다면 이 기능은 실행을 거부합니다. 업로드 파일들을 공개 GitHub에 첨부하거나 이슈에 올리지 않습니다. CLI로 진행할 때는 다음 방법을 사용합니다. 기존 앱 홈의 "백업 내보내기"로 최신 동기화된 백업을 얻습니다. 기존 비공개 사이트 소스 체크아웃과 백업은 공개 저장소 밖에 유지합니다. 아래 스크립트는 기존 비공개 소스의 실제 설정과 여행 원본까지 포함해 새 DB의 최초 초기화용 SQL을 생성합니다. SQL은 절대 커밋하지 않습니다.

   ```sh
   node scripts/prepare-private-import.mjs /private/mylife-backup.json /private/site-checkout /private/mylife.private.sql
   npx wrangler d1 execute DB --remote --file=/private/mylife.private.sql
   ```

   새 DB가 비어 있을 때 딱 한 번 실행합니다. 중간 실패 시 원인 확인 전 재시도나 교체를 하지 않습니다. 백업과 SQL은 안전한 비공개 위치에 보관합니다.
6. 두 계정으로 Access 로그인, 기존 결혼 계약·금액·일정·여행·월급 기록 일치 여부, 한 계정 수정 → 다른 계정 갱신, 충돌 처리, 비인가 계정 거부, 직접 API/여행 원본 요청 거부를 확인합니다. 정상 확인 후에만 새 URL을 공유하고 이전 사이트의 편집을 중단합니다.

## 두 사람이 GPT로 관리하는 방법 (연결 완료 후)

각자 자신의 GitHub 계정과 ChatGPT/Codex를 연결합니다. 저장소 `vb0103-art/My-life`의 **cloudflare** 브랜치를 명시해 변경을 요청합니다. 먼저 변경 브랜치 → 테스트 → PR → 운영 브랜치 병합으로 진행합니다. Cloudflare가 운영 브랜치 변경을 감지해 배포합니다. PR 또는 커밋을 만들기만 했으면 배포된 것으로 말하지 말고 실제 Workers Builds 배포 성공 여부를 확인합니다.

개인 일정·비용처럼 사적인 데이터는 공유 앱에서 직접 수정합니다. 공개 GitHub 저장소에는 개인 일정, 세부 여행 동선, 계약 정보, 연락처, 로그인 정보 등 민감한 데이터를 입력하지 않습니다. 기존 GitHub 일정 수신함 및 앱의 GitHub 이슈 자동 수집 기능은 비활성화했습니다. 일정은 로그인된 공동 앱에서만 등록·수정합니다.

## 확인

`npm test`는 실제 JWT 서명 검증, 비인가 접근, 새 DB 초기화 차단, 두 계정의 공동 읽기/쓰기 및 버전 충돌을 가상 데이터로 검사합니다. 실제 Cloudflare 배포·로그인·DB 이관 검증은 계정 연결 후 수행해야 합니다. 새 호스트의 서비스 워커 오프라인 캐시는 개인정보 보호를 위해 사용하지 않습니다.
