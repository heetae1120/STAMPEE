# STAMPY 서비스 설계 — Treasure Map × Sticker Collection

이 문서는 새 STAMPY 사이트의 구조, 디자인 시스템, 데이터 모델, 비즈니스 규칙과 백엔드 연결 지점을 정리합니다.

## 국내 상용화 6단계의 초대 전용 환경

- 개인 PC의 3700번 실습은 3500번 통합 실습과 3600번 회원 서버에서 DB·인증·파일 수신함·쿠키 이름을 분리한다. 관리자 초대로 승인한 가상 주소와 역할, 일회용 코드를 함께 확인한다. [실습 순서](BETA_READINESS.md)
- 호스팅 시 웹, 작업자, 관리자 초대 명령에서 승인 대상과 DB 이력을 대조한다. 일반 모드로 초대 DB를 열거나 소유자 소셜 시험과 초대 베타를 한데 운영할 수 없다. [이관·격리 검사](KR_STAGE_6_RECHECK.md)
- 초대 베타에서 브랜드 소유자의 증빙 화면은 서버가 저장소 구성 여부를 알려줄 때만 표시한다. 실제 증빙 처리에는 기존 조직 권한과 저장소 승인 검사를 유지한다. 승인된 시험 주문도 초대 환경에서는 합계 0원만 허용한다.

## 국내 상용화 5단계의 출시 점검

- **관측** · `/admin/operations`는 DB 환경, 작업자 실행, 지연 작업, 거래 메일, 최고 관리자 인증 앱 등록과 가입 정책을 표시한다. 정책 결정 기록과 환경별 활성화 승인을 구분한다. 관리자 세션·상태·설정 조회와 중지 처리에서는 예약 공개를 실행하지 않는다. 예약 공개는 작업자와 일반 업무 요청에서 계속 처리한다.
- **신규 접수 중지** · 최근 MFA를 거친 최고 관리자가 중지 사유와 현재 설정 버전을 제출한다. 서버가 일곱 항목을 함께 잠그고 변경 이력을 남긴다. 재개는 [장애 대응 절차](LAUNCH_RUNBOOK.md)에 따라 항목별로 결정한다.
- **제한 가입** · [개인 PC 실습](BETA_OPERATION_PLAN.md)에서만 최고 관리자가 주소별로 브랜드 또는 체험단 하나를 허용한다. 허용 정보에는 이메일 대신 비밀키 기반 식별값을 사용한다. 가입 저장과 허용 소진을 한 트랜잭션으로 처리한다. 이메일 확인과 약관 동의는 그대로 필요하다.
- **복원** · [격리 복원 시험](FINAL_RECOVERY_DRILL.md)은 생성한 시험 DB에서만 기존 세션과 링크를 회수하고 처리 중이던 메일을 격리한다. 복원본에서만 신규 접수 등 일곱 항목을 중지 상태로 맞추고 설정 변경 이력을 남긴다. 운영 백업과 외부 공급자 대조는 별도 과제다.

## 국내 상용화 4단계의 리워드와 수신 설정

- **원장** · `/reviewer/dashboard`는 분석과 동일한 원장 연결 기준으로 리뷰 승인, 교환 차감, 환급, 보정을 구분한다. 잔액은 전체 증감의 합이고 스티커는 별도 수집품이다. 기존 `/me/activity` 응답은 유지한다.
- **교환** · 리워드샵과 상세 화면에서 `versioned=1`로 상품 버전을 받아 가격과 함께 전송한다. [035 이후 신청](KR_STAGE_4_RECHECK.md)은 당시 버전을 저장한다. 본인 지갑과 상품의 재고를 잠그고 가격·잔액·한도를 확인한다. 신청은 재고와 스탬프를 함께 차감한다. 취소나 반려는 대기 상태에서 각각 한 번만 되돌릴 수 있다. 지급은 예약분을 확정하고 재차 차감하지 않는다. [교환 이력과 장애 대응](KR_STAGE_4_REPORT.md)
- **지급** · 디지털 쿠폰은 암호화해 보관한다. 교환 당사자만 만료·사용 전 별도 요청으로 번호를 볼 수 있다. 지급·열람·사용 확인을 감사 기록으로 남긴다. 지급 후 취소, 자동 구매와 실제 발송은 지원하지 않는다.
- **목록** · 체험단의 교환·알림은 `paged=1`일 때 100건과 다음 기준 ID를 반환한다. 운영자는 교환 상태별로 200건씩 확인한다. 체험단의 다음 기준은 본인 행만 유효하다. 알림의 그룹·캠페인은 목록 제한 전 적용하고 일괄 읽음에도 같은 범위를 사용한다.
- **알림** · 활동 알림 전체 설정과 그룹별 수신 선택은 [마케팅 동의](MARKETING_CONSENT_POLICY.md)와 독립적이다. 교환 알림은 해당 건으로, 스탬프 보정은 원장으로 이동한다. 수신을 꺼도 교환 내역과 원장은 유지한다. [거래 메일 상태](TRANSACTION_NOTIFICATION_GUIDE.md)

## 국내 상용화 3단계의 주문과 대사

- **주문** · 현재 결제 모드와 조직 소유권을 검사한다. 확정 견적의 상품·옵션·쿠폰·세액·공고 조건과 모드를 다시 대조한다. 신규 견적은 현재 모드를 보존하고 기존 주문은 원래 모드에 귀속된다.
- **승인** · 서버에 승인 의도를 기록한 후 PG를 호출한다. 검증된 승인은 권리 한 개를 발급한다. 예약과 실제 모집 시작을 구분하고 시작 시 한 번 사용한다. [거래 상태와 확인 보류](PAYMENT_STATE_MACHINE.md)
- **환불** · 주문 상세의 `refundable`은 지금 추가로 요청할 수 있는 금액이다. 승인 원금·기환불액·심사 중 금액은 별도로 표시한다. 권리 사용 후 전액 환불은 운영자 검토와 신규 신청 제한으로 연결된다. [환불 기준과 복구](REFUND_POLICY_ENGINE.md)
- **대사** · [관리자 매출·정산](PAYMENT_RECONCILIATION.md)에서 승인·환불 시점 기준 금액과 주문일 기준 정산을 별도로 확인한다. 자료 등록은 PG 승인이나 권리 발급을 대신할 수 없다.

[3단계 재검증](KR_STAGE_3_RECHECK.md) · [실습](KR_STAGE_3_REPORT.md) · 외부 PG, 금융기관, 실결제 및 운영 배포는 보류 중이다.

## 국내 상용화 2단계의 캠페인 운영

[통합 실습](JOURNEY_PREVIEW.md)은 3500번에서 회원 서버와 같은 API와 인증·권한 검사를 사용한다. 전용 볼륨과 수신함은 3600번 회원 서버 및 정적 데모와 독립적이다. 두 회원 환경 사이의 데이터 동기화나 자동 이전은 없다.

- **공고와 신청** · 공개 상세는 `GET /api/v1/campaigns/:id`다. 로그인 전에는 회원 전용 `/me`를 요청하지 않는다. 신청 화면은 로그인한 체험단만 `/reviewer/profile`에서 채널을 읽는다. 주소를 직접 입력하거나 모집 채널과 일치하는 등록 주소를 선택한다. 저장한 주소로 신청하면 `POST /campaigns/:id/applications`에서 로그인 계정, `profileRevision`, 채널 종류와 URL을 확인한다. 불일치하면 `409 PROFILE_CHANGED`를 반환한다. 신청 시점의 채널 주소는 이후 프로필 편집과 독립적이다.
- **공개와 선정** · 사업자 인증과 운영 승인, 주문에 귀속된 유효 권리를 별도로 검사한다. 승인된 0원 주문은 권리를 배정하고 모집이 시작되면 한 번 사용한다. 정원은 최종 선정 인원에 적용한다. 취소도 기존 신청으로 남아 재신청할 수 없다. 브랜드는 후보를 제출하고 운영자가 선정한다.
- **후보 관리** · 신청 취소 이력은 보존하며 비교 대상에서는 제외한다. 취소 후 기존 관심 표시 해제는 가능하고 새 관심 등록은 409로 차단한다. `POST /business/campaigns/:id/candidates`의 `count`는 이번에 처음 추천한 신청 수다. 동시 요청이나 재시도로 중복된 추천은 합산하지 않는다. 취소자가 포함된 묶음은 전체를 거절한다.
- **접근 범위** · 조직 담당자는 선정 전 신청자의 채널 종류와 제한된 요약만 확인한다. 선정 후 해당 신청서와 체험 진행 정보를 확인하며, 프로필은 본인이 공개한 경우에만 표시한다. 프로필을 비공개로 바꿔도 이미 제출한 신청서는 유지한다. 브랜드 응답에서 운영 메모, 검수 사유, 리뷰어의 운영자 메시지 및 타 공고의 개인별 이력을 제외한다. 공고 보완 사유는 해당 브랜드가, 리뷰 보완 사유는 해당 체험단이 확인한다.
- **검수와 보상** · `/reviewer/applications/:id`와 `/reviewer/dashboard`, `/me/activity`는 서버 기준 `review_overdue`를 내려준다. 임시저장과 최종 제출은 체험 완료 후 마감 시각까지 가능하다. 검수 대기나 승인 건에는 기한 초과 표시를 붙이지 않는다. 보완 후 재제출은 새 버전으로 남으며 최종 승인만 보상을 발생시킨다.

[재검증](KR_STAGE_2_RECHECK.md) · [최초 검증](KR_STAGE_2_REPORT.md) · [캠페인 상태](CAMPAIGN_STATE_MACHINE.md)

## 국내 상용화 1단계의 데이터 경계

| 구분 | GitHub Pages 정적 데모 | 로컬 회원 서버 |
|---|---|---|
| 실행 | `npm run serve`, `/STAMPY/` | `npm run members:start`, `http://127.0.0.1:3600/` |
| 프론트 | `app/main.tsx`, `app/api/demo.ts` | `app/hosted.ts`, `app/auth/Gate.tsx`, 동일 React 컴포넌트와 D안 디자인 토큰 |
| 인증 | 브라우저의 데모 계정 선택 | 서버 주도 이메일 가입과 일회용 확인 링크, GoTrue 비밀번호 검증 및 서버 세션 |
| 저장 | 브라우저의 `stampy.demo.v1` | 전용 PostgreSQL 볼륨, 로컬 비공개 키와 수신함. 데모 자동 이전 없음 |
| 장애 | 로컬 데모 상태 | 요청 실패를 안내하고 다시 시도. 데모 값으로 대체하지 않음 |

회원 서버는 동일 출처 `/api/v1`을 사용한다. 가입·인증·로그인·로그아웃은 `POST /auth/signup`, `/auth/verify`, `/auth/login`, `/auth/logout`으로 처리한다. `GET /auth/status`로 로그인 상태를 확인한다. 회원 자격과 조직은 매 요청마다 DB에서 판단한다. 브라우저는 비밀번호 해시, 인증 공급자 토큰 또는 세션 원문을 웹 저장소에 보관하지 않는다.

- 체험단은 `GET /reviewer/profile` 또는 `GET /reviewer/dashboard`의 `profile`을 읽고 `PATCH /reviewer/profile`로 제출한다. 닉네임·소개·활동 지역·채널 등을 저장한다. 다른 회원을 지정하는 ID나 역할을 전달하지 않는다.
- 브랜드는 `GET /auth/account`의 `brand`를 읽고 조직 소유자가 `POST /auth/brand-profile`로 제출한다. 선택 연락처·업종·소개 등은 서버에서 암호화해 저장한다.
- 수정 요청에는 마지막으로 읽은 `revision`을 그대로 보낸다. 최초 생성 시에는 값이 없다. 같은 버전을 두 번 쓰면 두 번째 요청은 `409 PROFILE_CHANGED`를 받는다. 저장이 거절되면 새로 조회한 뒤 변경 내용을 검토한다. 버전은 권한을 부여하지 않는다.
- 상태 변경에는 같은 출처와 `X-Stampy: 1`, JSON 본문이 필요하다. 서버는 인증 오류 401, 권한·CSRF 위반 403, JSON 형식 오류 400, 유효성 오류 422, 요청 한도 초과 429를 구분한다. 회원별 응답은 `no-store`다.
- 초대 전용 환경은 세션을 확인할 때도 가입 승인 이력과 현재 역할을 검사한다. 승인되지 않은 기존 세션의 계정 조회·변경은 403으로 거부한다. 로그인 상태를 확인하면 해당 세션을 종료하고 비로그인 응답을 반환한다. 회원 전용 3600번 환경은 초대 없이 가입할 수 있다.
- 실행 방법과 브라우저 대조는 [README](../README.md), [상용화 로드맵](LAUNCH_ROADMAP.md)에 정리했다. 아래의 사이트맵과 제안 API는 기존 정적 데모 설계 기록이다.


## 1. 세계관과 보상 체계

| 구분 | 스티커 | 스탬프 |
| --- | --- | --- |
| 역할 | 브랜드를 경험했다는 **수집 기록** | 상품 교환에 쓰는 **재화** |
| 획득 | 리뷰 미션 승인 시 체험단의 스티커 1장 (+ 스페셜 규칙) | 리뷰 미션 승인 시 체험단별 정해진 수량 |
| 사용 | 사용·소모되지 않음 | 리워드샵 교환 시 차감, 취소 시 환급 |
| UI | 복숭아색 종이 스티커 아이콘, 스티커북 | 보라색 원형 도장 코인, 스탬프 카드 |

기본 흐름: `신청 → 선정 → 체험 → 리뷰 제출 → 검수 → 승인 → 스탬프 지급 → 스티커 획득`

- 신청·리뷰 제출만으로는 지급하지 않습니다. 제출된 리뷰의 스탬프는 "적립 예정"으로만 표시합니다.
- 검수 기준은 **체험 사실, 미션 항목, 광고(제공) 표기**뿐입니다. 평점·긍정적 표현·추천 여부는 승인 조건이 아니며, UI 어디에서도 평점을 묻지 않습니다.
- 보완 요청(`changes_requested`)된 리뷰는 다시 제출할 수 있고, 반려(`rejected`)된 미션은 다시 제출할 수 없습니다.
- 리워드샵 상품은 사용자가 직접 고릅니다. 보물상자는 상품을 보여주는 장식이며 무작위 지급을 하지 않습니다.

## 2. 사이트맵

| 경로 | 파일 | 내용 |
| --- | --- | --- |
| `/` | `app/pages/Home.tsx`, `components/HomeHero.tsx` | 보물지도 히어로(6장면 인트로) + 8개 스토리 섹션 |
| `/about` | `pages/About.tsx` | 5챕터 브랜드 스토리북 |
| `/how-it-works` | `pages/HowItWorks.tsx` | 8단계 흐름, 스티커/스탬프 차이, 공정 리뷰 정책 |
| `/explore` | `pages/Explore.tsx` | 인터랙티브 보물지도 + 섬 패널 (모바일: 좌우로 미는 지도) |
| `/experiences` | `pages/Experiences.tsx` | 검색·카테고리·상태·정렬 (URL 쿼리와 동기화), 로딩·오류·빈 상태 |
| `/experiences?view=map` | `pages/ExperienceMap.tsx`, `components/map/*`, `map/naverSdk.ts` | 내 주변 지도: 방문형 체험단을 네이버 지도에서 찾기 (지역·매장 종류·상태·검색·내 주변·지도 영역 재검색). 목록과 `q`·`status`를 공유 |
| `/experiences/:slug` | `pages/ExperienceDetail.tsx` | 상세 13개 항목 + 신청 모달과 상태 흐름 |
| `/rewards`, `/rewards/:slug` | `pages/Rewards.tsx`, `RewardDetail.tsx` | 리워드샵, 4단계 교환 흐름 |
| `/brands` | `pages/Brands.tsx` | 사장님·브랜드 제휴: 서비스 장점, 진행 방식, 업종별 예시, 지도 노출 안내, 기능 현황, FAQ, 매장 정보가 포함된 문의 폼 |
| `/faq` | `pages/Faq.tsx` | 검색 가능한 FAQ |
| `/login` | `pages/Login.tsx` | 데모 로그인 (새 탐험가 / 예시 탐험가 / 운영자), 계정 전환, 데모 초기화 |
| `/my`, `/my/*` | `pages/my/*` | 개요, 스티커북, 스탬프, 체험단, 리뷰 미션, 교환 내역, 프로필 |
| `/admin` | `pages/admin/Admin.tsx` | 운영 콘솔: 신청자 선정, 리뷰 검수, 스탬프 원장, 교환·재고, 체험단 수정, 운영 기록 |
| `/styleguide` | `pages/Styleguide.tsx` | 디자인 시스템과 일러스트 자산 모음 |

기존 페이지는 보존했습니다: 이전 업체 소개 페이지 `classic.html`, 리뷰어 캠페인 페이지 `campaigns.html` (기존 localStorage 키 `stampy-mine`을 그대로 사용하며 새 앱은 `stampy.demo.v1`을 씁니다).

## 3. 디자인 시스템

- 색: Cream `#FFF8EB`, Ivory `#FFFCF5`, Lavender `#BCA7F5`, Grape `#7652BA`, Butter `#FFE39A`, Peach `#FFAE98`, Mint `#B7DFC4`, Sky `#B7DBF3`, Pink `#F7BBD0`, Ink Brown `#4A3A42` (`app/styles/base.css`, `app/art/palette.ts`).
- 글꼴: 헤드라인 Jua, 본문 Pretendard, 영문 포인트와 숫자 Fredoka. 모두 OFL이며 `assets/fonts/`에 자체 호스팅합니다.
- 컴포넌트: 눌리는 종이 버튼(`.btn`), 칩·세그먼트 필터, 배지, 종이 카드, 마스킹테이프, 모달(포커스 가둠·ESC·포커스 복귀), 토스트.
- 일러스트(`app/art/`): 모두 직접 그린 SVG 컴포넌트이며 같은 잉크 외곽선(3px 기준), 파스텔 채색, 종이 오림 필터(`f-cutout`), 다이컷 스티커 필터(`f-sticker`)를 공유합니다.
  - `Mascot` — 고무도장 탐험가 STAMPY, 포즈 8종: idle, walk, discover, joy, stamp, chest, flag, sleep
  - `TreasureMap` — 1200×800 보물지도. 섬은 실제 링크, 보물상자는 리워드 미리보기 버튼
  - `Island` — 카테고리 섬 6종 + 기타
  - `Sticker` — 수집 스티커 24종, 미획득 실루엣
  - `Deco` — 보물상자(열림 상태), 스탬프 자국, 도장, 별, 구름, 깃발
- 모션: 지도 펼침(A), 탐험가 걷기(B), 스티커 떼기(C)·붙이기(D), 도장 찍기(E), 보물상자 열기(F), 페이지 넘김(G), 버튼·카드·섬 마이크로 인터랙션(H). 히어로는 GSAP 타임라인, 나머지는 CSS와 IntersectionObserver로 동작하며 스크롤 이벤트 리스너를 쓰지 않습니다. `prefers-reduced-motion`에서는 모든 연출을 건너뛰고 최종 상태를 보여줍니다.

## 4. 데이터 모델 (`app/api/types.ts`)

| 엔터티 | 주요 필드 |
| --- | --- |
| User | id, nickname, role(member/admin), intro, channels, seenStickersAt, seenStampsAt |
| Brand | id, name, tagline, intro, demo |
| Campaign | slug, brandId, category, kind, channels, quota, recruitStart/End, announceAt, reviewDeadline, stamps, stickerId, benefit, conditions, mission, eligibility, notices |
| Application | campaignId, userId, status(applied/selected/rejected/cancelled/completed), channel, channelUrl, plan — (campaign, user) 당 1행 |
| Review | applicationId, url, channel, memo, status(submitted/approved/changes_requested/rejected), decidedAt, decisionNote |
| StickerDef / UserSticker | 스티커 정의 / 실제 획득 기록 (user, sticker 당 1행) |
| LedgerEntry | userId, type(earn/spend/refund/adjust), amount(±), reason, refType, refId, **idempotencyKey(고유)** |
| Reward | slug, brandId, cost, initialStock, limitPerUser, shipping, conditions |
| Redemption | rewardId, cost, status(requested/preparing/shipped/delivered/cancelled), shipping, **idempotencyKey** |
| AdminAction | actorId, action, target, note, at |
| BrandInquiry | company, contact, email, category, message |

잔액은 저장하지 않고 항상 원장 합계로 계산합니다 (`balanceOf`).

## 5. 핵심 규칙 (데모 서버에 구현, 실제 서버에서도 동일하게 강제)

1. **한 리뷰에 한 번만 지급**: 지급 원장 키 `review:{reviewId}`. 같은 승인이 반복돼도 원장 행이 추가되지 않습니다.
2. **교환은 하나의 트랜잭션**: 같은 요청 키로 재시도하면 처음 결과를 돌려줍니다 → 재고·잔액·1인 한도 재검증 → 교환 생성 + 재고 차감 + 원장 `spend` 기록을 한 번에 저장합니다. 실패하면 아무것도 저장하지 않습니다.
3. **취소는 역거래**: 원장 행을 지우지 않고 `refund:{redemptionId}` 키의 환급 행을 추가하며 재고를 되돌립니다. 준비가 시작된 뒤에는 사용자가 취소할 수 없습니다.
4. **선정 정원**: 선정·완료 수가 quota를 넘을 수 없습니다. 리뷰가 제출된 신청은 선정을 되돌릴 수 없습니다.
5. **권한**: 운영 기능은 role=admin만 가능합니다. 클라이언트가 보낸 역할이나 사용자 ID를 신뢰하지 않습니다.
6. **모집 상태**: 모집 전(`NOT_OPEN`)·마감(`CLOSED`) 체험단은 신청을 거부합니다. 중복 신청은 `DUPLICATE`입니다.

데모 서버는 쓰기마다 저장소를 다시 읽고 `navigator.locks`로 잠근 뒤 한 번에 저장합니다. 그래도 localStorage는 사용자가 수정할 수 있으므로 **보안 경계가 아닙니다**. 실제 잔액·재고·지급은 서버 DB 트랜잭션으로 처리해야 합니다.

검증: `npm test` (`tests/demo-rules.test.mjs`)가 위 규칙들을 실행해 확인합니다.

## 6. 백엔드 연결 지점

UI는 `app/api/demo.ts`의 비동기 함수만 호출합니다. 같은 이름과 반환 형태를 유지하는 HTTP 클라이언트로 바꾸면 화면 코드를 고치지 않고 연결할 수 있습니다. 오류는 `ApiError(code, message, fields)` 형태를 그대로 씁니다 (BACKEND_PLAN.md의 오류 형식과 같음).

| 데모 함수 | 제안 API | 비고 |
| --- | --- | --- |
| `login`, `logout`, `session` | `POST /api/v1/auth/login`, `POST /auth/logout`, `GET /me` | 실제 가입·이메일 인증·HttpOnly 세션 필요. 데모의 닉네임 로그인은 제거 |
| `listCampaigns`, `getCampaign` | `GET /campaigns`, `GET /campaigns/:slug` | 신청 수는 DB에서 계산 |
| `apply`, `cancelApplication` | `POST /campaigns/:id/applications`, `DELETE .../applications/me` | (campaign, user) 고유 제약 |
| `submitReview` | `POST /me/applications/:id/reviews` | URL은 HTTPS만, 서버가 자동으로 열지 않음 |
| `balanceOf`, 원장 조회 | `GET /me/stamps`, `GET /me/stamps/ledger` | 원장 합계로 계산 |
| `listRewards`, `getReward` | `GET /rewards`, `GET /rewards/:slug` | |
| `redeem` | `POST /rewards/:id/redemptions` + `Idempotency-Key` 헤더 | 단일 DB 트랜잭션, 재고 행 잠금 |
| `cancelRedemption` | `POST /me/redemptions/:id/cancel` | 환급 역거래 |
| `updateProfile`, `markSeen` | `PATCH /me/profile`, `POST /me/seen` | |
| `submitInquiry` | `POST /brand-inquiries` | 동의·요청 제한 |
| `setApplicationStatus`, `decideReview`, `setRedemptionStatus`, `adjustStock`, `editCampaign` | `/api/v1/admin/...` | 운영자 권한, 모든 처리에 AdminAction 기록 |

개인정보: 배송지·연락처는 교환 처리에 필요한 기간만 암호화 보관하고, 목록에서는 마스킹하며(`maskPhone`), 운영 콘솔에서도 배송 담당자만 전체 주소를 보도록 설계합니다. 채널 주소 입력은 계정 소유 인증이 아닙니다.

## 7. 빌드와 배포

```bash
npm ci
npm run typecheck
npm test
npm run build      # 앱 + classic.html용 이전 히어로
npm run serve      # http://127.0.0.1:8080/STAMPY/ (GitHub Pages처럼 동작)
```

- `scripts/build-app.mjs`가 `assets/app/`에 코드 분할된 번들을 만들고, 모든 경로(체험단·리워드 슬러그 포함)에 HTML 셸과 `404.html`을 써서 GitHub Pages에서 새로고침·직접 접속이 되도록 합니다.
- 저장소 이름이 바뀌면 `BASE=/새이름/ npm run build:app`으로 다시 빌드합니다 (셸의 `<base href>`와 라우터가 이 값을 씁니다).
- GitHub Pages는 정적 호스팅이라 인증·데이터 저장·지급·차감을 안전하게 처리할 수 없습니다. 운영 전환 시 위 API를 제공하는 서버(BACKEND_PLAN.md의 Node + SQLite/PostgreSQL 안)를 별도로 배포해야 합니다.

## 8. 2차 개편 (2026-11)

### 디자인
- 색상은 그대로 두고 표현 방식을 다듬었어요.
  - 헤드라인은 Pretendard 굵은 글씨로 바꿨어요. Jua(`--f-deco`)는 지도 섬 이름 같은 장식 라벨에만 써요.
  - 아이브로는 대문자 레이블로, 버튼과 카드는 얇은 테두리·약한 그림자·작은 둥근 모서리로 바꿨어요.
  - hover 회전과 과한 바운스를 없앴어요.
- STAMPY 마스코트는 빨간 고무도장 캐릭터예요.
  - 손잡이 → 목 → 몸통 → 잉크 패드 실루엣이고 8개 포즈를 유지했어요.
  - 색상 토큰 `C.red/redD/redL/redH`와 CSS `--red*`는 마스코트·브랜드 도장 전용이에요.
  - 재화 스탬프(보라색 도장 코인과 자국)는 그대로예요. 도장이 찍히는 순간에만 빨간 잉크 번짐이 짧게 나타나요.
- 홈 인트로는 약 4초(첫 방문)로 줄였어요. 히어로 바로 아래에 '내 주변 체험단 찾기' CTA를 넣었어요.
- 내비게이션은 체험단 찾기 · 내 주변 지도 · 보물지도 · 스티커북 · 리워드샵 · 사장님·브랜드 제휴로 바꿨어요. 소개·이용 방법·FAQ는 메뉴와 푸터로 옮겼어요.

### 매장(Venue) 모델
- `Venue`: id, brandId, name, category(cafe/restaurant/beauty/workshop/other), address, roadAddress, region{sido, sigungu}, latitude, longitude, naverPlaceId/Url, phone, representativeImage, isVerified, verificationStatus(verified/pending/rejected/demo), mapApproved, checks, demo
- `Campaign`(방문형): venueId, menu, visitStart/End, visitHours, reservationMethod/Notice, companions, visitConditions
  - 한 매장에 여러 체험단을 연결해요. 예시: 달콤정류장 망원점에 체험단 2개.
- 공개 지도 노출 조건은 `isPublicVenue`예요: 데모가 아니고, verified이면서 mapApproved인 매장만 노출돼요.
  - 운영 콘솔에서 검증하려면 체크리스트 3개(주소, 좌표, 영업 여부)를 모두 확인해야 해요.
  - 가상 데모 매장은 검증할 수 없어요 (`DEMO_VENUE`).
- 지역 필터는 데이터에 있는 시·도에서 자동으로 만들어요.

### 제휴 문의
- `BrandInquiry`에 연락처, 업종, 위치, 체험단 유형과 선택 항목(플레이스·인스타그램 링크, 제공 메뉴, 인원, 시기), 처리 상태를 추가했어요.
- 같은 제출 키로 다시 보내면 첫 결과를 돌려줘요. 같은 이메일과 매장명으로 10분 안에 다시 보내면 `DUPLICATE`예요.
- 운영 콘솔 '제휴 문의'에서 상태를 관리해요.

### 데이터 이전
- 저장된 데모 데이터(`stampy.demo.v1`)는 지우지 않고, 새 필드(`venues`, `venueEdits`, 새 리워드 재고)만 채워요 (`migrate`).

지도 키와 설정 방법은 [NAVER_MAPS_SETUP.md](NAVER_MAPS_SETUP.md)에 있어요.
