# TASK — 배포 & 데이터 백업/공유

[docs/backup-and-deploy.md](docs/backup-and-deploy.md) 내용을 실제 작업 항목으로 정리한 문서입니다.

> 처음에는 구글 계정 로그인 + 구글 드라이브 동기화로 설계했으나, "각 사용자가 자기 데이터를 직접 저장"하는 것이 목적이라는 피드백에 따라 **계정 로그인 없이 파일로 직접 백업/복원/공유**하는 방식으로 전환했습니다.

## 1. 일반 사용자 배포 (GitHub Pages)

- [x] `.github/workflows/deploy-pages.yml` — `web/` 변경 시 자동으로 GitHub Pages에 배포
- [x] 저장소 **Settings → Pages → Source**를 "GitHub Actions"로 지정 완료
- [x] 배포 확인 완료 — `https://JaminJeong.github.io/imgangr/`
- [ ] (보류) 커스텀 도메인 연결 — 연결할 도메인이 정해지면 **Settings → Pages → Custom domain**에 입력하고 DNS에 CNAME 레코드를 추가. 지금은 연결할 도메인이 없어 `https://JaminJeong.github.io/imgangr/`를 그대로 사용 중이며, 코드 변경 없이 언제든 나중에 진행 가능

## 2. 내 파일로 백업/복원

- [x] `web/js/backup.js` — `buildPayload()` / `restorePayload()`로 세션·마커를 JSON 백업 데이터로 조립·복원
- [x] `exportToDownload()` — 파일로 저장 (다운로드)
- [x] `importFromFile()` — 저장된 파일에서 복원
- [x] 설정(⚙️) 모달에 "파일로 저장" / "파일에서 복원" 버튼 연결

## 3. 로컬 동기화 폴더에 저장

- [x] `exportToLocalFolder()` — File System Access API로 사용자가 고른 폴더(구글 드라이브/Dropbox 데스크톱 동기화 폴더 등)에 직접 저장
- [x] 미지원 브라우저(Firefox/Safari 등)에서는 버튼 자동 숨김 (`isFileSystemAccessSupported()`)

## 4. 메일 등으로 공유하기

- [x] `shareBackup()` — Web Share API(`navigator.share`)로 백업 파일을 OS 공유 시트에 전달, 사용자가 메일 앱을 고르면 파일 첨부된 새 메일 작성 화면이 열림
- [x] 미지원 브라우저에서는 버튼을 숨기고 "파일로 저장 후 직접 첨부" 안내 문구 표시 (`isShareSupported()`)
- [x] (구현 안 함, 의도적 제외) 외부 이메일 API(EmailJS 등) 연동 자동 발송 — "계정 없이 각자 데이터를 저장"한다는 설계 목표와 정면으로 배치되고(제3자 서비스 가입·API 키 발급 필요), 에이전트가 사용자 대신 그 계정을 만들 수도 없어 채택하지 않기로 결정. Web Share API 방식으로 목적을 충분히 달성

## 배포 상태

핵심 기능(배포·백업·복원·공유)은 모두 코드에 반영되어 `main` 브랜치에 푸시·배포까지 완료되었고 별도 설정 없이 바로 사용 가능합니다. 유일하게 남은 커스텀 도메인 연결은 **보류 상태**입니다 — 연결할 도메인 자체가 아직 없어서이며(코드나 설정 문제 아님), 도메인이 정해지면 그때 진행하면 됩니다.

---

# TASK — 지도 기능 확장

## 5. 지도-사진 연결 / 지도 탭으로 핀·메모 추가 / 단지 체크리스트

- [x] `web/js/mapManager.js` — 사진 마커는 지도 핀 자체를 실제 사진 썸네일로 렌더링 (`_makeMarkerIcon`)
- [x] 추적 화면·상세보기 화면 모두 지도를 탭하면 그 좌표에 임시 핀을 보여주고 기록 추가 모달이 열림 (`showPendingPin` / `openMarkerModal({ mode, pos })`)
- [x] 완료된 임장의 상세보기 화면에서도 지도를 탭해 새 기록을 보완 추가 가능 (`mode: 'detail'`)
- [x] `web/js/checklist.js` — 단지 기본정보 + 외관/관리·커뮤니티·입지·조망 5개 항목군, 17개 체크 항목으로 구성된 🏢 단지 체크리스트 탭 추가 (부동산 임장 체크리스트 자료 조사 반영)
- [x] 관련 문서 반영: README, docs/usage.md, docs/data-model.md, docs/frontend.md, docs/architecture.md, docs/project-structure.md, docs/service-plan.md

## 6. 지도에 지적편집도 표시 (네이버/카카오 지도 스타일 토글)

> 네이버·카카오 지도처럼, 별도 화면 없이 지도 위 버튼 하나로 지적편집도(토지 경계·지목)를 켜고 끌 수 있게 해달라는 요청에 따라 추가.

- [x] `web/js/mapManager.js` — 브이월드(V-World) WMS(`lp_pa_cbnd_bonbun,lp_pa_cbnd_bubun` 레이어)를 `L.tileLayer.wms()`로 오버레이 (`setCadastralVisible(mapKind, visible, apiKey)`)
- [x] 추적 지도·상세보기 지도 각각에 `🧭 지적편집도` 토글 버튼 추가 (`.btn-map-layer`) — 별도 화면 전환 없이 같은 지도 위에서 보였다 안 보였다 함
- [x] `web/js/config.js` — 브이월드 API 키를 `localStorage`에 저장/조회하는 `Config` 모듈 추가 (IndexedDB의 임장 데이터와 분리된 단순 로컬 설정값)
- [x] 설정(⚙️) 모달에 브이월드 API 키 입력/저장/삭제 UI 추가, 발급 안내 링크 포함
- [x] 키가 없는 상태에서 토글을 누르면 안내 토스트와 함께 설정 모달을 자동으로 열어줌
- [x] 지도를 새로 열 때(새 임장 시작 / 상세보기 진입)마다 토글은 기본 꺼짐 상태로 초기화 — Leaflet 지도 인스턴스가 매번 새로 생성되므로 이전 레이어 상태를 들고 있지 않음
- [ ] **(사용자 조치 필요) 브이월드 API 키 발급**: 이 기능은 무료지만 개인/기관이 직접 [브이월드 개발자센터](https://www.vworld.kr/dev/v4api.do)에서 회원가입 후, **이 앱이 배포된 도메인**(`https://JaminJeong.github.io`, 로컬 테스트 시 `localhost` 포함)을 등록하여 인증키를 발급받아야 합니다. 에이전트가 대신 계정을 만들거나 키를 발급받을 수는 없으므로, 발급받은 키를 앱의 설정(⚙️) 모달 → "지적편집도" 항목에 붙여넣어 주세요.
- [ ] (선택, 추후 검토) 지적편집도 레이어를 IndexedDB 백업 파일에 포함할지 여부 — 현재는 기기별 `localStorage` 설정이라 백업/복원 대상에서 제외됨. 여러 기기에서 쓰려면 기기마다 키를 한 번씩 등록해야 함

### 사용 방법 요약

1. 설정(⚙️) → "🧭 지적편집도" 섹션에서 브이월드 인증키를 등록합니다 (최초 1회).
2. 추적 화면 또는 임장 상세보기 화면의 지도 오른쪽 위 `🧭 지적편집도` 버튼을 누르면 지도 위에 토지 경계·지목이 겹쳐 표시됩니다. 다시 누르면 사라집니다.
3. 별도의 화면 전환 없이, 기존 지도(GPS 경로·마커) 위에 겹쳐서(오버레이) 보여주는 방식입니다.
