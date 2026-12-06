# 프론트엔드 기술 명세서 (Frontend Specification)

본 문서는 **임장기록(Imgangr)** 웹 애플리케이션의 프론트엔드 아키텍처, 핵심 기술 스택, Web API 활용법, 모듈 구조 및 최적화 전략을 상세히 기술합니다.

---

## 1. 프론트엔드 개요 및 설계 철학

### 1.1 설계 철학
- **빌드리스(No-Build) & 의존성 최소화**: 복잡한 번들러(Webpack, Vite 등)나 무거운 프레임워크(React, Vue 등) 없이 표준 웹 기술(HTML5, CSS3, Vanilla ES6+ JS)만으로 구동되어, 환경 제약 없이 언제 어디서나 가볍고 빠르게 배포 및 유지보수가 가능합니다.
- **오프라인 우선(Offline-First)**: 네트워크 연결이 불안정한 현장(지하, 신축 공사현장, 음영 지역)에서도 끊김 없이 위치를 추적하고 데이터를 기록할 수 있도록 모든 데이터를 클라이언트 브라우저 로컬 스토리지(IndexedDB)에 우선 영속화합니다.
- **모바일 퍼스트(Mobile-First) 현장 특화 UI**: 한 손으로 이동하면서도 조작이 용이하도록 하단 네비게이션, 바텀시트 모달, 큼직한 터치 타깃, 직관적인 제스처 및 즉각적인 인터랙션을 제공합니다.

---

## 2. 기술 스택 (Tech Stack)

| 구분 | 기술 / 라이브러리 | 버전 / 출처 | 도입 목적 |
|------|------------------|------------|-----------|
| **코어 언어** | HTML5, CSS3, JavaScript | ES2020+ (Vanilla) | 표준 웹 플랫폼 지원, 무빌드 가벼운 런타임 |
| **지도 엔진** | Leaflet.js | v1.9.4 (CDN) | 오픈소스 경량 웹 지도 렌더링, 모바일 터치 최적화 |
| **지도 타일** | OpenStreetMap (OSM) | Standard Tile Layer | 무료 오픈소스 지도 타일 서빙 |
| **지적편집도** | 브이월드(V-World) WMS | 1.3.0 (사용자 발급 API 키 필요) | 토지 경계·지목 오버레이, 네이버/카카오 지도 스타일 토글 |
| **로컬 데이터베이스**| IndexedDB API | Browser Native | 대용량 세션 경로, 마커 데이터, 미디어 Base64 저장 |
| **위치 추적** | Geolocation API | Browser Native | 실시간 GPS 이동 경로 트래킹 |
| **미디어 레코딩** | MediaDevices & MediaRecorder API | Browser Native | 현장 음성 녹음 (audio/webm) |
| **파일 입출력** | File & FileReader API | Browser Native | 현장 사진 업로드 및 DataURL 인코딩 |

---

## 3. 핵심 Web API 활용 상세

### 3.1 Geolocation API (`navigator.geolocation`)
현장 이동 동선을 실시간으로 수집하고 거리와 시간을 계산하는 핵심 엔진입니다.

- **`watchPosition(successCallback, errorCallback, options)`**:
  - `enableHighAccuracy: true`: GPS 센서를 활성화하여 최상의 위치 정확도를 확보합니다.
  - `maximumAge: 3000`: 최근 3초 이내에 캐시된 위치 정보를 허용하여 배터리 소모를 최적화합니다.
  - `timeout: 10000`: 10초 이내에 응답이 없을 경우 타임아웃 오류를 처리합니다.
- **노이즈 필터링 알고리즘**:
  - **정확도 필터**: `coords.accuracy > 50`인 경우(오차 50m 초과 수신값) 빌딩 숲 등에서의 GPS 튐 현상으로 간주하여 경로에서 제외합니다.
  - **최소 이동 거리 필터 (3m)**: 정지해 있을 때 미세한 GPS 오차로 인해 이동 거리가 누적되는 문제를 방지하기 위해 직전 좌표와의 거리가 3m 미만인 경우 기록하지 않습니다.
- **Haversine 공식 (거리 계산)**:
  - 구면 좌표계(위도/경도) 상에서 대원거리(Great-Circle Distance)를 구하는 공식을 구현하여 세션 이동 거리를 미터(m) 단위로 정확히 누적합니다.

$$d = 2R \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta \text{lat}}{2}\right) + \cos(\text{lat}_1)\cos(\text{lat}_2)\sin^2\left(\frac{\Delta \text{lng}}{2}\right)}\right)$$

### 3.2 IndexedDB API (`Storage`)
서버 통신 없이 브라우저 내부에 구조화된 트랜잭션 데이터를 안전하게 보관합니다.

- **데이터베이스 사양**:
  - DB Name: `imgangr_db`, Version: `1`
  - Object Stores:
    - `sessions`: 기본키 `id`, 인덱스 `date` (임장 세션 메타데이터 및 전체 경로 Point 배열 보관)
    - `markers`: 기본키 `id`, 인덱스 `sessionId` (각 세션에 종속된 6종의 현장 마커 데이터 보관)
- **트랜잭션 및 비동기 처리**:
  - `Promise` 래퍼 패턴을 적용하여 비동기 `IDBRequest` 콜백을 모던 async/await 구문으로 편리하게 제어합니다.
  - **세션 삭제 시 캐스케이딩(Cascading) 처리**: `IDBKeyRange.only(id)` 기반 인덱스 커서를 열어 세션에 속한 모든 마커를 트랜잭션 내에서 일괄 삭제합니다.

### 3.3 MediaDevices & MediaRecorder API
현장의 분위기, 소음, 실시간 생각을 음성으로 신속하게 남기기 위한 오디오 인터페이스입니다.

- **마이크 권한 획득**: `navigator.mediaDevices.getUserMedia({ audio: true })`
- **스트림 인코딩**: `mimeType`을 지정하지 않고 브라우저 기본 지원 코덱으로 청크를 수집합니다. iOS Safari는 14.5부터 `MediaRecorder`를 지원하지만, 18.4(2025-03) 이전 버전은 `audio/webm`을 생성하지 못하고 MP4/AAC 컨테이너만 지원하므로 재생 호환성이 필요하면 `MediaRecorder.isTypeSupported()`로 사전 분기하는 것이 안전합니다.
- **DataURL 변환**: 녹음 완료 후 `Blob` 데이터를 `FileReader.readAsDataURL()`을 통해 Base64 문자열로 인코딩하여 IndexedDB에 영구 보관합니다.

### 3.4 File & FileReader API
사진 촬영 및 갤러리 업로드를 처리합니다.

- `<input type="file" accept="image/*" capture="environment">`: 모바일 환경에서 후면 카메라 즉시 구동 및 갤러리 선택을 지원합니다.
- `FileReader.readAsDataURL()`을 통해 이미지 파일을 Base64 문자열로 변환하고 프리뷰와 함께 저장합니다.

---

## 4. 프론트엔드 아키텍처 및 모듈 구조

```
web/
├── index.html          # 진입점 (단일 페이지 뷰 및 모달 템플릿 마크업)
├── css/
│   └── style.css       # 디자인 토큰, 레이아웃, 모달/바텀시트, 지도 커스텀 스타일
└── js/
    ├── storage.js      # [Data Layer] IndexedDB Promise 래퍼 인터페이스
    ├── config.js       # [Data Layer] 브이월드 API 키 등 localStorage 기반 로컬 설정
    ├── checklist.js    # [Data Layer] 단지 체크리스트 항목 스키마 (APT_CHECKLIST_SCHEMA), 3단 평가 값
    ├── grades.js       # [Data Layer] 입지 등급(S~C) 항목과 기준표
    ├── regulations.js  # [Data Layer] 규제지역 데이터와 조회 (순수 함수)
    ├── priceCalc.js    # [Service Layer] 가격 해석 · 평단가/전세가율/갭 계산 · 표기 · 입력 검증 (순수 함수)
    ├── compare.js      # [Service Layer] 매물 비교표 모델 · 정렬 · CSV (순수 함수)
    ├── tracker.js      # [Service Layer] GPS 트래커, 필터링, Haversine 거리 계산
    ├── mapManager.js   # [Service Layer] Leaflet.js 지도 인스턴스 라이프사이클 관리
    ├── backup.js       # [Service Layer] 파일 백업/복원, 로컬 폴더 저장, Web Share 공유
    └── app.js          # [Controller Layer] 전역 상태, 라우팅, UI 렌더링, 이벤트 바인딩
```

### 4.1 모듈별 책임과 인터페이스

#### 1) `storage.js` (`Storage` 객체)
- **책임**: IndexedDB 연결 수립, 스키마 마이그레이션, CRUD 트랜잭션 보장
- **주요 메서드**:
  - `init()`: DB 오픈 및 오브젝트 스토어/인덱스 생성
  - `saveSession(session)`, `getSessions()`, `getSession(id)`, `deleteSession(id)`
  - `saveMarker(marker)`, `getMarkersBySession(sessionId)`, `getAllMarkers()`, `deleteMarker(id)`

#### 2) `tracker.js` (`Tracker` 객체)
- **책임**: Geolocation API 관리, 좌표 필터링, 거리/시간 포맷팅
- **주요 메서드**:
  - `start(onPositionUpdate, onError)`: 연속 위치 추적 개시
  - `stop()`, `pause()`, `resume(onPositionUpdate, onError)`: 추적 라이프사이클 제어
  - `haversine(lat1, lng1, lat2, lng2)`: 두 지점 간 거리 계산
  - `calcTotalDistance(route)`: 전체 경로 포인트 배열 누적 거리 계산
  - `formatDistance(meters)`, `formatDuration(ms)`: 사람 친화적 텍스트 변환

#### 3) `mapManager.js` (`MapManager` 객체)
- **책임**: Leaflet 지도 인스턴스 생성, 마커 렌더링, 폴리라인 갱신
- **주요 메서드**:
  - `initTrackMap(containerId, center, onMapClick)`: 실시간 추적용 지도 생성 및 OpenStreetMap 타일 세팅. `onMapClick(latlng)`은 지도를 탭했을 때 호출되어 그 좌표에 기록 추가 모달을 연다.
  - `updateTrackPosition(point, route)`: 사용자 현재 위치 마커 이동, 실시간 폴리라인 연장, 뷰 이동(`panTo`)
  - `addTrackMarker(marker, onClick)`, `removeTrackMarker(markerId)`: 현장 마커 아이콘 생성 및 지도 추가/제거
  - `initDetailMap(containerId, session, markers, onMarkerClick, onMapClick)`: 완료된 세션 지도 렌더링, 시작(S)/종료(E) 마커, 경로 바운드 피팅(`fitBounds`). `onMapClick`으로 지도 탭 시 새 기록을 추가할 수 있다.
  - `addDetailMarker(marker, onClick)`, `removeDetailMarker(markerId)`: 상세 지도에 마커를 동적으로 추가/제거 (지도 탭으로 기록을 추가·삭제할 때 사용)
  - `showPendingPin(mapKind, lat, lng)` / `clearPendingPin(mapKind)`: 지도를 탭해 위치를 지정한 뒤 저장 전까지 보여주는 임시 핀(맥동 애니메이션) 표시/제거
  - `_makeMarkerIcon(marker)`: 마커 타입별 핀 아이콘 생성. `type === 'photo'`이고 사진이 있으면 이모지 대신 **첫 번째 사진을 배경으로 하는 썸네일 핀**을 만들어 지도와 사진을 직접 연결한다.
  - `setCadastralVisible(mapKind, visible, apiKey)`: 브이월드 WMS(`lp_pa_cbnd_bonbun,lp_pa_cbnd_bubun`) 지적편집도 레이어를 `L.tileLayer.wms()`로 추가/제거. 별도 화면 없이 기존 지도 위에 오버레이하는 방식이라 네이버/카카오 지도의 지적편집도 토글과 동일하게 동작한다.
  - `invalidateTrackMap()`: 컨테이너 크기 재계산 (뷰 전환 시 타일 깨짐 방지)

#### 4) `checklist.js` (`APT_CHECKLIST_SCHEMA` 배열)
- **책임**: 🏢 단지 체크리스트 탭의 항목 정의를 데이터로 선언 (UI는 `app.js`가 이 스키마로부터 동적으로 그린다)
- **구조**: 그룹(`key`, `title`) 배열이며, 그룹은 텍스트/선택 입력 필드 배열(`fields`) 또는 평가 항목 배열(`checks`) 중 하나를 가진다.
- **3단 평가**: 평가 항목은 `CHECK_LEVELS`(좋음 `good` · 보통 `mid` · 나쁨 `bad`) 중 하나로 저장하고, 고르지 않은 항목은 저장하지 않는다. `normalizeCheckValue()`가 예전 체크박스 기록(`true`/`false`)을 `good`/미평가로 읽고, `countCheckLevels()`가 요약 개수를 센다.
  - `basic`(단지 기본 정보, `fields`), `exterior`/`community`/`location`/`environment`(각각 `checks`)
- 상세 항목 구성 근거는 [사용법 가이드 – 단지 체크리스트](usage.md#단지-체크리스트) 참고.

#### 5) 계산 · 규제 · 비교 모듈 (순수 함수)

apt_report 저장소의 규칙을 옮긴 모듈들이다(배경: [apt-report-review.md](apt-report-review.md)). DOM 을 만지지 않는 순수 함수라서 `tests/` 에서 Node 로 바로 테스트한다. 각 파일 끝의 `module.exports` 는 테스트용이고, 브라우저에서는 전역 객체로 쓴다.

- **`priceCalc.js` (`PriceCalc`)**
  - `parsePrice(text)`: `"15억 5,000"` · `"15.5억"` · `"8억5천"` · `"155000"` · `"5,500만"` → 만원 단위 숫자. 읽지 못하면 `null`
  - `pricePerPyeong(sale, supplyM2)`, `jeonseRatio(sale, jeonse)`, `gap(sale, jeonse)`, `summarize(aptData)`
  - `validate(sale, jeonse)`: 입력 실수 경고 문구 배열 (전세 ≥ 매매, 자릿수 의심)
  - `findBest(items, 'min'|'max')`: 최적값을 가진 key 집합 (동률 모두, 후보 2개 미만이면 빈 집합)
  - `formatEok`, `formatManwon`, `formatPerPyeong`, `formatPercent`, `formatM2WithPyeong`, `formatSize`
- **`regulations.js` (`Regulations`)**
  - `match(regionName)`: 자유 입력 지역명 → 규제 데이터의 지역 (`"분당"` → `"성남시 분당구"`)
  - `forRegion(regionName, date)`: `{ region, active, lapsed }` — 유효한 규제와, 데이터상 만료일이 지난 규제
  - `isToh(regionName, date)`, `expiringSoon(regionNames, date, within)`, `formatBadge(row)`
  - 데이터는 파일 위쪽 `REGULATION_GROUPS` 에 있다. 지정이 연장 · 해제되면 여기를 고친다.
- **`compare.js` (`Compare`)**
  - `buildColumns(entries, today)`: `{ marker, session }` 목록 → 비교표의 열 (지표 · 규제 상태 포함)
  - `sortColumns(columns, sortKey)`, `bestValues(columns)`(토허 지역 매물은 갭 최소에서 제외), `toCsv(columns)`
- **`grades.js`**: `LOCATION_GRADE_ITEMS`(항목과 기준표), `normalizeGrades()`

#### 6) `app.js` (`State` & UI 컨트롤러)
- **책임**: 전역 상태 관리, 뷰 라우팅, 폼 유효성 검사, 모달 제어, DOM 렌더링
- **전역 상태 (`State`)**:
  ```javascript
  const State = {
    currentView: 'home',           // 현재 활성 뷰 ('home' | 'track' | 'records' | 'compare' | 'detail')
    activeSession: null,          // 현재 진행 중인 세션 데이터
    trackingActive: false,        // 트래킹 동작 여부
    trackingPaused: false,        // 일시정지 여부
    sessionStartTime: null,       // 세션 시작 타임스탬프
    timerInterval: null,          // 경과 시간 타이머 인터벌
    pendingMarkerLatLng: null,    // 모달을 띄운 시점의 캡처 좌표(GPS 또는 지도 탭 좌표)
    currentDetailSession: null,   // 상세 뷰 대상 세션
    currentDetailMarkers: [],     // 상세 뷰 대상 마커 목록
    mediaRecorder: null,          // 오디오 레코더 인스턴스
    audioChunks: [],              // 오디오 데이터 청크
    isRecordingAudio: false,      // 녹음 진행 여부
    markerModalMode: 'track',     // 'track' | 'detail' — 기록 추가 모달이 진행 중 임장(GPS 버튼/지도 탭)인지, 지난 기록 상세보기(지도 탭)인지 구분
    compareEntries: [],           // 비교 화면에 올린 { marker, session } 목록 (모든 임장의 매물 기록)
    compareColumns: [],           // 지금 비교표에 보이는 열 (CSV 내보내기 대상)
    detailReturnView: 'records',  // 상세보기에서 ← 를 눌렀을 때 돌아갈 화면 ('records' | 'compare')
  };
  ```
- **`openMarkerModal({ mode, pos })`**: 기록 추가 모달을 여는 단일 진입점. `mode`가 `'track'`이면 현재 세션에, `'detail'`이면 상세보기 중인 세션에 마커를 추가한다. `pos`를 생략하면(추적 화면의 `+ 기록 추가` 버튼) 현재 GPS 좌표를, 지정하면(지도 탭) 그 좌표를 사용하고 임시 핀을 보여준다.

---

## 5. UI / UX 설계 및 구현

### 5.1 무해시(Hash-less) SPA 뷰 전환 메커니즘
브라우저의 URL 해시나 페이지 새로고침 없이 CSS 클래스 토글만으로 뷰를 전환합니다.
- `.view`: 기본적으로 `display: none`
- `.view.active`: `display: block` 또는 `flex`
- 네비게이션 동기화: 하단 바텀 네비게이션(`#bottom-nav`)은 지도 중심 집중 모드인 `track`(추적 중) 및 `detail`(상세보기) 화면에서는 자동으로 숨겨집니다.

### 5.2 반응형 및 모바일 인터랙션 최적화
- **SafeArea 대응**: `viewport-fit=cover` + `env(safe-area-inset-*)`로 노치·홈 인디케이터를 피해 헤더/하단 네비/바텀시트 패딩을 계산합니다.
- **데스크톱 프레임**: `body`에 `max-width: 480px`와 `transform`(fixed 요소의 컨테이닝 블록을 body로 재정의)을 적용해, 넓은 화면에서도 `.view`/`.bottom-nav`/`.modal`이 body 프레임 안에만 렌더링되도록 제한합니다. 상세 배경은 [모바일 UI 개선 기획서](mobile-ui-plan.md) 참고.
- **바텀시트 모달 (Bottom Sheet Modal)**:
  - 현장에서 한 손으로 쉽게 여닫을 수 있도록 하단에서 슬라이드 업되는 바텀시트 UI 적용 (`.modal-sheet`).
  - 드래그 핸들 디자인(`.modal-handle`)과 스크롤 영역 격리.
- **토스트 알림 (Toast System)**: 비동기 작업 결과나 사용자 경고를 상단 오버레이 토스트 형태로 노출 (`showToast(msg, type)`).

### 5.3 6가지 현장 마커 탭 인터페이스
1. **📝 메모 (`note`)**: 텍스트 빠른 입력
2. **📸 사진 (`photo`)**: 다중 이미지 파일 프리뷰 및 DataURL 변환. 저장 시 지도 핀 자체가 사진 썸네일로 렌더링되어 위치와 이미지를 직접 연결한다 (`MapManager._makeMarkerIcon`).
3. **🏠 매물 (`apt`)**: 단지명, 동, 층, 공급면적(㎡), 매매가, 전세가, 가격 구분, 방향, 특이사항 입력 폼. 가격 · 면적의 `input` 이벤트마다 `updateAptCalcBox()`가 평단가 · 전세가율 · 갭과 입력 실수 경고를 다시 그린다.
4. **🏢 단지체크 (`checklist`)**: `checklist.js`의 `APT_CHECKLIST_SCHEMA`로부터 동적으로 렌더링되는 폼(`renderChecklistForm()`). 기본정보 입력 필드 + 4개 항목군 3단 토글(총 19개) + 자유 메모로 구성. 토글은 `buildLevelToggle()`이 만드는 `aria-pressed` 버튼 묶음이고, 모달에 건 클릭 위임(`handleLevelToggleClick`)으로 처리한다.
5. **⭐ 평가 (`rate`)**: 교통, 학군, 편의시설, 소음, 주차, 일조량, 조망 7대 항목 5점 척도 슬라이더 + 입지 등급 토글(`renderGradeForm()`, 체크리스트와 같은 토글 부품)
6. **🎙️ 음성 (`voice`)**: 원터치 녹음 시작/중지 및 녹음 시간 카운터, 오디오 재생 프리뷰

### 5.4 매물 비교표와 규제 배지
- **비교 화면**(`#view-compare`, 하단 메뉴 `비교`): `renderCompareView()`가 `Storage.getAllMarkers()`로 모든 임장의 매물 마커를 모으고, `renderCompareTable()`이 지역 필터 · 정렬을 적용해 `buildCompareTableHtml(columns)`로 그린다. 같은 함수를 상세보기의 "이 임장의 매물 비교"(`renderDetailCompare()`, 매물 2개 이상일 때)도 쓴다.
- 표는 매물이 열, 지표가 행이다. 행 머리는 `position: sticky`로 왼쪽에 고정한다. 최적값은 색만으로 알리지 않고 ★ + 테두리 + 굵기로 표시한다.
- **규제 배지**: `buildRegChipsHtml(regionName)`이 추적 헤더 · 상세 헤더 · 임장 카드 · 비교표에 같은 배지를 그린다. 데이터상 만료일이 지난 규제는 점선 배지(`.reg-chip.lapsed`)로 구분한다.
- 사용자 입력(단지명 · 지역명 · 메모)은 항상 `escapeHtml()`을 거쳐 넣는다.

### 5.5 지도 탭으로 위치 지정 (Tap-to-Pin)
- 추적 지도(`#track-map`)와 상세보기 지도(`#detail-map`) 모두 Leaflet의 `map.on('click', ...)`으로 탭 좌표를 받아 기록 추가 모달을 연다. 마커 아이콘에는 `bubblingMouseEvents: false`를 지정해, 기존 마커를 탭했을 때 지도 클릭 이벤트가 중복 발생하지 않도록 한다.
- 좌표가 지정되면 `MapManager.showPendingPin()`이 맥동 애니메이션(`.map-pending-pin`, 기존 `.btn-record.recording`과 동일한 `@keyframes pulse` 재사용)의 임시 핀을 그려 저장 전 위치를 시각적으로 확인시켜 준다. 모달을 닫거나 저장하면 `clearPendingPin()`으로 제거된다.
- 상세보기 지도에서 탭하면 `openMarkerModal({ mode: 'detail', pos })`가 호출되어, 이미 종료된 세션에도 새 마커를 추가할 수 있다. 저장된 마커는 `MapManager.addDetailMarker()`로 지도에, 삭제 시 `removeDetailMarker()`로 지도에서 제거된다.

---

## 6. 성능 및 브라우저 호환성

### 6.1 성능 최적화 기법
1. **지도 컨테이너 레이아웃 재계산 (`invalidateSize`)**:
   - CSS `display: none` 상태였던 지도가 활성화될 때 타일 깨짐 현상을 방지하기 위해 `MapManager.invalidateTrackMap()`을 100~200ms 지연 호출하여 올바른 픽셀 크기를 인식하도록 처리.
2. **GPS 포인트 쓰로틀링 & 배터리 절약**:
   - `maximumAge` 옵션과 3m 이동 필터를 적용하여 불필요한 위치 수신 및 DOM 리페인팅을 차단.
3. **HTML 이스케이프 (`escapeHtml`)**:
   - 사용자 입력 텍스트(메모, 단지명, 특이사항 등)를 innerHTML에 바인딩할 때 XSS(Cross-Site Scripting) 취약점을 완벽 차단.

### 6.2 브라우저 호환성 및 보안 컨텍스트
- **보안 컨텍스트(HTTPS) 필수**:
  - `navigator.geolocation` 및 `navigator.mediaDevices.getUserMedia`는 W3C 보안 규격에 따라 **HTTPS** 또는 **localhost** 환경에서만 권한 팝업이 허용됩니다.
  - 사설 IP(예: `http://192.168.x.x:8080`)로 모바일에서 접속할 경우 브라우저 보안 정책상 위치와 마이크가 동작하지 않으므로, 개발/테스트 시 ngrok 또는 로컬 HTTPS 인증서 구성이 필요합니다.
