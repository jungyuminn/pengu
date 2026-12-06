# 아수라장 MMR 조회

`/#mmr`에서는 한국 서버 Riot ID(`게임 이름#태그`)로 검색합니다. 기본 화면은 **시즌3 아수라장 MMR 조회**이며 이전 시즌을 선택할 수 있습니다. 점수·티어는 Riot 공식 수치가 아니라 펭구지지의 추정치입니다.

- 게임 클라이언트 패치로 경기를 나눕니다. 출시~16.2는 프리시즌, 16.3~16.11은 시즌1, 16.12~16.20은 시즌2, 16.21부터는 시즌3입니다(클라이언트 16.21 = 라이엇 [26.21 패치](https://www.leagueoflegends.com/ko-kr/news/game-updates/league-of-legends-patch-26-21-notes/)). 각 시즌은 1500점부터 독립적으로 시작합니다. 판수·승패·추정 점수는 다른 시즌에서 이월하지 않습니다.
- 각 시즌 내에서 경기 번호 순으로 5:5 승패를 반영합니다. 10명을 구분할 수 없거나 팀·결과가 유효하지 않으면 제외합니다. 원본 수집 DB의 경기, 대기열, 수집 간격은 바꾸지 않습니다. 티어는 그 점수를 솔로 랭크처럼 아이언 IV–다이아몬드 I, 마스터, 그랜드마스터, 챌린저로 나눈 표시입니다. 챌린저는 그 시즌 상위 300명이고 MMR 화면에 목록으로 보여 줍니다. 그랜드마스터는 상위 1,000명입니다.
- `players.account_ref`는 LCU PUUID의 SHA-256 값입니다. 닉네임이 없던 옛 경기도 **이 키로** 비공개 시즌별 점수 DB에 들어갑니다. 이름이 바뀌어도 옛 경기를 다시 받을 필요가 없습니다.
- `npm run mmr:deploy`는 Node 24에서 수집 DB의 일관된 스냅샷으로 검색 자료를 다시 만든 뒤 사이트와 같이 배포합니다. 사이트만 수정할 때의 `npm run site:deploy`는 마지막 성공 스냅샷을 재사용합니다. 챔피언·증강 통계 배포(`stats:deploy`)와는 별개입니다.
- `npm run mmr:refresh -- <DB 경로>`로 배포 없이 생성할 수 있습니다. 이때 운영 조회기는 기존 점수를 계속 사용하며, 배포 후 사이트의 자료와 로컬 점수 DB가 일치할 때만 전환됩니다. 기본 DB는 `%LOCALAPPDATA%/PenguCollector/matches.sqlite`, 검색 파일은 같은 폴더의 `mmr-public`에 있습니다. `PENGU_MMR_DATA`로 검색 파일 경로를 바꿀 수 있습니다.
- 공개 검색 파일은 이미 연결된 Riot ID의 해시와 해당 시즌 전적만 담습니다. 이름이 색인에 없을 때는 같은 사이트의 `/api/mmr/lookup`으로 입력한 Riot ID를 보냅니다. 수집기 PC가 요청을 받아 LCU에서 현재 이름과 PUUID를 확인하고, 같은 해시의 기존 시즌 전적을 찾아 응답합니다. 한 번 연결된 이름은 `mmr_aliases`에 남아 다음부터는 정적 색인으로 검색됩니다. 클라이언트가 오프라인인 상태와 실제로 전적이 없는 경우는 구분합니다. 방문자에게 PUUID나 수집 DB를 제공하지 않습니다.

## 계정 연결 서비스
- 수집기 PC에서 `node scripts/configure-mmr-resolver.js`로 로컬 토큰과 `pengu-site` 운영 시크릿을 맞춥니다. D1 `MMR_DB`에 `scripts/mmr-queue.sql`을 적용합니다. `pengu-stats`에는 적용하지 않습니다.
- `npm run mmr:resolver`로 이름 연결 처리를 실행합니다. 수집기 PC에서 로그인된 한국 LoL 클라이언트와 외부로 나가는 HTTPS만 필요합니다. PC의 LCU를 인터넷에 직접 공개하지 않습니다.
- 여러 시즌의 공개 자료와 `%LOCALAPPDATA%/PenguCollector/mmr-private/<generation>.sqlite`는 같은 수집 스냅샷으로 함께 생성됩니다. `scripts/verify-live-mmr.js`는 최신 운영 배포에서 이름 색인에 없는 실제 참가자 하나를 조회해 로컬 점수와 대조합니다.
