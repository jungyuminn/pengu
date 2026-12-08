# 로컬 증바람 통계 수집기

수집기는 Electron과 별도로 실행됩니다. Node.js 24에서 검증했으며 내장 `node:sqlite`를 사용합니다. 기본 DB는 Windows의 `%LOCALAPPDATA%\PenguCollector\matches.sqlite`입니다. 모든 명령에서 `--db <파일>`로 다른 DB를 지정할 수 있습니다. Pengu의 기존 개인 전적은 그대로 둡니다. 승률은 `publish`가 Community Dragon·Data Dragon 이름 목록 위에 수집 숫자를 올립니다. 새로 넣는 경기는 소환사 주문도 저장하고, 예전에 넣어 둔 경기는 주문이 비어 있습니다.

## 실행

```powershell
npm run collector -- current
npm run collector -- status
npm run collector -- resume
npm run collector -- stats
npm run collector -- stats 16.22
npm run collector -- publish
npm run collector -- publish 16.23
npm run collector -- publish --out published
npm run collector -- alert-test
npm run collector -- merge .\friend-matches.sqlite
npm run collector -- hub
```

`merge`는 다른 수집 DB에만 있는 경기를 `(플랫폼, 경기번호)` 기준으로 지금 DB에 넣습니다. 이미 있는 경기는 건너뜁니다. 대기열·PUUID 연쇄 표는 합치지 않습니다. 수집기가 실행 중이면 끈 뒤에 실행하세요.

여러 PC에서 수집할 때는 sqlite 파일을 옮기지 않습니다. 허브 PC의 `%LOCALAPPDATA%\PenguCollector\hub.json`에 토큰과 listen을 넣고 `hub`를 켭니다. 다른 수집 PC는 같은 파일에 url과 token만 넣고 `resume`하면, 새로 저장한 경기를 `POST /matches`로 보냅니다. 이미 있는 `(플랫폼, 경기번호)`는 건너뜁니다. 허브의 경기 올리기만 토큰이 필요하고, `stats.json`과 챔피언 상세는 토큰 없이 줍니다.

펭구는 Cloudflare Pages `https://pengu-stats.pages.dev`의 `stats.json`과 `champions.json`을 받습니다. 개발본(`npm start`)과 설치본이 같습니다. 배포 폴더를 만들려면 `publish --out published`를 쓰고, `npm run stats:deploy`로 올립니다. `settings.json`의 `statsUrl`이 있으면 그 주소를 Cloudflare보다 먼저 씁니다.

```json
{
  "token": "공유-비밀",
  "listen": "0.0.0.0:8787"
}
```

```json
{
  "token": "공유-비밀",
  "url": "http://허브-테일스케일-주소:8787"
}
```

수집기가 오류로 멈추면 `%LOCALAPPDATA%\PenguCollector\alert.json`의 메일로 보냅니다. 파일이 없으면 Windows 알림만 뜹니다. 직접 종료한 경우에는 보내지 않습니다. 지메일이면 2단계 인증 후 앱 비밀번호를 `pass`에 넣습니다.

```json
{
  "to": "you@gmail.com",
  "pass": "abcdefghijklmnop"
}
```

`publish`는 챔피언 이름을 Data Dragon에서, 증강 이름·희귀도·아이콘을 Community Dragon `cherry-augments`에서 받고, 이번 패치에 수집된 챔피언·증강만 `%APPDATA%\Pengu` 캐시에 넣습니다. 스킬 순서는 `assets/skill-orders.json`에 박아 둔 값을 쓰고, 시작 아이템은 비웁니다. 증강 3조합은 세지 않습니다. 소환사 주문은 그 챔피언이 가장 많이 든 짝을, 코어 아이템은 종료 인벤에서 많이 든 아이템을 상세에 넣습니다. 코어는 신발·장신구를 빼고 사는 순서는 표시하지 않습니다. 나온 챔피언·증강은 `(승률 − 표 평균 승률) × 판수`로 줄을 세웁니다. 화면 등급은 그 기여 순위에서 상위 6% S · 30% A · 72% B · 96% C · 나머지 D인 스티커이고, 목록 순서도 그 점수입니다. 증강은 실버·골드·프리즘 표에서 따로 줄을 세웁니다. 헤비·펜타킬처럼 개인 스킬을 강화하는 `GoH_PentakillAug_` 증강은 통계에서 빼습니다. 챔피언 상세는 그 챔피언으로 수집된 증강을 전부 넣고, 이름·아이콘은 목록에서 가져옵니다. 화면에 보이는 승률·픽률은 든 사람 기준입니다. 점수에 넣는 판수는 챔피언은 등장 횟수, 증강은 그 증강이 나온 경기 수입니다. 수집과 공개 통계의 이번 패치는 판수가 가장 많은 쪽이 아니라 번호가 더 높은 패치입니다. 전적 목록에 더 높은 패치가 보이면 그 아래는 건너뛰고, 그 패치 경기가 하나라도 쌓이면 통계도 그쪽으로 올립니다. Pengu를 켜거나 새로고침하면 Cloudflare JSON을 받습니다. 승률은 경기를 저장할 때 집계 표에 더하고, `publish`는 그 표만 읽습니다. 예전 DB는 수집기를 다시 열 때 한 번 채웁니다.

`current`는 사용자가 명시적으로 실행할 때 현재 로그인한 계정의 최근 전적을 확인합니다. 세션이 있으면 모든 큐를 합쳐 최대 1000건까지 목록을 받고 그중 증바람만 남깁니다. 세션이 없으면 예전처럼 LCU 목록(최대 5페이지)을 씁니다. 발견한 증바람 경기의 상세는 LCU로 요청하고, 시작 계정의 참가를 확인한 완전한 KR 경기만 저장합니다. 다른 참가자는 이 모드의 전적 조회 대상에 추가되지 않습니다. 같은 계정으로 나중에 다시 실행하면 새 경기만 추가됩니다.

### 종료 아이템 빌드

계열 픽률은 해당 계열 등장 횟수 / 같은 패치의 챔피언 전체 등장 횟수, 계열 승률은 해당 계열 승리 / 해당 계열 등장 횟수다. 알려진 완성템이 하나면 그 계열로 넣고, 둘 이상이면 방향 점수를 비교하므로 2~3템으로 끝난 판도 포함한다. 아이템 자료가 없거나 방향이 모호한 판은 전체 분모에만 포함한다. 15% 이상인 방향 또는 30회 이상이면서 2% 이상인 방향을 표시한다. 표시된 계열은 `(승률 − 그 챔피언 전체 승률) × 판수`로 줄을 세운다. 계열 2~3개의 승률 평균을 쓰면, 표본이 작은 고승률 계열이 기준을 끌어올려 주력 빌드가 맨 아래로 내려간다.

아이템 줄만 해당 계열에서 실제로 관측된 가장 흔한 5~6템 종료 조합을 사용한다. 신발·재료는 제외하고 구매 순서를 추측하지 않는다. 완성 조합이 없더라도 계열 지표는 표시한다. 경기별 승패는 저장된 참가자 기록에서 한 번 소급 집계하고 이후 발행은 신규 경기만 추가한다. 추가 LCU 요청은 없다. 분류 규칙이나 `src/domain/item-build-catalog.ts`의 역할 점수를 바꿀 때는 `sqlite-build-outcomes.ts`의 파생 캐시 버전을 올려 재집계한다.

### 실제 LCU 참가자 연쇄 탐색

`chain`은 로그인 계정에서 시작합니다. 범위 파일을 생략하면 그 계정만 시드로 씁니다. 사람마다 전적 목록은 세션이 있으면 최대 1000건(모든 큐)에서 증바람을 고르고, 경기 상세와 참가자 연쇄는 그대로 LCU입니다. A의 경기에서 B를 발견하고 B의 다른 경기에서 C를 발견하면 C까지 이어집니다. GGQ 아수라장 목록은 같은 DB를 쓰는 별도 프로세스입니다. `npm run collector -- ggq`를 다른 터미널에서 켜면, GGQ 목록에 실제로 잡힌 사람부터 따라가 없는 경기만 저장합니다. 전적이 긴 사람의 다음 페이지를 새 사람 1페이지보다 먼저 엽니다. 방금 저장된 경기의 참가자를 대기열 앞에 넣고, 예전에 쌓아 둔 1페이지 목록은 뒤로 미룹니다. 이번 패치보다 낮은 경기는 저장하지 않고, 목록이 이번 패치를 벗어나면 더 이전 전적도 열지 않습니다. 한 페이지에서 새 경기가 없으면 그 계정은 더 내려가지 않습니다. 패치가 바뀌면 `npm run collector -- ggq-front`로 대기열 명단은 두고 1페이지부터 다시 볼 수 있습니다. 목록 요청은 저장을 기다리지 않고 여러 개를 동시에 보내고, 429가 나면 동시 요청을 줄였다가 다시 올립니다. 클라로만 아는 계정은 뒤로 미룹니다. 오류로 멈추면 클라 수집기와 같이 메일을 보냅니다. 통계 JSON도 켤 때 한 번, 이후 한 시간마다 올리며, 그때는 DB를 읽기만 해서 수집을 막지 않습니다. `(KR, 경기번호)`가 같아서 클라와 동시에 써도 같은 판이 두 번 들어가지 않습니다. 범위 파일을 주면 등록된 계정도 시드에 넣고, 파일 변경은 예전처럼 fingerprint로 멈춥니다.

```powershell
npm run collector -- chain
npm run collector -- seed '닉#태그'
npm run collector -- scope D:\PenguPrivate\scope.json add '강아지#201' 'Lzg#KR2'
npm run collector -- scope D:\PenguPrivate\scope.json list
npm run collector -- scope D:\PenguPrivate\scope.json remove 'Lzg#KR2'
npm run collector -- chain D:\PenguPrivate\scope.json
npm run collector -- status
npm run collector -- resume
npm run collector -- ggq
```

`seed`는 대기열을 버리지 않습니다. 로그인 계정은 그대로 두고, 그 닉네임#태그의 전적 0페이지만 맨 앞에 넣습니다. 수집기가 돌아가는 중에 실행해도 됩니다. 리그 클라이언트가 켜져 있어야 닉네임을 찾습니다.

PowerShell에서는 `#`이 주석이 되지 않도록 닉네임#태그를 따옴표로 감싸세요. `add`는 로그인한 리그 클라이언트에서 `/lol-summoner/v1/alias/lookup`으로 PUUID를 확인한 뒤 범위 파일에 저장합니다. 이미 같은 닉네임#태그 또는 같은 PUUID가 있으면 중복으로 건너뜁니다. `list`는 등록된 닉네임#태그를 보여 주고, 이름 없이 PUUID만 있는 예전 항목은 `puuid`로 표시합니다. `remove`는 닉네임#태그로 지우며, 이름 없는 항목은 PUUID로도 지울 수 있습니다.

범위 파일은 저장소 밖에 두는 UTF-8 JSON입니다. 실제로 전적 조회와 통계 이용 권한을 확보한 계정만 등록하세요. 로그인 계정은 `chain` 실행 시 자동으로 포함됩니다. `minIntervalMs`를 생략하면 요청 간 기본 간격은 0.01초입니다. 429가 나면 0.5초로 올리고 이어서 받습니다.

```json
{ "accounts": [], "puuids": [], "minIntervalMs": 10 }
```

원본 PUUID는 사용자 소유 범위 파일과 프로세스 메모리에서만 조회에 사용합니다. SQLite에는 대기 작업용 해시, 범위 파일 위치, 범위·요청 간격의 지문을 기록합니다. 실행 중과 재개 시 범위를 다시 확인합니다. `scope add`/`remove`로 계정을 바꾸거나 간격을 변경하면 요청을 멈춥니다. 이때 기존 대기열을 `abandon`하고 변경된 범위로 시작하면 됩니다. 완료된 경기 통계는 보존됩니다.

한 계정에서 최근 전체 전적의 0~99번 범위를 요청합니다. 응답에 페이지 범위가 있으면 실제 반환 인덱스를 따라갑니다. 이미 지나간 페이지를 반환하면 그 계정의 페이지 탐색을 끝냅니다. 이번 패치 경기가 그 목록에 있으면, 이미 저장한 경기만 있어도 다음 페이지를 엽니다. 이번 패치 경기가 없으면 다음 페이지를 열지 않습니다. 공통 KR 증바람 검증을 통과한 경기만 저장하고, 그 참가자 전적을 대기열에 넣습니다. 수집기 LCU 요청은 15초까지 기다립니다. 그동안 답이 없으면 프로세스를 끄지 않고 5초부터 최대 1분까지 기다렸다가 같은 요청을 다시 보냅니다. 클라이언트를 다시 켜면 lockfile을 다시 읽습니다. 400·404·500은 해당 목록·상세 누락으로 집계하고 다음 작업을 이어갑니다. 401·403은 실행을 중단합니다. 0.01초에서 429가 나면 간격을 0.5초로 올리고 같은 요청을 다시 보냅니다. 0.5초에서도 429면 중단합니다. 429의 대기 시간은 같은 DB로 재개할 때도 적용됩니다.

범위 파일은 제품 운영자가 확인한 권한을 집행하는 설정입니다. 파일에 PUUID를 적거나 클라이언트가 200을 반환하는 것만으로 Riot의 수집·보관 승인이 생기지는 않습니다. 허용되는 엔드포인트, 계정 범위, 통계 용도 및 요청량은 실제 제품에 대해 확인해야 합니다. [Riot 제품 등록 정책](https://developer.riotgames.com/policies/general#product-registration) · [LCU 안내](https://developer.riotgames.com/docs/lol#league-client-api)

### 로컬 아카이브

`archive`는 사용 권한이 있는 로컬 자료에서 실제로 계정 → 경기 → 다른 참가자 → 다른 경기 순서로 탐색합니다. 다음 전적 파일이 있는 참가자를 계속 따라가며, 자료가 없는 계정은 누락으로 집계합니다. 이 명령은 Riot에 네트워크 요청을 보내지 않습니다.

```powershell
npm run collector -- archive D:\mayhem-archive <시드-폴더의-64자리-이름>
```

위 명령의 마지막 인자를 아래 구조에서 시작 계정의 실제 폴더 이름으로 바꿉니다. 폴더 이름은 UTF-8 PUUID의 앞뒤 공백을 제거하고 SHA-256을 계산한 소문자 16진 문자열입니다. 로컬 테스트 자료는 가상의 PUUID를 사용할 수 있습니다.

```text
mayhem-archive/
  histories/
    <시드 해시>/0.json
    <두 번째 참가자 해시>/0.json
  matches/
    101.json
    202.json
```

시드의 0페이지 예시는 `{"gameIds":[101],"hasMore":false}`, 두 번째 참가자의 0페이지 예시는 `{"gameIds":[101,202],"hasMore":false}`입니다. 101번 경기 참가자 명단에 두 번째 참가자가 있으면 수집기가 202번 경기까지 발견합니다. 후속 페이지가 있을 때는 `hasMore`를 `true`로 설정하고 같은 폴더에 `1.json`, `2.json` 순서로 둡니다.

`matches/<id>.json`은 한 건의 LCU 경기 상세 객체입니다. `gameId`, `platformId`, `gameVersion`, `queueId`, `gameMode`, `participants`가 필요합니다. 각 참가자에는 고유한 `participantId`, `teamId`, `championId`, 승패, 증강 슬롯, 끝템 `item0`~`item6`이 있어야 합니다. 승패와 슬롯·템은 `stats` 안 또는 참가자 행에 올 수 있습니다. 비어 있는 템 칸은 0이거나 생략할 수 있습니다. 다음 계정을 찾을 때는 `participantIdentities[].participantId`와 `player.puuid`를 사용합니다. 이름과 태그는 생략할 수 있습니다. 작업 중에는 입력 파일을 고정하고, 자료를 추가하거나 수정한 뒤에는 새 탐색을 시작하세요. 기존 Pengu 개인 전적 JSON은 플랫폼·경기 버전·원래 슬롯 번호가 빠져 있어 이 형식으로 임의 변환하면 통계가 부정확해집니다.

## 중단과 진행 상황

Ctrl+C는 처리 중인 작업을 마친 뒤 중단합니다. 강제 종료된 경우에도 마지막 커밋부터 `resume`으로 이어집니다. LCU 재개에는 같은 로그인 계정이 필요합니다. LCU의 최근 경기 목록은 시간에 따라 이동할 수 있으므로 중단이 길어졌으면 완료 후 새로 `current`를 실행해 최신 페이지를 확인할 수 있습니다. `abandon`은 사용자가 남은 작업을 폐기할 때 사용하며 이미 저장된 경기는 보존합니다.

다른 터미널에서 `status`로 현재 또는 마지막 작업을 조회합니다. `pending`은 미처리 작업, `added`는 새로 저장한 경기, `repeated_refs`는 이번 탐색에서 반복 발견한 경기 ID, `duplicates`는 이전 실행에서 이미 저장한 경기입니다. `missing`은 없는 목록·상세, `invalid`와 `rejections`는 검증에서 제외된 작업 수와 사유입니다. 갑작스러운 프로세스 종료 시 마지막 기록이 `running`일 수 있습니다. `active`는 재개할 수 있는 작업이 있다는 뜻입니다.

LCU 요청은 같은 수집 DB에서 요청 시작 시각 사이에 최소 0.01초를 두고 순차 처리합니다. 401·403과 통신 오류에서는 현재 실행을 중단하고 자동 우회나 재시도를 하지 않습니다. 401은 로그인 세션을 확인하고, 403은 권한 범위가 확인된 뒤에만 재개하세요. 400·404·500은 해당 목록·상세를 누락으로 건너뛰고 다음 작업을 이어갑니다. 429는 `Retry-After` 대기 시각을 DB에 저장하고, 간격이 0.5초보다 짧으면 0.5초로 올린 뒤 이어서 요청합니다. 이미 0.5초인데 다시 429면 중단합니다. 유효한 대기 시간이 없으면 60초를 적용합니다. 이 간격은 프로그램의 기본값이며 Riot이 보장하는 LCU 할당량은 공개 문서에서 확인되지 않았습니다.

## 저장과 공급원 확장

검증기는 KR, 큐 2400, KIWI, 경기 버전, 고유 참가자 10명, 팀별 5명과 일관된 승패를 확인합니다. 증강 필드가 전부 누락된 참가자는 자료 미확인으로 제외하고, 명시적인 0은 빈 슬롯으로 처리합니다. 끝템은 `item0`~`item6`이며 구매 순서가 아니라 경기 종료 인벤입니다. 0과 누락은 빈 칸입니다. 통계 DB는 경기·참가자 번호·팀·챔피언·승패·계정 해시·증강 슬롯·끝템 칸과 ID를 보관합니다. 원본 JSON, PUUID, 이름, 태그는 경기 테이블에 쓰지 않습니다. 이 스키마 이전의 경기는 템 행이나 계정 해시가 없습니다. 계정 해시는 PUUID의 SHA-256이며 작업 큐·시드와 별도로 참가자 행에 남습니다. 입력 아카이브 파일은 운영자가 별도로 보관·삭제합니다.

SQLite의 경기 키는 `(platform, game_id)`입니다. 상세 저장과 후속 참가자 등록, 작업 완료는 한 트랜잭션에서 처리합니다. 원본 버전의 앞 두 숫자(예: `16.22.123 → 16.22`)로 집계합니다. `stats`의 증강 `holders`는 해당 챔피언으로 그 증강을 보유한 참가 관측 수입니다. 아이템 `holders`도 같습니다. 한 참가자의 여러 칸에 같은 증강이나 같은 템이 있어도 한 번 셉니다. 선택지 제시 횟수와 템 구매 순서는 경기 결과에서 알 수 없습니다.

새 공급원은 `src/application/collect-matches.ts`의 `CollectionSource`를 구현합니다. `history`는 경기 ID 목록과 다음 페이지, `detail`은 공급원 중립적인 `MatchSample`과 해당 공급원에서 탐색할 수 있는 계정 참조를 반환합니다. 권한 거부·통신 오류는 예외로 전달하고, 누락은 `null`로 전달합니다. 공급원을 CLI에 등록할 때 공급원 이름과 재개에 필요한 위치도 연결합니다. 경기 검증, 작업 큐, 중복 제거, 패치 집계는 같은 구현을 사용합니다.

## 접근 권한과 정책

현재 로그인 계정의 전적을 볼 수 있는 세션 권한과, 비가입자의 전적을 연쇄 조회해 통계 제품에 사용할 권한은 별도입니다. Riot은 LCU 사용 엔드포인트와 용도를 제품 등록에 명시하도록 안내합니다. KR 비가입자 전적의 대규모 조회·보관·공개 범위는 제품 단위로 확인해야 합니다. Match-V5에서 증바람 상세가 403을 반환하는 사례는 Riot이 의도된 동작으로 종결했습니다. [LCU 안내](https://developer.riotgames.com/docs/lol#league-client-api) · [제품 등록 정책](https://developer.riotgames.com/policies/general#product-registration) · [Riot 이슈 #1109](https://github.com/RiotGames/developer-relations/issues/1109)

Riot은 앱·웹·오버레이의 증강 승률 표시를 금지합니다. 수집기 `stats` 출력은 챔피언별 참가·승리 건수와 증강별 보유 건수입니다. Pengu 화면의 승률 숫자는 수집 집계입니다. [LoL 개발자 정책](https://developer.riotgames.com/docs/lol#developer-api-policy)
