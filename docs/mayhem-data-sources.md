# KR 메이헴 경기 공급원 검증 (2026-12-05)

목표는 빠른 파일 읽기가 아니라 기존 통계를 바꾸지 않고 **매일 새로 확보하는 KR 큐 2400의 고유한 완전 경기 수**다. 즉시 이용할 수 있는 공개 전량 공급원은 확인하지 못했다. 다음은 승인 여부, 실제 대조 결과, 아직 측정하지 못한 공급량을 구분한 결과다.

## Riot: 실제 예외가 있지만 일반 키의 기능은 아니다

[Riot 답변](https://github.com/RiotGames/developer-relations/issues/1109#issuecomment-3671793822)은 메이헴 경기가 비공개라고 명시한다. [RSO 동의 기반 접근 요청](https://github.com/RiotGames/developer-relations/issues/1204)은 권한을 부여하는 문서가 아니다. 반면 [YearIn.LoL FAQ](https://yearin.lol/about/faq)와 [운영자 설명](https://github.com/RiotGames/developer-relations/issues/1154#issuecomment-4318573285)에는 Game Modes 팀과 공개 지표를 합의해 접근한 사례가 있다. 두 자료는 같은 서비스의 설명이다. 접근 방식, 속도, 다른 제품에 대한 승인 가능성은 공개되지 않았다.

문의 초안(미발송): “PenguGG는 KR 메이헴 종료 경기의 챔피언·증강·아이템·주문 통계를 제공합니다. 실시간 접근 없이 일별 증분과 누락 보충으로 받을 수 있는지, 10인 필드·계정 연결자의 필요성과 허용 범위, 데이터 보관 기간, 게시 가능한 지표, 할당량과 재시도 조건을 확인하고 싶습니다.”

[공식 LoL 정책](https://support-developer.riotgames.com/hc/en-us/articles/22698698001939-League-of-Legends)은 증강 승률 표시를 금지한다. 원본 접근과 웹·오버레이 공개는 별개다. 현행 공개 지표를 명시해 문의해야 하며, 제품 등록 자체가 승인을 뜻하지 않는다.

## 본인 경기 기여와 커뮤니티 배치

[OP.GG 도움말](https://help.op.gg/hc/en-us/articles/60909599637657-How-to-Check-ARAM-Mayhem-Match-History)은 앱 실행·계정 연결 상태에서 플레이한 본인 경기 저장 사례다. 제3자에게 원본을 준다는 의미는 아니다. [MayhemStats 업로더](https://github.com/MyNamesEMurray/MayhemStatsTracker/blob/8598630d94ecb81df3f7cd5fb4d630bf622ef4af/src/main/upload.ts)와 [수신 검증기](https://github.com/MyNamesEMurray/MayhemStatsTracker/blob/8598630d94ecb81df3f7cd5fb4d630bf622ef4af/supabase/functions/ingest/validate.ts)는 10명, 아이템, 증강을 취급하지만 주문 2개와 참가자 계정 연결까지 제공하는 동등한 피드는 아니다. 기여 방식을 쓴다면 본인 경기만 로컬에 보관하고 서버 확인 후 전송 완료로 표시한다. 기여자 하루 2판, 누락·중복이 전혀 없어도 초당 2판에 일일 기여자 86,400명이 필요하다.

[Lanternko 공유 배치](https://github.com/Lanternko/ARAM-Mayhem-Database/issues/8)는 큐 2400의 59,610경기지만 두 개의 16.10 빌드이고, 기여자가 PUUID 미포함을 명시했다. [기여 문서](https://github.com/Lanternko/ARAM-Mayhem-Database/blob/fe788874200df7514b46c463147e3377d407b47e/CONTRIBUTING.md)와 이 배치는 최신 KR 지속 공급, PenguGG 재사용 권한, 주문·아이템 완전성의 증거가 아니다.

## 로컬 ROFL2 종료 데이터: 동일 경기 실측

설치나 네트워크 경기 조회 없이 기본 리플레이 폴더의 31개 파일을 검사했다. 종료 메타데이터의 `statsJson`에 10인 기록 27개, 16인 기록 3개가 있었고 1개에서는 첫 참가자 행을 얻지 못했다. 파일명의 KR 경기번호로 운영 SQLite를 읽기 전용 조회한 결과 3개가 겹쳤다. 헤더 버전, 참가자 행 순서(1부터), 팀·승패·챔피언, `PLAYER_AUGMENT_1..6`, `ITEM0..6`, `SUMMONER_SPELL_1..2` 및 PUUID의 SHA-256을 비교했다. 슬롯 비교는 경기·참가자·위치 기준이고, 값이 저장된 슬롯 표에서 개별 빈칸은 리플레이의 0과 비교했다. 경기 전체에 해당 종류의 DB 행이 없으면 일치로 인정하지 않았다.

- KR-8480530721: 10명의 계정 연결, 팀·승패·챔피언, 증강 60칸, 아이템 70칸, 주문 20칸 및 전체 버전이 모두 일치.
- KR-8451413162: 계정 연결, 팀·승패·챔피언, 증강·아이템 및 전체 버전 일치. DB에 주문 행이 없어 주문은 검증 불가.
- KR-8476023425: 팀·승패·챔피언, 증강 및 전체 버전 일치. DB에 아이템·주문 행과 계정 연결 값이 없어 해당 값은 검증 불가.

**해석:** 리플레이로 핵심 필드를 복원할 수 있다는 실물 근거는 생겼다. 그러나 이 대조는 이미 아는 경기번호에 의존했다. 종료 JSON에서 독립된 큐 번호·모드와 참가자 번호를 검증한 것은 아니며, 파일명은 변경 가능하다. 새 파일을 DB에 넣기 전에는 권한 있는 별도 출처에서 경기번호·KR·2400·KIWI를 확인하고, 패치별 챔피언 매핑과 참가자 대응을 검증해야 한다. [ROFL2 파서 참고](https://github.com/fraxiinus/roflxd.cs). 1경기의 전 항목 일치를 자동 수입 성공률이나 지속 공급률로 일반화할 수 없다.

## 운영 도입 판단

대량 공급은 먼저 Riot의 허용 범위와 필드 명세를 확인한다. 허용된 샘플을 받으면 운영 DB 밖에서 `(platform, gameId)`로 대조하고, 정상 빈 슬롯과 공급자가 주지 않은 필드를 구분한다. 기존 결과와 충돌하면 덮어쓰지 않는다. 본인 경기 기여·리플레이는 보완 공급으로 분리한다. 공급원별로 최소 1주간 일별 **기존 DB에 없던 완전 경기**, 중복·결측·패치별 편향·복구 지연을 기록해야 양을 비교할 수 있다. 배치는 저장 확인 후 체크포인트를 진행하고 재수신은 중복 처리한다. 네트워크 공급원은 한도를 공유하고 429는 Retry-After 준수, 401/403은 중단한다. 이번 검증에서는 외부 문의·업로드·운영 병합을 하지 않았으며 일별 신규 공급량은 미측정이다.
