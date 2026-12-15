<p align="center">
  <img src="assets/icons/pengu_icon.png" width="96" alt="Pengu" />
</p>

<h1 align="center">Pengu</h1>

<p align="center">
  아수라장 증강 오버레이 · 한국 서버 통계<br/>
  <a href="https://pengu-site.pages.dev">펭구지지</a>
</p>

<p align="center">
  <img src="docs/banner.svg" alt="" width="720" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-0b1018?style=flat-square&logo=windows&logoColor=white" alt="Windows" />
  <img src="https://img.shields.io/badge/Electron-0b1018?style=flat-square&logo=electron&logoColor=47848F" alt="Electron" />
  <img src="https://img.shields.io/badge/TypeScript-0b1018?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
</p>

## 기능

| 오버레이 | 앱 | 사이트 |
| :---: | :---: | :---: |
| 증강 선택에 S · A · B · C | 챔피언 보드, 초성·영타 검색 | 통계, 아수라장 전적 검색 |
| 클릭은 게임으로 통과 | 스킬, 코어, 증강, 아이템 툴팁 | [펭구지지](https://pengu-site.pages.dev) |

증강은 **S / A / B / C**, 챔피언은 **1 / 2 / 3 / 4**입니다. 승률 숫자는 게임에 띄우지 않습니다.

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

통계 JSON은 Cloudflare `https://pengu-stats.pages.dev`입니다. 수집기는 [docs/collector.md](docs/collector.md)를 보면 됩니다.

## 구조

의존성은 바깥에서 안으로만 향합니다.

| 레이어 | 역할 |
| :--- | :--- |
| `presentation` | Electron 창, 오버레이, 설정 |
| `application` | 동기화, 등급 조회, 상세 |
| `infrastructure` | 클라이언트, 캐시, 수집 DB |
| `domain` | 등급 · 챔피언 · 검색 규칙 |

아이콘·폰트·설명은 앱에 들어 있어서, 인터넷이 잠깐 없어도 보드는 열립니다.
