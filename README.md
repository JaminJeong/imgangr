# 임장기록 🏘️

구(區) 단위 아파트 임장을 위한 위치 기반 트래킹 앱.

GPS로 이동 경로를 기록하고, 현장에서 메모·사진·매물정보·평가·음성을 지도 위에 남깁니다.

> 📖 **사용자 매뉴얼**: [docs/manual/README.md](docs/manual/README.md) — 앱 안에서는 하단 메뉴 **매뉴얼**(`web/manual/`)에서 검색·체크리스트가 포함된 웹 버전을 볼 수 있습니다.
> 실행·배포 등 개발자용 사용법은 [docs/usage.md](docs/usage.md)를 참고하세요.

## 프로젝트 구조

```
imgangr/
├── web/        # 웹 앱 (Vanilla JS + Leaflet.js)
│   └── manual/ # 웹 매뉴얼 (앱 하단 메뉴에서 연결)
├── tests/      # 계산 · 규제 · 비교 모듈 단위 테스트 (node --test)
├── docker/     # Docker Compose 설정
└── docs/       # 문서 (사용자 매뉴얼: docs/manual/)
```

---

## 웹 앱 실행

### Docker Compose (권장)

```bash
git clone https://github.com/your-username/imgangr.git
cd imgangr/docker
docker compose up -d
# → http://localhost:8080
```

포트 변경:

```bash
PORT=3000 docker compose up -d
```

### 로컬 직접 실행

```bash
cd web
python3 -m http.server 8080
# → http://localhost:8080
```

> **HTTPS 필요**: GPS·카메라·마이크는 HTTPS 또는 localhost에서만 동작합니다.

---

## 주요 기능

| 기능 | 설명 |
|------|------|
| 📍 경로 추적 | 구 단위 GPS 이동 경로 실시간 기록 |
| 📝 메모 | 위치에 텍스트 메모 첨부 |
| 🗺️ 지도 핀 · 메모 | 지도를 탭해 원하는 장소에 핀을 찍고 바로 메모 기록 (진행 중 임장은 물론, 지난 임장 상세보기에서도 추가 가능) |
| 📸 사진 | 카메라/갤러리 사진 + 위치 태깅, 지도 위에 사진 썸네일 핀으로 표시 |
| 🏠 매물 | 단지명·동·층·공급면적·매매가·전세가·방향 기록. 입력하는 동안 **평단가·전세가율·갭** 자동 계산, 입력 실수 경고 |
| 🏢 단지 체크리스트 | 단지명·세대수·준공연도·용적률 등 기본 정보 + 외관/관리·커뮤니티·입지·조망 항목을 **좋음·보통·나쁨** 3단으로 평가 |
| ⭐ 평가 | 교통·학군·편의시설·소음·주차·일조량·조망 점수 + 입지 등급(직장·교통·학군·환경·공급 S~C) |
| 🚧 규제지역 표시 | 임장 지역이 토지거래허가구역·조정대상지역·투기과열지구인지 배지로 표시, 지정 기간 만료 임박 알림 |
| 📊 매물 비교 | 모든 임장의 매물을 한 표에서 비교(평단가 최저·전세가율 최고·갭 최소 표시), CSV로 내보내기 |
| 🎙️ 음성 | 현장 음성 메모 녹음 |
| 📚 아카이브 | 과거 임장 검색 및 경로 재확인 |
| 💾 백업/공유 | 계정 없이 파일로 백업·복원, 메일 등으로 공유 |

---

## 기술 스택

### Web
- **지도**: [Leaflet.js](https://leafletjs.com/) + OpenStreetMap
- **저장소**: IndexedDB
- **서버**: nginx (Docker)

---

## 문서

- [서비스 기획서](docs/service-plan.md)
- [사용자 매뉴얼](docs/manual/README.md) · 웹 버전: `web/manual/`
- [사용법 가이드](docs/usage.md)
- [프로젝트 구조](docs/project-structure.md)
- [아키텍처](docs/architecture.md)
- [프론트엔드 기술 명세서](docs/frontend.md)
- [백엔드 & 인프라 기술 명세서](docs/backend.md)
- [데이터 모델](docs/data-model.md)
- [배포 및 데이터 백업/공유 가이드](docs/backup-and-deploy.md)
- [모바일 UI 개선 기획서](docs/mobile-ui-plan.md)
- [아파트 가격·통계 데이터 소스 조사](docs/price-data-sources.md)
- [apt_report 저장소 검토 — 반영한 기능](docs/apt-report-review.md)
- [비전공자를 위한 용어 설명서](docs/glossary.md)

---

## 테스트

계산·규제·비교 모듈은 화면 없이 테스트합니다. 의존성 설치 없이 Node 내장 테스트 러너로 실행합니다.

```bash
node --test
```

---

## 라이선스

MIT
