# Phase 12.0 · 그래픽 제작 기록

**Higgsfield 실행 0회.** 이 세션에 호출 가능한 Higgsfield 도구가 없었고 직접 접근도 프록시에서 거부됐다. 계정 신규 가입, 결제, 크레딧 사용을 진행하지 않았다. 별도 Astra 6.3 실행 이력도 없다. 요청한 공급자의 원본 및 작업 ID는 제공할 수 없다.

## 실제 사용한 이미지 소스

공개 디자인 사례를 조사한 뒤 OpenAI ImageGen으로 공통 잉크 입자 한 장을 생성했다. 실제 종이를 스캔한 자료는 아니다. 표지·지도·마스코트·글자 또는 웹페이지 전체를 생성기에 맡기지 않았다.

[원본 PNG](../design/phase12/press/proof.png) · SHA-256 `a226e19c2405bb4f8610b364a8ae1107572ad37eb11f884393b510c9cefb378b`

실제 입력문

> One isolated raw texture source only, for use as a black ink mask in a printmaking studio. Perfectly frontal flatbed SCAN, macro 1:1 square, of a single dense almost solid BLACK rubber brayer ink proof printed on pure white uncoated slightly rough cotton stock. Rich dry uneven black ink goes off the edges on ALL 4 sides, absolutely full bleed. Entire image is 90 percent extremely deep ink black with 10 percent irregular paper white MICRO PINHOLES, very fine broken edges of ink gathering on microscopic paper fibres, with slightly LESS pressure near the sides, a handful of tiny patches of broken coverage. Ink wears organically, slightly uneven pressure across the sheet. Classic tactile stamp-pad granular impression. No lights, no shadows, no color. NO figures, NO images, NO lettering, no symbols, no borders, no shapes or lines, no scratches, no decorative effects, nothing but raw printed black ink coverage on fibrous paper. Uniform macro texture.

## 후처리

1. 웹용 WebP로 변환했다. 원본과 변환본의 가로세로 픽셀 수는 같다.
2. [Print.jsx](../design/phase12/press/Print.jsx)의 `pressure`에서 밝기를 잉크 투명도로 바꿨다. `inking` 마스크로 각 도안 내부에 한정하고 `bleed`로 가장자리를 조금 흔들었다.
3. D는 점망과 격자, E는 사선과 이중 테두리, F는 불규칙한 먹선으로 판을 달리했다. 지도와 책상에만 약한 종이 결을 더했다.
4. 그림과 글자는 개별 요소로 조판했다. 서비스 사진, 마스코트와 타이포그래피의 출처는 [목록](PHASE_12_ASSET_MANIFEST.md)에 있다.

공급자별 비교가 필요해지면 위의 단일 질감과 같은 조건에서 한 장만 먼저 대조한다. 이번 시안의 확인을 위해 추가 생성을 예약하지 않았다.
