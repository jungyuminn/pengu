<p align="center">
  <img src="assets/images/splash_image.png" width="220" alt="Pengu" />
</p>

<p align="center">
  <b>Pengu</b> · 아수라장 증강 오버레이<br/>
  <a href="https://pengu-site.pages.dev">펭구지지</a>
</p>

<p align="center">
  <img src="docs/readme/overlay.png" alt="증강 선택 오버레이" width="720" />
</p>

증강 고를 때 S · A · B · C. 클릭은 게임으로 통과합니다.

<p align="center">
  <img src="docs/readme/site.png" alt="펭구지지 챔피언 통계" width="720" />
</p>

한국 서버 통계와 아수라장 전적 검색은 [펭구지지](https://pengu-site.pages.dev)입니다.

<p align="center">
  <img src="docs/readme/search.png" alt="아수라장 전적 검색" width="720" />
</p>

## 시작

Windows, Node.js 20 이상이 필요합니다.

```bash
npm install
npm start
```

```bash
npm test
npm run typecheck
```

통계는 `https://pengu-stats.pages.dev`입니다. 수집기는 [docs/collector.md](docs/collector.md).

## 구조

`presentation` → `application` → `infrastructure` → `domain`  
의존성은 바깥에서 안으로만 향합니다.
