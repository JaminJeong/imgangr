# 데이터 모델 명세서 (Data Model Specification)

본 문서는 **임장기록 (Imgangr)** 애플리케이션의 클라이언트 로컬 저장소(IndexedDB) 스키마와 향후 클라우드 동기화를 위한 백엔드 데이터베이스 매핑 구조를 기술합니다.

---

## 1. 클라이언트 스토리지: IndexedDB

모든 현장 데이터는 브라우저 내장 NoSQL 스토리지인 **IndexedDB** (`imgangr_db`, version 1)에 즉시 트랜잭션 단위로 영속화됩니다.

### 1.1 Object Stores 요약

| Object Store | Primary Key | Indexes | 설명 |
|--------------|-------------|---------|------|
| `sessions` | `id` (String) | `date` | 구 단위 임장 세션 마스터 및 GPS 동선 좌표 배열 |
| `markers` | `id` (String) | `sessionId` | 세션에 종속된 6종의 현장 기록 (메모/사진/매물/단지체크리스트/평가/음성) |

### 1.2 브라우저별 저장 용량(Storage Quota) 한도

사진·음성을 Base64로 저장하는 특성상 IndexedDB 용량 한도를 인지하고 있어야 합니다.

| 브라우저 | 초기 할당량 | 확장 정책 |
|----------|------------|-----------|
| Chrome / Edge | 기기 디스크 여유 공간의 최대 60% (persistent 기준) | 별도 사용자 승인 없이 자동 확장, 시크릿 모드는 약 5%로 제한 |
| Safari (macOS/iOS) | 오리진당 약 1GB | 초과 시 200MB 단위로 사용자에게 추가 승인 요청 |

> ⚠️ Safari는 최근 7일간 해당 오리진에 사용자 상호작용(클릭/탭)이 없으면 스크립트로 생성된 데이터(IndexedDB 포함)를 자동 삭제할 수 있습니다. 장기간 앱을 열지 않으면 로컬 기록이 소실될 수 있으므로, v1.1 리사이징 도입 전까지는 사용자에게 정기적 접속 또는 사진 캡션/메모 위주 기록을 안내하는 것이 안전합니다.

---

## 2. Session 엔터티 (임장 세션)

하나의 임장 세션은 특정 구(區)를 대상으로 진행된 이동 기록과 통계를 포함합니다.

```typescript
interface Session {
  id: string;             // 고유 식별자 ("session_<timestamp>", e.g. "session_1710650000000")
  regionName: string;     // 대상 구(區) 명칭 (e.g. "강남구", "마포구")
  date: string;           // 생성 일자 ("YYYY-MM-DD")
  startTime: number;      // 시작 시각 (Unix Timestamp, ms)
  endTime: number | null; // 종료 시각 (Unix Timestamp, ms, 진행 중인 경우 null)
  route: Point[];         // GPS 궤적 좌표 배열
  totalDistance: number;  // 누적 이동 거리 (단위: 미터)
  markerCount: number;    // 연결된 총 마커 수
  overallRating: number;  // 종합 별점 평가 (0 ~ 5 정수)
  memo: string;           // 최종 총평 메모
}
```

### 2.1 Point 구조체 (`route` 원소)

```typescript
interface Point {
  lat: number;            // 위도 (WGS84, e.g. 37.4979)
  lng: number;            // 경도 (WGS84, e.g. 127.0276)
  altitude: number | null;// 고도 (단위: 미터, 수신 불가 시 null)
  accuracy: number;       // 수신 시점의 GPS 수평 정확도 오차 (단위: 미터)
  timestamp: number;      // 수신 시각 (Unix Timestamp, ms)
}
```

---

## 3. Marker 엔터티 (현장 마커)

임장 도중 특정 좌표에서 남긴 개별 기록입니다. `type` 필드에 따라 하위 페이로드 구조가 분기됩니다.

### 3.1 공통 속성

```typescript
interface BaseMarker {
  id: string;             // 고유 식별자 ("marker_<timestamp>")
  sessionId: string;      // 소속 세션 ID (외래키, sessions.id 참조)
  type: 'note' | 'photo' | 'apt' | 'checklist' | 'rate' | 'voice';
  lat: number;            // 기록 시점의 위도
  lng: number;            // 기록 시점의 경도
  timestamp: number;      // 기록 생성 시각 (Unix Timestamp, ms)
}
```

### 3.2 타입별 세부 스키마

#### 1) `note` (단순 메모)
```typescript
interface NoteMarker extends BaseMarker {
  type: 'note';
  text: string;           // 메모 본문
}
```

#### 2) `photo` (현장 사진)
```typescript
interface PhotoMarker extends BaseMarker {
  type: 'photo';
  photos: string[];       // Base64 DataURL 문자열 배열 (data:image/jpeg;base64,...)
  caption: string;        // 사진 설명 및 상황 요약
}
```

#### 3) `apt` (매물 정보)
```typescript
interface AptMarker extends BaseMarker {
  type: 'apt';
  aptData: {
    complexName: string;  // 아파트 단지명 (e.g. "래미안원베일리", "마포래미안푸르지오")
    dong: string;         // 동 (e.g. "101")
    floor: string;        // 층 (e.g. "15")
    size: string;         // 공급면적 ㎡ (e.g. "112"). 입력한 글자 그대로 저장
    sizeUnit?: 'm2';      // size 를 ㎡ 숫자로 읽을 수 있을 때만 붙음. 이 값이 있어야 평단가를 계산한다
    price: string;        // 매매가. 입력한 글자 그대로 저장 (e.g. "15억 5,000", "155000")
    jeonse: string;       // 전세가 (e.g. "8억")
    priceSource?: 'asking' | 'actual' | 'unknown'; // 가격 구분: 호가 / 실거래 / 구분 없음
    direction: string;    // 주 거실 기준 방향 (e.g. "남향", "남동향")
    notes: string;        // 특이사항 및 중개사 코멘트
  };
}
```

- **가격은 글자로 저장하고, 볼 때마다 계산합니다.** `PriceCalc.parsePrice()` 가 `price` · `jeonse` 를 만원 단위 숫자로 읽어 평단가 · 전세가율 · 갭을 계산합니다(`PriceCalc.summarize(aptData)`). 읽지 못하는 값(`"협의"` 등)은 그대로 보여 주되 계산과 비교에서 뺍니다. 그래서 예전 기록도 수정 없이 계산됩니다.
- **예전 기록**에는 `sizeUnit` · `priceSource` 가 없습니다. `sizeUnit` 이 없으면 면적이 ㎡인지 평인지 알 수 없으므로 입력값을 그대로 보여 주고 평단가는 계산하지 않습니다. `priceSource` 가 없으면 "구분 없음"으로 봅니다.
- 계산 규칙: 평단가 = 매매가 ÷ (공급면적 ÷ 3.305785), 전세가율 = 전세가 ÷ 매매가, 갭 = 매매가 − 전세가. 근거는 [apt-report-review.md](apt-report-review.md) 3.1절.

#### 4) `checklist` (단지 체크리스트)

개별 매물이 아닌 **단지 전체**를 대상으로 하는 체크리스트입니다. 항목 스키마는 `web/js/checklist.js`의 `APT_CHECKLIST_SCHEMA`에 정의되어 있으며, 그룹(`basic`/`exterior`/`community`/`location`/`environment`)과 각 그룹의 필드(`fields`) 또는 체크 항목(`checks`)으로 구성됩니다.

```typescript
interface ChecklistMarker extends BaseMarker {
  type: 'checklist';
  checklist: {
    info: {                 // 'basic' 그룹의 텍스트/선택 입력값 (입력한 필드만 키로 존재)
      complexName?: string; // 단지명 (e.g. "래미안원베일리")
      households?: string;  // 총 세대수 (e.g. "1,200세대")
      builtYear?: string;   // 준공연도 (e.g. "2015년")
      far?: string;         // 용적률 / 건폐율 (e.g. "250% / 20%")
      heating?: string;     // 난방 방식 ("개별난방" | "지역난방" | "중앙난방")
      parking?: string;     // 세대당 주차대수 (e.g. "1.2대")
    };
    checks: {
      // "<groupKey>.<itemKey>": 좋음 · 보통 · 나쁨 3단 평가. 평가한 항목만 키로 존재한다 (스키마 항목은 총 19개)
      // groupKey: 'exterior' | 'community' | 'location' | 'environment'
      [key: string]: 'good' | 'mid' | 'bad';
    };
  };
  checklistMemo: string;     // 체크리스트 관련 자유 메모 (관리사무소 안내, 특이 발견사항 등)
}
```

- 키가 없는 항목은 **미평가**입니다. "나쁨"과 "아직 안 봄"을 구분하려고 체크박스 대신 3단 평가를 씁니다.
- **예전 기록**은 `checks` 값이 `boolean` 이고 17개 항목이 모두 채워져 있습니다. 읽을 때 `normalizeCheckValue()` 가 `true` → `'good'`, `false` → 미평가로 바꿉니다. 저장된 값은 건드리지 않습니다.

#### 5) `rate` (현장 평가)
```typescript
interface RateMarker extends BaseMarker {
  type: 'rate';
  ratings: {
    transport: number;    // 교통 편의성 (1 ~ 5)
    school: number;       // 학군 및 교육 환경 (1 ~ 5)
    amenities: number;    // 상권 및 생활 편의시설 (1 ~ 5)
    noise: number;        // 주변 소음 쾌적도 (1 ~ 5)
    parking: number;      // 주차 공간 여유도 (1 ~ 5)
    sunlight: number;     // 일조량 및 채광 (1 ~ 5)
    view: number;         // 단지 배치 및 조망 (1 ~ 5)
  };
  rateNote: string;       // 채점 이유 및 현장 메모
  grades?: {              // 입지 등급 (선택). 고른 항목만 키로 존재한다
    job?: Grade;          // 직장
    transit?: Grade;      // 교통
    school?: Grade;       // 학군
    env?: Grade;          // 환경
    supply?: Grade;       // 공급
  };
}
type Grade = 'S' | 'A' | 'B' | 'C';
```

- `ratings` 는 현장에서 느낀 체감 점수이고, `grades` 는 기준표(`web/js/grades.js` 의 `LOCATION_GRADE_ITEMS`)에 따라 판정하는 등급입니다.

#### 6) `voice` (음성 메모)
```typescript
interface VoiceMarker extends BaseMarker {
  type: 'voice';
  audioDataUrl: string;   // Base64 DataURL 문자열 (data:audio/webm;base64,...)
}
```

---

## 4. 엔터티 관계 다이어그램 (ERD)

```
┌─────────────────────────────────────────────────────────────┐
│                      Session (세션)                         │
│  - id (PK)                                                  │
│  - regionName: "강남구"                                      │
│  - route: Point[]                                           │
│  - totalDistance, overallRating, memo                       │
└──────────────────────────────┬──────────────────────────────┘
                               │ 1
                               │
                               │ N (Cascade Delete)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                       Marker (마커)                         │
│  - id (PK)                                                  │
│  - sessionId (FK -> Session.id)                             │
│  - type: 'note' | 'photo' | 'apt' | 'checklist'              │
│          | 'rate' | 'voice'                                  │
│  - lat, lng, timestamp                                      │
│  - [type-specific payload]:                                 │
│      ├── text (note)                                        │
│      ├── photos[], caption (photo)                          │
│      ├── aptData { complexName, dong, price... } (apt)      │
│      ├── checklist { info{}, checks{} },                    │
│      │   checklistMemo (checklist)                           │
│      ├── ratings { transport, school... }, rateNote (rate)  │
│      └── audioDataUrl (voice)                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 5. 차세대 백엔드(PostgreSQL + PostGIS) 매핑 구조

향후 클라우드 동기화(v2.0) 도입 시 로컬 IndexedDB의 비정규화 객체는 공간 지리 쿼리를 위해 아래와 같은 RDBMS 테이블 구조로 정규화되어 저장됩니다.

```sql
-- 세션 테이블 (WGS84 LineString 지리공간 타입 활용)
CREATE TABLE sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL,
    region_name VARCHAR(100) NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    route_geom GEOMETRY(LineString, 4326),  -- Point[] 배열을 PostGIS LineString으로 변환
    total_distance DOUBLE PRECISION DEFAULT 0,
    overall_rating INTEGER CHECK (overall_rating BETWEEN 0 AND 5),
    memo TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 마커 테이블 (WGS84 Point 지리공간 타입 + JSONB 페이로드)
CREATE TABLE markers (
    id VARCHAR(64) PRIMARY KEY,
    session_id VARCHAR(64) REFERENCES sessions(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,
    location GEOMETRY(Point, 4326) NOT NULL, -- lat, lng를 PostGIS Point로 변환
    timestamp TIMESTAMPTZ NOT NULL,
    payload JSONB NOT NULL,                  -- 세부 필드는 JSONB로 보관하여 유연성 확보
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 변환 시 주요 변경점:
1. **GPS 경로(`Point[]`)**: 점들의 단순 배열에서 PostGIS `LineString` 지리 객체로 변환되어 공간 길이 계산(`ST_Length`) 및 경로 교차 분석이 가능해집니다.
2. **미디어 저장 방식**: 대용량 Base64 DataURL 문자열 대신 S3/R2 오브젝트 스토리지의 CDN URL 문자열만 JSONB에 보관하여 DB 부하를 절감합니다.

관련 상세 백엔드 아키텍처는 [docs/backend.md](backend.md)를 참고하세요.

---

## 6. 백업 파일 포맷 (JSON Export)

`web/js/backup.js`가 파일 저장/복원/공유에 사용하는 백업 파일은 IndexedDB의 `sessions`·`markers` 두 오브젝트 스토어 전체를 하나의 JSON으로 직렬화한 것입니다.

```typescript
interface BackupFile {
  version: number;       // 백업 포맷 버전 (현재 1)
  exportedAt: number;    // 백업 생성 시각 (Unix Timestamp, ms)
  sessions: Session[];   // 2절의 Session 배열 전체
  markers: Marker[];     // 3절의 Marker 배열 전체 (모든 세션 통합)
}
```

### 복원 동작

`Backup.restorePayload()`는 배열을 순회하며 `Storage.saveSession()` / `Storage.saveMarker()`(IndexedDB `put`)를 그대로 호출합니다. `put`은 같은 `id`가 있으면 덮어쓰므로:

- **다른 기기로 이전**: 빈 IndexedDB에 복원하면 그대로 전체 기록이 채워집니다.
- **같은 기기에 재복원**: 이미 존재하는 세션/마커는 백업 시점 내용으로 덮어써지고, 백업 이후 새로 추가된 로컬 기록은 유지됩니다(삭제된 기록이 백업에 있었다면 다시 살아날 수 있음에 유의).

포맷 확장(v2 등)이 필요해지면 `version` 필드로 분기하여 이전 백업 파일과의 하위 호환을 유지할 수 있습니다.

관련 내용은 [배포 및 데이터 백업/공유 가이드](backup-and-deploy.md)를 참고하세요.
