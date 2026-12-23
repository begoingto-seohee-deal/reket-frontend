<p align="center">
  <img src="src/assets/images/chacha-duo.png" alt="RE:KET 캐릭터 차차" width="240" />
</p>

# RE:KET Frontend

> 취소표 못 잡으셨나요? 걱정 마세요, RE:KET이 있잖아요!

**한정 수량 상품을 선착순으로 판매하고, 취소된 재고는 먼저 기다린 사람에게 배정하는 서비스의 프론트엔드입니다.** 구매자 화면과 판매자 센터를 함께 제공합니다.

- 팀: 서희의 담판예정일
- 서비스: https://reket.click
- 백엔드: [reket-backend](https://github.com/begoingto-seohee-deal/reket-backend)

| 구분        | 기술                                               |
| ----------- | -------------------------------------------------- |
| 화면        | Vue 3(Composition API), Vue Router, Pinia, Vite    |
| 통신        | Axios, SSE(`@microsoft/fetch-event-source`)        |
| 날짜·아이콘 | Day.js, Lucide                                     |
| 검사·테스트 | oxlint, ESLint, Prettier, Vitest                   |
| 배포        | Docker(Nginx), GitHub Actions, GHCR, AWS Lightsail |

![RE:KET 메인 화면](docs/images/main.png)

캐릭터 **차차**는 **차**례대로, **차**근차근 배정한다는 뜻입니다. 한글 '차차'를 흉내 낸 모양이라 나란히 서면 이름이 됩니다.

## 주요 화면

| 이벤트 상세                                               | 접속 대기열                                               |
| --------------------------------------------------------- | --------------------------------------------------------- |
| ![이벤트 상세 화면](docs/images/event-detail.png)         | ![접속 대기열 화면](docs/images/admission-queue.png)      |
| **배정 내역과 대기 신청**                                 | **판매자 이벤트 관리**                                    |
| ![배정 내역과 대기 신청 화면](docs/images/allocation.png) | ![판매자 이벤트 관리 화면](docs/images/seller-events.png) |

화면의 상품, 주문, 회원 정보는 모두 예시 데이터입니다.

### 차차에게 맡기기: AI 소개글

판매자가 제목과 키워드, 말투를 고르면 차차가 AI로 이벤트 소개글 초안을 써 줍니다. 초안은 판매자가 확인하고 고쳐서 저장해야 구매자에게 보입니다. AI를 쓸 수 없을 때도 이벤트는 그대로 등록하고 수정할 수 있습니다.

![AI로 이벤트 소개글 초안을 만든 화면](docs/images/ai-description.png)

### 차차에게 물어보기: AI 판매 분석

판매자가 "다음 판매 때 뭘 바꾸면 좋을까?"처럼 물으면 차차가 상품별 재고, 판매, 취소, 대기 데이터를 보고 채팅창에서 결론, 근거, 해볼 일로 짧게 답합니다. 판매율과 금액은 서버가 계산하고 AI는 설명만 합니다. 구매자 정보는 AI에 보내지 않습니다.

![판매 데이터를 보고 AI가 답한 화면](docs/images/ai-analysis.png)

| 영역   | 화면                           | 할 수 있는 일                                                                       |
| ------ | ------------------------------ | ----------------------------------------------------------------------------------- |
| 구매자 | 메인 `/`                       | 이벤트 검색, 판매 상태·카테고리로 찾기, 다음 오픈까지 남은 시간                     |
| 구매자 | 이벤트 상세 `/events/:eventId` | 여러 상품을 한 번에 구매, 접속 대기열, 품절 상품 대기 신청                          |
| 구매자 | 주문 `/orders/:orderId`        | 10분 안에 구매 확정, 확보하지 못한 수량 확인, 주문 취소                             |
| 구매자 | 마이페이지 `/mypage`           | 주문·대기 순번·배정 내역 확인, 배정 상품을 3시간 안에 확정·거절                     |
| 구매자 | 상점 상세 `/stores/:storeId`   | 상점 정보와 그 상점의 이벤트 보기                                                   |
| 판매자 | 상점 관리 `/seller`            | 상점 등록·수정·삭제                                                                 |
| 판매자 | 이벤트 관리 `/seller/events`   | 이벤트와 상품 등록·수정·삭제, 상품별 재고와 주문 현황, AI 소개글 초안, AI 판매 분석 |
| 공통   | 로그인·회원가입, 상단 알림     | 실시간 배정 알림, 읽음 처리                                                         |

판매자 계정은 따로 없습니다. 로그인한 사용자는 누구나 상점을 등록해 판매할 수 있습니다.

## 구매 화면 흐름

```mermaid
flowchart LR
    A["이벤트 상세<br/>수량 선택"] -->|"구매하기"| Q["접속 대기열<br/>(사람이 몰릴 때)"]
    Q --> O["주문 확인<br/>10분 임시 확보"]
    O -->|"구매 확정"| D["구매 완료"]
    A -->|"품절·수량 부족"| W["대기 신청"]
    W --> M["마이페이지<br/>현재 순번"]
    M -->|"배정 알림"| R["배정 내역<br/>3시간 안에 확정"]
    R -->|"구매 확정"| D
```

## 핵심 문제와 해결

재고, 순번, 주문 상태는 서버만 정합니다. 화면은 서버 상태를 정확히 보여주고, 요청이 두 번 처리되지 않게 하는 데 집중했습니다.

| 문제                                                         | 해결                                                                                  | 코드                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 응답이 끊겨 다시 누르면 주문이 두 번 생길 수 있다            | 같은 내용은 성공할 때까지 같은 `Idempotency-Key`로 보내고, 내용이 바뀌면 새 키를 만듦 | [`idempotencyKey.js`](src/utils/idempotencyKey.js)                         |
| 일시적인 503에 주문을 다시 보내도 되는지 알기 어렵다         | 멱등 키가 있는 주문 생성·대기 신청만 최대 2회, 무작위 간격으로 재시도                 | [`client.js`](src/api/client.js)                                           |
| 여러 요청이 동시에 401을 받으면 토큰 재발급도 여러 번 나간다 | 재발급은 한 번만 보내고 나머지 요청은 그 결과를 함께 사용                             | [`client.js`](src/api/client.js)                                           |
| 기기 시계가 틀리면 남은 시간이 다르게 보인다                 | 서버 시각과의 차이를 구해 카운트다운을 보정하고, 탭으로 돌아오면 다시 맞춤            | [`useServerClock.js`](src/composables/useServerClock.js)                   |
| 실시간 알림이 끊긴 사이 온 알림을 놓친다                     | 다시 연결할 때 마지막으로 받은 번호를 보내 놓친 알림을 받고, 안 읽은 개수도 다시 조회 | [`notificationStream.js`](src/api/notificationStream.js)                   |
| 확정 기한이 지났는데 서버의 만료 처리가 조금 늦다            | 만료를 화면이 정하지 않고 15초 간격으로 최대 6번 다시 조회                            | [`MyAllocationSection.vue`](src/components/mypage/MyAllocationSection.vue) |

통신 규칙과 계층 구조는 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)에 있습니다.

## 로컬 개발 환경

Node.js 22.18 이상(22 버전) 또는 24.12 이상과 npm이 필요합니다.

```bash
npm install
npm run dev
```

- 화면은 http://localhost:5173 에서 열립니다.
- `/api` 요청은 Vite가 `http://localhost:8080`의 백엔드로 전달하므로 API 주소를 따로 설정하지 않습니다. 백엔드 실행 방법은 [reket-backend README](https://github.com/begoingto-seohee-deal/reket-backend#readme)를 참고하세요.

| 명령어            | 하는 일                                         |
| ----------------- | ----------------------------------------------- |
| `npm run dev`     | 개발 서버 실행                                  |
| `npm test`        | API·유틸 로직 테스트(Vitest)                    |
| `npm run lint`    | oxlint·ESLint 검사. 고칠 수 있는 것은 바로 고침 |
| `npm run format`  | `src/`를 Prettier로 정리                        |
| `npm run build`   | 배포용 파일을 `dist/`에 생성                    |
| `npm run preview` | 빌드 결과를 로컬에서 확인                       |

## 디렉터리 구조

```
src/
├── api/          Axios 인스턴스, 도메인별 API, 실시간 알림 연결
├── assets/       전역 CSS, 폰트, 이미지
├── components/   재사용 컴포넌트 (common은 도메인과 무관한 UI)
├── composables/  카운트다운, 서버 시각, 접속 대기열
├── layouts/      구매자·판매자·로그인 화면의 공통 틀
├── router/       주소와 접근 제어
├── stores/       로그인, 알림 전역 상태
├── utils/        상태 없는 순수 함수
└── views/        페이지
```

## 배포

- PR과 `dev`·`main` push마다 GitHub Actions가 린트, 포맷, 테스트, 빌드를 검사합니다.
- `dev`에 머지되면 검사를 통과한 뒤 이미지를 GHCR에 올리고 운영 서버의 web만 교체합니다. 발표 전에 배포 브랜치를 `main`으로 바꿀 예정입니다.
- 운영에서는 Nginx가 화면 파일을 보내고 `/api`를 백엔드로 전달합니다. 백엔드 주소는 `BACKEND_URL` 환경변수로 바꿀 수 있습니다.
- 서버 구성과 롤백 방법은 [reket-backend README](https://github.com/begoingto-seohee-deal/reket-backend#readme)에 있습니다.

## 담당

| 담당자 | 프론트엔드 영역                                                                |
| ------ | ------------------------------------------------------------------------------ |
| 강예정 | 이벤트 상세, 구매·주문, 판매자 센터, Nginx 이미지, API 테스트                  |
| 박서희 | 로그인·회원, 메인, 상점 상세, 대기 신청, 배정, 알림, 접속 대기열, CI·자동 배포 |

## 협업 문서

- 개발 규칙: [`AGENTS.md`](AGENTS.md)
- 구조와 통신 규칙: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- 커밋·브랜치 규칙: [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md)
