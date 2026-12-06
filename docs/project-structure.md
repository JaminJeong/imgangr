# 프로젝트 구조 (Project Structure)

본 문서는 **임장기록 (Imgangr)** 저장소의 전체 디렉토리 및 파일 구성, 각 구성 요소의 역할과 책임을 기술합니다.

---

## 1. 전체 디렉토리 트리

```
imgangr/
├── .github/
│   └── workflows/
│       └── deploy-pages.yml    # GitHub Pages 자동 배포 워크플로 (web/ 변경 시 트리거)
│
├── docker/                     # Docker Compose 실행 환경
│   └── docker-compose.yml      # 웹 앱 컨테이너 서비스 정의 (포트, 헬스체크, 재시작)
│
├── web/                        # 웹 클라이언트 및 Nginx 정적 서빙
│   ├── index.html              # 단일 페이지 애플리케이션(SPA) 진입점 마크업
│   ├── .nojekyll               # GitHub Pages가 Jekyll 처리를 건너뛰게 하는 빈 파일
│   ├── Dockerfile              # 경량 Nginx 기반 컨테이너 빌드 정의
│   ├── nginx.conf              # Nginx 웹 서버 설정 (Gzip, 캐싱, SPA 라우팅)
│   ├── css/
│   │   └── style.css           # 모바일 퍼스트 반응형 스타일 & 디자인 시스템 토큰
│   └── js/
│       ├── storage.js          # IndexedDB 로컬 영속화 계층
│       ├── checklist.js        # 단지 체크리스트 항목 스키마 (APT_CHECKLIST_SCHEMA), 3단 평가 값
│       ├── grades.js           # 입지 등급(S~C) 항목과 기준표
│       ├── priceCalc.js        # 매물 가격 해석 · 평단가/전세가율/갭 계산 · 표기 · 입력 검증
│       ├── regulations.js      # 규제지역 데이터(토허·조정·투기)와 조회
│       ├── compare.js          # 매물 비교표 모델 · 정렬 · CSV 내보내기
│       ├── tracker.js          # Geolocation 기반 GPS 추적 및 거리 계산
│       ├── mapManager.js       # Leaflet.js 지도 엔진 인스턴스 관리
│       ├── backup.js           # 파일 백업/복원, 로컬 폴더 저장, 공유하기
│       └── app.js              # 전역 상태, 뷰 전환, UI 이벤트 컨트롤러
│
├── tests/                      # 순수 함수 단위 테스트 (node --test, 의존성 없음)
│   ├── priceCalc.test.js
│   ├── regulations.test.js
│   └── compare.test.js         # 비교 · 체크리스트 · 입지 등급
│
├── docs/                       # 프로젝트 기술 및 기획 문서
│   ├── service-plan.md         # 서비스 기획서 및 로드맵
│   ├── usage.md                # 실행 및 사용법 가이드
│   ├── architecture.md         # 전체 시스템 아키텍처
│   ├── data-model.md           # 데이터 모델 및 스토리지 명세
│   ├── frontend.md             # 프론트엔드 기술 명세서
│   ├── backend.md              # 백엔드 & 인프라 기술 명세서
│   ├── backup-and-deploy.md    # 배포 및 데이터 백업/공유 가이드
│   ├── mobile-ui-plan.md       # 모바일 UI 개선 기획서
│   ├── price-data-sources.md   # 아파트 실거래가·호가·주택 통계 데이터 소스 조사
│   ├── apt-report-review.md    # apt_report 저장소 검토 — 반영한 기능과 보류한 기능
│   ├── glossary.md             # 비전공자를 위한 용어 설명서
│   └── project-structure.md    # 프로젝트 구조 (본 문서)
│
├── .gitignore                  # Git 버전 관리 제외 규칙
├── TASK.md                     # 배포 및 백업/공유 기능 작업 체크리스트
└── README.md                   # 프로젝트 개요 및 빠른 시작 안내
```

---

## 2. 디렉토리 및 파일별 세부 역할

### 2.1 루트 디렉토리 (`/`)
- **`README.md`**: 프로젝트 소개, 주요 기능 요약, 실행 명령어, 문서 인덱스를 제공하는 메인 안내서입니다.
- **`.gitignore`**: 빌드 산출물, 환경변수, OS 캐시 파일(`.DS_Store` 등)의 버전 관리 제외를 정의합니다.

### 2.2 Docker 디렉토리 (`docker/`)
- **`docker-compose.yml`**:
  - `web` 서비스를 컨테이너로 빌드 및 실행합니다.
  - 기본 포트 `8080` (환경변수 `${PORT}`로 가변 설정 지원)을 호스트와 매핑합니다.
  - 컨테이너 헬스체크(`wget`) 및 자동 재시작(`restart: unless-stopped`)을 보장합니다.

### 2.3 웹 애플리케이션 디렉토리 (`web/`)
순수 웹 표준 기술(HTML5, CSS3, Vanilla JavaScript)과 가벼운 Nginx 서버로 구성되어 있습니다.

| 파일 / 폴더 | 책임 및 역할 |
|------------|-------------|
| `Dockerfile` | Alpine Linux 기반 Nginx 1.27 이미지에 정적 파일을 복사하고 헬스체크를 설정하는 도커 명세 |
| `nginx.conf` | Gzip 압축, 에셋 캐시(7일), SPA 라우팅 폴백(`try_files`), 보안 파일 접근 차단 설정 |
| `index.html` | SPA 구조의 모든 뷰(홈, 추적, 기록 목록, 상세)와 바텀시트 모달을 포함하는 단일 마크업 |
| `.nojekyll` | GitHub Pages 배포 시 Jekyll 처리를 건너뛰도록 하는 빈 마커 파일 |
| `css/style.css` | CSS Custom Properties 기반 디자인 토큰, Flex/Grid 레이아웃, 모바일 바텀시트 및 반응형 스타일 |
| `js/storage.js` | 브라우저 `IndexedDB`(`imgangr_db`)를 Promise 기반으로 래핑한 로컬 CRUD 데이터 계층 |
| `js/checklist.js` | 🏢 단지 체크리스트 탭의 항목(기본정보/외관·관리/커뮤니티/입지/조망) 스키마, 좋음·보통·나쁨 3단 평가 값과 예전 기록 읽기 |
| `js/grades.js` | ⭐ 평가 탭의 입지 등급(직장·교통·학군·환경·공급, S~C) 항목과 수도권 기준표 |
| `js/priceCalc.js` | 자유 입력 가격을 만원 단위로 해석, 평단가·전세가율·갭 계산, 억/㎡(평) 표기, 입력 실수 경고, 최적값 찾기 (순수 함수) |
| `js/regulations.js` | 토지거래허가구역·조정대상지역·투기과열지구 데이터와 지역명 찾기, 유효·만료 판단, 만료 임박 조회 (순수 함수) |
| `js/compare.js` | 매물 비교표의 열 모델, 정렬, 토허 지역을 뺀 최적값 계산, CSV 내보내기 (순수 함수) |
| `js/tracker.js` | `navigator.geolocation` 위치 수신, 50m 노이즈 필터, 3m 이동 필터, Haversine 거리 계산 |
| `js/mapManager.js` | `Leaflet.js` 기반 지도 생성, 실시간 경로 폴리라인 렌더링, 커스텀 마커 핀 제어(사진 썸네일 핀, 지도 탭 임시 핀 포함) |
| `js/backup.js` | 백업 파일 조립/복원, 다운로드·File System Access API 로컬 폴더 저장, Web Share API 공유 |
| `js/app.js` | 앱 전역 상태(`State`) 관리, 화면 전환, 녹음/사진 미디어 처리, 폼 검증, 이벤트 바인딩 |

### 2.4 문서 디렉토리 (`docs/`)

| 문서 파일 | 주요 내용 |
|----------|-----------|
| [`service-plan.md`](service-plan.md) | 서비스 기획 배경, 문제 정의, 사용자 페르소나, 핵심 가치 제안, MoSCoW 로드맵 |
| [`usage.md`](usage.md) | 로컬 및 모바일 접속 실행법, 화면별 상세 사용 매뉴얼, 권한 설정 및 팁 |
| [`architecture.md`](architecture.md) | 전체 소프트웨어 아키텍처 다이어그램, 레이어 분리 원칙, 데이터 흐름, 오프라인 전략 |
| [`data-model.md`](data-model.md) | IndexedDB 스토어 구조(Session, Marker, Point), 필드 정의 및 백엔드 스키마 매핑 |
| [`frontend.md`](frontend.md) | 프론트엔드 핵심 기술, Web API(GPS, IDB, Audio, File) 활용법, 모듈 인터페이스 |
| [`backend.md`](backend.md) | 현재의 Nginx/Docker 서빙 구조 분석, HTTPS 배포 가이드, v2 클라우드 백엔드 설계 |
| [`backup-and-deploy.md`](backup-and-deploy.md) | GitHub Pages 배포 방법, 파일 백업/복원, 로컬 폴더 저장, 메일 등으로 공유 |
| [`mobile-ui-plan.md`](mobile-ui-plan.md) | 데스크톱 프레임 처리, Safe Area(노치/홈 인디케이터) 대응 등 모바일 UI 개선 내역 |
| [`price-data-sources.md`](price-data-sources.md) | 실거래가·단지 기본정보·공시가격·주택 통계 공식 API 및 호가(매물가) 관련 유료/비공식 서비스 조사 |
| [`apt-report-review.md`](apt-report-review.md) | apt_report 저장소 검토: 임장기록의 빈틈, 반영한 7개 기능과 근거, 보류·제외한 기능, 규제 데이터의 한계 |
| [`glossary.md`](glossary.md) | 비전공자/입문자를 위한 프론트엔드 & 백엔드 핵심 용어 설명 및 일상 비유 |
| [`project-structure.md`](project-structure.md) | 저장소 전체 파일/폴더 트리 및 구성 요소별 책임 명세 (본 문서) |
