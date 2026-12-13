# RE:KET Frontend Architecture

## 1. 프로젝트 개요

RE:KET은 한정 수량 상품의 선착순 판매와 취소 재고의 우선 배정을 제공하는 커머스 서비스이다.

주요 도메인은 다음과 같다.

- 이벤트 및 상품 판매
- 주문 및 임시 확보
- 대기열 신청 및 관리
- 취소 재고 우선 배정
- 구매자 마이페이지
- 판매자 센터

## 2. 설계 목표

- 도메인별 책임 분리를 통한 유지보수성 확보
- 프론트엔드와 백엔드 간 명확한 책임 분리
- 재사용 가능한 UI 및 비즈니스 로직 관리
- 일관된 API 통신 및 상태 관리
- 실시간 이벤트 기반 사용자 상태 동기화
- 병렬 개발 시 코드 충돌 및 중복 구현 최소화
- 프로젝트 규모에 적합한 단순한 아키텍처 유지

## 3. 시스템 아키텍처

프론트엔드와 백엔드는 별도의 레포지토리로 구성한다.

| 영역             | 기술               | 책임                            |
| ---------------- | ------------------ | ------------------------------- |
| Frontend         | Vue 3, Vite        | 사용자 인터페이스 및 상호작용   |
| Backend          | Spring Boot        | 비즈니스 로직 및 데이터 정합성  |
| REST API         | Axios              | 요청 및 응답 기반 데이터 통신   |
| SSE              | Fetch Event Source | 서버 이벤트 및 실시간 상태 전달 |
| State Management | Pinia              | 클라이언트 전역 상태 관리       |
| Routing          | Vue Router         | 화면 전환 및 접근 제어          |

프론트엔드는 사용자 인터페이스와 상호작용을 담당하며, 주문 성공 여부, 재고, 대기 순번, 우선 배정 등 주요 비즈니스 상태는 백엔드에서 관리한다.

## 4. 기술 스택 및 선정 이유

| 기술               | 선정 이유                                  |
| ------------------ | ------------------------------------------ |
| Vue 3              | Composition API 기반 컴포넌트 및 로직 관리 |
| JavaScript         | 프로젝트 개발 환경 및 팀 기술 스택 통일    |
| Vite               | 빠른 개발 서버 및 간편한 빌드 환경         |
| pnpm               | 효율적인 패키지 저장 및 의존성 관리        |
| Vue Router         | SPA 라우팅 및 접근 권한 제어               |
| Pinia              | 전역 상태 관리                             |
| Axios              | HTTP 통신 및 공통 인터셉터 구성            |
| Day.js             | 날짜 및 시간 데이터 처리                   |
| Lucide Vue Next    | 일관된 아이콘 사용                         |
| Fetch Event Source | SSE 연결 및 요청 옵션 관리                 |
| ESLint / Prettier  | 코드 품질 및 스타일 일관성 확보            |

## 5. 디렉터리 구조

    src/
    ├── api/
    ├── assets/
    ├── components/
    │   └── common/
    ├── composables/
    ├── layouts/
    ├── router/
    ├── stores/
    ├── utils/
    └── views/
        ├── auth/
        ├── event/
        ├── order/
        ├── waitlist/
        ├── allocation/
        ├── mypage/
        └── seller/

### 5.1 디렉터리별 책임

| 디렉터리          | 책임                                          |
| ----------------- | --------------------------------------------- |
| api               | 백엔드 API 및 SSE 통신                        |
| assets            | 전역 스타일 및 정적 리소스                    |
| components        | 재사용 가능한 UI 컴포넌트                     |
| components/common | 도메인에 독립적인 범용 UI                     |
| composables       | 반응형 상태와 생명주기를 활용하는 재사용 로직 |
| layouts           | 페이지 공통 레이아웃                          |
| router            | URL 매핑 및 접근 제어                         |
| stores            | Pinia 기반 전역 상태                          |
| utils             | 상태에 의존하지 않는 순수 유틸리티            |
| views             | 라우트에 대응하는 페이지 컴포넌트             |

### 5.2 구조 선정 이유

전체 프로젝트는 역할 기반 디렉터리 구조를 사용하며, 페이지 영역은 도메인별로 구분한다.

공통 UI, 상태, API 통신은 역할에 따라 관리하고, 각 도메인의 화면은 views 내부에서 독립적으로 관리한다.

이를 통해 소규모 팀의 개발 편의성과 기능별 책임 분리 사이의 균형을 유지한다.

## 6. 계층 및 의존성 방향

### Presentation Layer

- views
- components
- layouts

화면 렌더링 및 사용자 상호작용을 담당한다.

### Logic & State Layer

- composables
- stores

반응형 로직, 상태 공유 및 복잡한 화면 동작을 담당한다.

### Communication Layer

- api

외부 서버와의 HTTP 및 SSE 통신을 담당한다.

### Shared Utilities

- utils
- assets

특정 화면이나 도메인에 의존하지 않는 공통 기능을 제공한다.

### 의존성 원칙

- views는 components, composables, stores, api를 사용할 수 있다.
- composables는 필요한 경우 stores와 api를 사용할 수 있다.
- stores는 필요한 경우 api를 사용할 수 있다.
- api는 특정 화면이나 UI 컴포넌트에 의존하지 않는다.
- utils는 Vue 컴포넌트 및 전역 상태에 의존하지 않는다.
- 공통 UI 컴포넌트는 특정 도메인의 상태에 의존하지 않는다.
- 순환 참조를 방지한다.
- 단순한 기능에 불필요한 중간 계층을 강제하지 않는다.

## 7. API 통신 구조

### 기본 요청 흐름

    View / Component
           ↓
    Composable 또는 Store (필요한 경우)
           ↓
    Domain API Module
           ↓
    Axios Instance
           ↓
    Backend API

모든 REST API 요청은 공통 Axios 인스턴스를 사용한다.

도메인별 API 모듈은 해당 도메인의 요청 함수를 관리하며, 화면에서 구체적인 HTTP 통신 구현을 알 필요가 없도록 한다.

### API 모듈 구성 예시

    api/
    ├── client.js
    ├── auth.js
    ├── event.js
    ├── order.js
    ├── waitlist.js
    ├── allocation.js
    ├── seller.js
    └── sse.js

### 미확정 사항

- 공통 응답 포맷: TBD
- 에러 응답 및 에러 코드: TBD
- 인증 인터셉터: TBD
- 토큰 재발급 정책: TBD

## 8. 상태 관리 전략

상태를 사용 범위와 소유 주체에 따라 구분한다.

| 상태 종류            | 관리 위치     | 예시                   |
| -------------------- | ------------- | ---------------------- |
| 지역 UI 상태         | ref, reactive | 모달 열림, 입력값      |
| 파생 상태            | computed      | 총 주문 금액           |
| 재사용 반응형 로직   | composables   | 카운트다운, SSE 구독   |
| 클라이언트 전역 상태 | Pinia         | 로그인 상태, 전역 알림 |
| 서버 비즈니스 상태   | Backend API   | 재고, 주문, 대기 순번  |
| URL 상태             | Vue Router    | 검색 조건, 이벤트 ID   |

서버에서 관리되는 상태는 프론트엔드에 표시 목적으로 저장할 수 있지만, 최종적인 상태 판단은 서버 응답을 기준으로 한다.

모든 상태를 전역 Store에 저장하지 않으며, 사용 범위에 맞는 가장 작은 상태 관리 단위를 선택한다.

## 9. 라우팅 구조

라우팅은 Vue Router를 통해 관리한다.

| 영역        | 경로 예시                  |
| ----------- | -------------------------- |
| 이벤트 목록 | /                          |
| 이벤트 상세 | /events/:eventId           |
| 로그인      | /login                     |
| 회원가입    | /signup                    |
| 주문        | /orders/:orderId           |
| 대기 신청   | /waitlist/:eventId         |
| 우선 배정   | /allocations/:allocationId |
| 마이페이지  | /mypage                    |
| 판매자 센터 | /seller                    |

라우트 경로는 설계 예시이며, 화면 및 기능 명세 확정 이후 조정한다.

구매자와 판매자의 접근 권한을 구분하며, 인증이 필요한 페이지에는 라우트 가드를 적용한다.

라우트 가드는 사용자 경험을 위한 접근 제어 수단이며, 실제 권한 검증은 백엔드에서 수행한다.

## 10. 실시간 통신 아키텍처

RE:KET은 대기 및 배정 상태의 실시간 전달을 위해 SSE를 사용한다.

### 예상 데이터 흐름

    Backend Event
          ↓
    SSE Connection (api/sse.js)
          ↓
    SSE Subscription (composables)
          ↓
    Local State / Pinia (필요에 따라)
          ↓
    Reactive UI Update

### 설계 방향

- 통신 계층과 화면 구독 로직을 분리한다.
- SSE 연결의 생명주기를 관리한다.
- 불필요한 중복 연결을 방지한다.
- 연결 종료 및 재연결 상황을 고려한다.
- 재연결 시 서버 상태와 클라이언트 상태의 불일치를 고려한다.

### 미확정 사항

- SSE 연결 단위: TBD
- 이벤트 타입 및 Payload: TBD
- 인증 방식: TBD
- 재연결 및 이벤트 유실 복구 정책: TBD

## 11. 도메인 데이터 정합성

주문, 재고, 대기열 및 우선 배정의 원본 데이터는 백엔드에서 관리한다.

| 데이터            | 최종 판단 주체 |
| ----------------- | -------------- |
| 판매 가능 수량    | Backend        |
| 주문 확보 여부    | Backend        |
| 대기 순번         | Backend        |
| 우선 배정 여부    | Backend        |
| 주문 만료 여부    | Backend        |
| 버튼 및 모달 상태 | Frontend       |

프론트엔드는 서버의 상태를 표시하고 사용자의 요청을 전달하는 역할을 담당한다.

클라이언트 카운트다운과 버튼 비활성화는 사용자 경험을 위한 보조 수단이며, 서버의 상태 검증 및 동시성 제어를 대체하지 않는다.

## 12. 인증 및 권한

- 사용자 인증 상태는 전역적으로 관리
