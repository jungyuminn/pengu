<p align="center">
  <img src="assets/images/splash_image.png" width="380" alt="Pengu" />
</p>

<p align="center">
  아수라장 증강 오버레이 · 한국 서버 통계<br/>
  <a href="https://pengu-site.pages.dev">펭구지지</a>
</p>

**오버레이** — 증강 선택에 S · A · B · C. 클릭은 게임으로 통과합니다.  
**앱** — 챔피언 보드, 초성·영타 검색, 스킬·코어·증강.  
**사이트** — [펭구지지](https://pengu-site.pages.dev)에서 통계와 아수라장 전적 검색.

증강은 S / A / B / C, 챔피언은 1 / 2 / 3 / 4입니다. 승률 숫자는 게임에 띄우지 않습니다.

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
