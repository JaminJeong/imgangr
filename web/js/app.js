/**
 * app.js
 * 임장기록 메인 앱 컨트롤러
 */

// ── 상태 ──────────────────────────────────────────────────────
const State = {
  currentView: 'home',
  activeSession: null,       // 진행 중인 세션
  trackingActive: false,
  trackingPaused: false,
  sessionStartTime: null,
  timerInterval: null,
  pendingMarkerLatLng: null, // 마커 추가 시 현재 좌표
  currentDetailSession: null,
  currentDetailMarkers: [],
  mediaRecorder: null,
  audioChunks: [],
  isRecordingAudio: false,
  activeMarkerType: 'note',
  photoDataUrls: [],
  savedAudioBlob: null,
  markerModalMode: 'track', // 'track' | 'detail' — 기록 추가가 진행 중 임장인지, 지난 기록 상세보기인지
  cadastralOn: { track: false, detail: false }, // 지적편집도 토글 상태 (지도별로 별도 관리)
  compareEntries: [],          // 매물 비교 화면에 올린 { marker, session } 목록 (모든 임장의 매물 기록)
  compareColumns: [],          // 지금 비교표에 보이는 열 (CSV 내보내기 대상)
  detailReturnView: 'records', // 상세보기에서 뒤로 갈 화면
};

const MARKER_APT_FIELD_IDS = [
  'marker-apt-complex', 'marker-apt-dong', 'marker-apt-floor', 'marker-apt-size',
  'marker-apt-price', 'marker-apt-jeonse', 'marker-apt-direction', 'marker-apt-notes',
];

function checklistFieldId(groupKey, fieldKey) {
  return `checklist-${groupKey}-${fieldKey}`;
}

// 단지 체크리스트 폼을 스키마로부터 매번 새로 그려서, 모달을 열 때마다 빈 상태로 초기화한다.
function renderChecklistForm() {
  const container = document.getElementById('checklist-form-container');
  if (!container) return;

  container.innerHTML = APT_CHECKLIST_SCHEMA.map((group) => {
    if (group.fields) {
      const fieldsHtml = group.fields.map((f) => {
        const id = checklistFieldId(group.key, f.key);
        if (f.type === 'select') {
          const options = ['<option value="">선택</option>']
            .concat(f.options.map((o) => `<option>${o}</option>`))
            .join('');
          return `
            <div class="form-group">
              <label class="form-label">${f.label}</label>
              <select class="form-select" id="${id}">${options}</select>
            </div>`;
        }
        return `
          <div class="form-group">
            <label class="form-label">${f.label}</label>
            <input type="text" class="form-input" id="${id}" placeholder="${f.placeholder || ''}" />
          </div>`;
      }).join('');
      return `
        <div class="checklist-group">
          <div class="checklist-group-title">${group.title}</div>
          ${fieldsHtml}
        </div>`;
    }

    const checksHtml = group.checks.map((c) => {
      const id = checklistFieldId(group.key, c.key);
      const options = CHECK_LEVELS.map((l) => ({
        value: l.key, label: `${l.icon} ${l.label}`, attr: `data-level="${l.key}"`,
      }));
      return `
        <div class="checklist-item">
          <div class="checklist-item-label" id="${id}-label">${c.label}</div>
          ${buildLevelToggle(id, options)}
        </div>`;
    }).join('');
    return `
      <div class="checklist-group">
        <div class="checklist-group-title">${group.title}</div>
        ${checksHtml}
      </div>`;
  }).join('');
}

// ── 여러 값 중 하나를 고르는 토글 (체크리스트 3단 평가 · 입지 등급 공용) ──

function buildLevelToggle(groupId, options) {
  const buttons = options.map((o) =>
    `<button type="button" class="level-btn" data-value="${o.value}" ${o.attr || ''} aria-pressed="false">${o.label}</button>`
  ).join('');
  return `<div class="level-toggle" role="group" id="${groupId}" aria-labelledby="${groupId}-label">${buttons}</div>`;
}

// 누른 값을 고르고, 이미 고른 값을 다시 누르면 선택을 푼다(미평가로 되돌림).
function handleLevelToggleClick(btn) {
  const wasPressed = btn.getAttribute('aria-pressed') === 'true';
  btn.parentElement.querySelectorAll('.level-btn').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  if (!wasPressed) btn.setAttribute('aria-pressed', 'true');
}

function getLevelToggleValue(groupId) {
  const pressed = document.querySelector(`#${groupId} .level-btn[aria-pressed="true"]`);
  return pressed ? pressed.dataset.value : null;
}

// ── 입지 등급 (⭐ 평가 탭) ────────────────────────────────────

function gradeFieldId(key) {
  return `grade-${key}`;
}

function renderGradeForm() {
  const container = document.getElementById('grade-form-container');
  if (!container) return;
  container.innerHTML = LOCATION_GRADE_ITEMS.map((item) => {
    const id = gradeFieldId(item.key);
    const options = LOCATION_GRADE_LEVELS.map((g) => ({ value: g, label: g, attr: `data-grade="${g}"` }));
    return `
      <div class="grade-row">
        <span class="grade-row-label" id="${id}-label">${item.label}</span>
        ${buildLevelToggle(id, options)}
      </div>`;
  }).join('');
}

function renderGradeCriteria() {
  const container = document.getElementById('grade-criteria-container');
  if (!container) return;
  const head = LOCATION_GRADE_LEVELS.map((g) => `<th scope="col">${g}</th>`).join('');
  const body = LOCATION_GRADE_ITEMS.map((item) => `
    <tr>
      <th scope="row">${item.label}</th>
      ${LOCATION_GRADE_LEVELS.map((g) => `<td>${item.criteria[g]}</td>`).join('')}
    </tr>`).join('');
  container.innerHTML = `<table class="grade-table"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function collectGrades() {
  const grades = {};
  LOCATION_GRADE_ITEMS.forEach((item) => {
    const v = getLevelToggleValue(gradeFieldId(item.key));
    if (v) grades[item.key] = v;
  });
  return grades;
}

function buildGradeBadgesHtml(grades) {
  const g = normalizeGrades(grades);
  const badges = LOCATION_GRADE_ITEMS
    .filter((item) => g[item.key])
    .map((item) => `<span class="grade-badge">${item.label} ${g[item.key]}</span>`)
    .join('');
  return badges ? `<div class="grade-badges">${badges}</div>` : '';
}

// ── 규제지역 표시 (토지거래허가구역 · 조정대상지역 · 투기과열지구) ──

function sessionRegionName(session) {
  return (session && (session.regionName || session.complexName)) || '';
}

function buildRegChipsHtml(regionName) {
  const reg = Regulations.forRegion(regionName);
  const active = reg.active.map((r) =>
    `<span class="reg-chip" title="${Regulations.LABEL[r.type]}">${Regulations.formatBadge(r)}</span>`);
  const lapsed = reg.lapsed.map((r) =>
    `<span class="reg-chip lapsed" title="${Regulations.LABEL[r.type]} — 만료일이 지났습니다. 연장 여부를 확인하세요.">${r.type} 연장 확인</span>`);
  return active.concat(lapsed).join('');
}

// 상세보기 화면의 규제 설명 상자. 규제 데이터에 없는 지역이면 빈 문자열.
function buildRegBoxHtml(regionName) {
  const reg = Regulations.forRegion(regionName);
  if (!reg.region || (reg.active.length === 0 && reg.lapsed.length === 0)) return '';

  const activeText = reg.active
    .map((r) => `${Regulations.LABEL[r.type]}${r.expires ? `(~${r.expires})` : ''}`)
    .join(' · ');
  const lapsedText = reg.lapsed
    .map((r) => `${Regulations.LABEL[r.type]} 지정이 ${r.expires}에 끝날 예정이었습니다. 연장 여부를 확인하세요.`)
    .join(' ');
  const hasToh = reg.active.some((r) => r.type === '토허');
  const basis = [...new Set(reg.active.concat(reg.lapsed).map((r) => r.basis))].join(', ');

  return `
    <div class="reg-box">
      <b>${escapeHtml(reg.region)}</b> 기준 규제${activeText ? `: ${activeText}` : ''}
      ${lapsedText ? `<div>${lapsedText}</div>` : ''}
      ${hasToh ? `<div>ⓘ ${Regulations.TOH_GAP_NOTE}.</div>` : ''}
      <div class="reg-box-foot">근거: ${escapeHtml(basis)} · 데이터 기준일 ${Regulations.AS_OF} · 확인이 필요한 값입니다. 지정은 연장 · 해제될 수 있으니 최신 고시를 확인하세요.</div>
    </div>`;
}

// 홈 화면: 내가 임장한 지역 중 30일 안에 지정 기간이 끝나는 규제를 알린다.
function renderRegAlert(sessions) {
  const el = document.getElementById('home-reg-alert');
  if (!el) return;
  const soon = Regulations.expiringSoon(sessions.map(sessionRegionName));
  if (soon.length === 0) { el.innerHTML = ''; return; }

  const items = soon
    .map((r) => `<b>${escapeHtml(r.region)}</b> ${Regulations.LABEL[r.type]} ~${r.expires} (${r.daysLeft === 0 ? '오늘' : `${r.daysLeft}일 남음`})`)
    .join('<br>');
  el.innerHTML = `
    <div class="reg-alert">
      ⏰ 임장한 지역의 규제 지정 기간이 곧 끝납니다. 연장 여부를 확인하세요.<br>${items}
      <div class="reg-box-foot">데이터 기준일 ${Regulations.AS_OF} · 확인이 필요한 값입니다.</div>
    </div>`;
}

// ── 지적편집도 토글 (네이버/카카오 지도의 지적편집도 버튼과 동일한 기능) ──

function toggleCadastralLayer(mapKind) {
  const apiKey = Config.getVworldApiKey();
  if (!apiKey) {
    showToast('지적편집도를 보려면 설정에서 브이월드 API 키를 먼저 등록해주세요.', 'warning');
    openSettingsModal();
    return;
  }

  const next = !State.cadastralOn[mapKind];
  State.cadastralOn[mapKind] = next;
  MapManager.setCadastralVisible(mapKind, next, apiKey);

  const btnId = mapKind === 'detail' ? 'btn-toggle-cadastral-detail' : 'btn-toggle-cadastral-track';
  const btn = document.getElementById(btnId);
  if (btn) btn.classList.toggle('active', next);
}

function resetCadastralToggle(mapKind) {
  State.cadastralOn[mapKind] = false;
  const btnId = mapKind === 'detail' ? 'btn-toggle-cadastral-detail' : 'btn-toggle-cadastral-track';
  const btn = document.getElementById(btnId);
  if (btn) btn.classList.remove('active');
}

function collectChecklistData() {
  const info = {};
  const checks = {};
  APT_CHECKLIST_SCHEMA.forEach((group) => {
    (group.fields || []).forEach((f) => {
      const el = document.getElementById(checklistFieldId(group.key, f.key));
      const val = el ? el.value.trim() : '';
      if (val) info[f.key] = val;
    });
    // 좋음 · 보통 · 나쁨 중 고른 항목만 저장한다. 키가 없으면 미평가.
    (group.checks || []).forEach((c) => {
      const level = getLevelToggleValue(checklistFieldId(group.key, c.key));
      if (level) checks[`${group.key}.${c.key}`] = level;
    });
  });
  return { info, checks };
}

// ── 뷰 전환 ──────────────────────────────────────────────────

function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));

  const viewEl = document.getElementById(`view-${name}`);
  if (viewEl) viewEl.classList.add('active');

  const navBtn = document.querySelector(`[data-view="${name}"]`);
  if (navBtn) navBtn.classList.add('active');

  // 추적 뷰 진입 시 지도 크기 재계산
  if (name === 'track') {
    MapManager.invalidateTrackMap();
  }

  // 네비게이션 바 표시 여부
  const hideNav = ['track', 'detail'].includes(name);
  document.getElementById('bottom-nav').style.display = hideNav ? 'none' : 'flex';

  State.currentView = name;
}

// ── 홈 뷰 ────────────────────────────────────────────────────

async function renderHome() {
  const sessions = await Storage.getSessions();
  const totalEl = document.getElementById('stat-total');
  const distEl  = document.getElementById('stat-dist');
  const listEl  = document.getElementById('recent-list');


  totalEl.textContent = sessions.length;

  const totalDist = sessions.reduce((sum, s) => sum + (s.totalDistance || 0), 0);
  distEl.textContent = Tracker.formatDistance(totalDist);

  renderRegAlert(sessions);

  if (sessions.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🏘️</div>
        <p>아직 임장 기록이 없어요.<br>첫 번째 임장을 시작해보세요!</p>
      </div>`;
    return;
  }

  listEl.innerHTML = sessions.slice(0, 5).map((s) => buildSessionCard(s)).join('');
  attachSessionCardListeners(listEl);
}

function buildSessionCard(s) {
  const date = new Date(s.startTime);
  const dateStr = `${date.getFullYear()}.${String(date.getMonth()+1).padStart(2,'0')}.${String(date.getDate()).padStart(2,'0')}`;
  const duration = s.endTime ? Tracker.formatDuration(s.endTime - s.startTime) : '-';
  const dist     = s.totalDistance ? Tracker.formatDistance(s.totalDistance) : '-';
  const stars    = s.overallRating ? '⭐'.repeat(s.overallRating) : '';

  return `
    <div class="session-card" data-id="${s.id}">
      <div class="session-card-header">
        <div>
          <div class="session-name">${escapeHtml(s.regionName || s.complexName || '-')}</div>
          <div class="session-date">${dateStr}</div>
          <div class="reg-chips">${buildRegChipsHtml(sessionRegionName(s))}</div>
        </div>
        <div class="session-rating">${stars}</div>
      </div>
      <div class="session-stats">
        <span>🚶 ${dist}</span>
        <span>⏱ ${duration}</span>
        <span>📍 ${s.markerCount || 0}개 기록</span>
      </div>
      ${s.memo ? `<div class="session-memo">"${escapeHtml(s.memo.slice(0,60))}${s.memo.length>60?'…':''}"</div>` : ''}
    </div>`;
}

function attachSessionCardListeners(container) {
  container.querySelectorAll('.session-card').forEach((card) => {
    card.addEventListener('click', () => openDetailView(card.dataset.id));
  });
}

// ── 새 임장 시작 ──────────────────────────────────────────────

function openNewSessionModal() {
  document.getElementById('modal-new-session').classList.add('active');
  document.getElementById('input-region-name').focus();
}

function closeNewSessionModal() {
  document.getElementById('modal-new-session').classList.remove('active');
}

async function startSession() {
  const regionName = document.getElementById('input-region-name').value.trim();
  if (!regionName) {
    showToast('지역명을 입력해주세요.', 'warning');
    return;
  }

  // 위치 권한 확인
  try {
    const pos = await Tracker.getCurrentPosition();
    initTrackingSession(regionName, pos);
  } catch (e) {
    // 위치 없이도 시작 가능 (나중에 GPS 잡힐 때 추적 시작)
    showToast('위치를 가져오는 중입니다…', 'info');
    initTrackingSession(regionName, null);
  }
}

function initTrackingSession(regionName, initialPos) {
  const session = {
    id: `session_${Date.now()}`,
    regionName,
    startTime: Date.now(),
    endTime: null,
    route: [],
    totalDistance: 0,
    markerCount: 0,
    overallRating: 0,
    memo: '',
    date: new Date().toISOString().split('T')[0],
  };

  State.activeSession = session;
  State.sessionStartTime = Date.now();
  State.trackingActive = true;
  State.trackingPaused = false;

  closeNewSessionModal();
  document.getElementById('input-region-name').value = '';

  showView('track');

  // 지도 초기화 (지도를 탭하면 그 위치에 메모 핀을 추가할 수 있다)
  MapManager.initTrackMap('track-map', initialPos || { lat: 37.5665, lng: 126.9780 }, (latlng) => {
    openMarkerModal({ mode: 'track', pos: { lat: latlng.lat, lng: latlng.lng } });
  });
  resetCadastralToggle('track');

  // 헤더 업데이트
  document.getElementById('track-region-name').textContent = regionName;
  document.getElementById('track-reg-chips').innerHTML = buildRegChipsHtml(regionName);

  // 타이머 시작
  startTimer();

  // GPS 추적 시작
  Tracker.start(handleTrackPositionUpdate, (err) => showToast(err, 'error'));

  // 일시정지 버튼
  document.getElementById('btn-pause').textContent = '일시정지';
  document.getElementById('btn-pause').classList.remove('paused');
}

function handleTrackPositionUpdate(point, route) {
  State.activeSession.route = route;
  MapManager.updateTrackPosition(point, route);
  State.activeSession.totalDistance = Tracker.calcTotalDistance(route);
  document.getElementById('track-distance').textContent =
    Tracker.formatDistance(State.activeSession.totalDistance);
}

// ── 타이머 ────────────────────────────────────────────────────

function startTimer() {
  clearInterval(State.timerInterval);
  State.timerInterval = setInterval(() => {
    if (!State.trackingPaused) {
      const elapsed = Date.now() - State.sessionStartTime;
      document.getElementById('track-duration').textContent =
        Tracker.formatDuration(elapsed);
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(State.timerInterval);
  State.timerInterval = null;
}

// ── 일시정지 / 재개 ──────────────────────────────────────────

function togglePause() {
  const btn = document.getElementById('btn-pause');
  if (State.trackingPaused) {
    State.trackingPaused = false;
    btn.textContent = '일시정지';
    btn.classList.remove('paused');
    Tracker.resume(handleTrackPositionUpdate, (err) => showToast(err, 'error'));
  } else {
    State.trackingPaused = true;
    btn.textContent = '재개';
    btn.classList.add('paused');
    Tracker.pause();
  }
}

// ── 임장 종료 ────────────────────────────────────────────────

function confirmEndSession() {
  if (!State.activeSession) return;
  document.getElementById('modal-end-session').classList.add('active');
}

function cancelEndSession() {
  document.getElementById('modal-end-session').classList.remove('active');
}

async function endSession() {
  if (!State.activeSession) return;

  Tracker.stop();
  stopTimer();

  const rating = parseInt(document.getElementById('overall-rating').value) || 0;
  const memo   = document.getElementById('end-memo').value.trim();

  State.activeSession.endTime      = Date.now();
  State.activeSession.totalDistance = Tracker.calcTotalDistance(State.activeSession.route);
  State.activeSession.overallRating = rating;
  State.activeSession.memo          = memo;

  await Storage.saveSession(State.activeSession);

  document.getElementById('modal-end-session').classList.remove('active');
  document.getElementById('end-memo').value = '';
  document.getElementById('overall-rating').value = 0;
  updateStarDisplay(0);

  const finishedSession = State.activeSession;
  State.activeSession   = null;
  State.trackingActive  = false;

  showToast('임장 기록이 저장되었습니다! 🎉', 'success');
  await renderHome();
  showView('home');

  // 바로 상세 보기
  setTimeout(() => openDetailView(finishedSession.id), 300);
}

// ── 마커 추가 모달 ───────────────────────────────────────────

async function openMarkerModal(opts = {}) {
  const mode = opts.mode || 'track';

  if (mode === 'track' && !State.activeSession) return;
  if (mode === 'detail' && !State.currentDetailSession) return;

  State.markerModalMode = mode;

  // 위치 결정: 지도를 탭해 지정한 좌표가 있으면 그 좌표를, 없으면(추적 중 버튼 클릭) 현재 GPS 좌표를 사용
  let pos = opts.pos || null;
  if (!pos && mode === 'track') {
    if (State.activeSession.route.length > 0) {
      const last = State.activeSession.route[State.activeSession.route.length - 1];
      pos = { lat: last.lat, lng: last.lng };
    } else {
      try { pos = await Tracker.getCurrentPosition(); } catch (_) {}
    }
  }
  State.pendingMarkerLatLng = pos;

  // 지도를 탭해 지정한 위치라면, 저장 전까지 지도 위에 임시 핀을 보여준다
  if (opts.pos) {
    MapManager.showPendingPin(mode, opts.pos.lat, opts.pos.lng);
  }

  // 초기화
  switchMarkerTab('note');
  document.getElementById('marker-note-text').value = '';
  document.getElementById('marker-photo-preview').innerHTML = '';
  MARKER_APT_FIELD_IDS.forEach((id) => { document.getElementById(id).value = ''; });
  document.getElementById('marker-apt-source').value = 'asking';
  updateAptCalcBox();
  document.getElementById('marker-rate-note').value = '';
  document.getElementById('marker-photo-caption').value = '';
  renderGradeForm();
  document.querySelectorAll('.rating-slider').forEach((s) => {
    s.value = 3;
    s.nextElementSibling.textContent = '3';
  });
  document.getElementById('marker-checklist-memo').value = '';
  renderChecklistForm();
  State.photoDataUrls = [];

  document.getElementById('modal-marker').classList.add('active');
}

function closeMarkerModal() {
  document.getElementById('modal-marker').classList.remove('active');
  MapManager.clearPendingPin(State.markerModalMode);
  stopAudioRecording();
}

function switchMarkerTab(type) {
  document.querySelectorAll('.marker-tab').forEach((t) =>
    t.classList.toggle('active', t.dataset.type === type)
  );
  document.querySelectorAll('.marker-tab-content').forEach((c) =>
    c.classList.toggle('active', c.dataset.type === type)
  );
  State.activeMarkerType = type;
}

async function saveMarker() {
  const mode = State.markerModalMode || 'track';
  const session = mode === 'detail' ? State.currentDetailSession : State.activeSession;
  if (!session) return;

  const type = State.activeMarkerType || 'note';
  const pos  = State.pendingMarkerLatLng;

  if (!pos) {
    showToast('위치 정보가 없습니다. 잠시 후 다시 시도해주세요.', 'warning');
    return;
  }

  const marker = {
    id: `marker_${Date.now()}`,
    sessionId: session.id,
    type,
    lat: pos.lat,
    lng: pos.lng,
    timestamp: Date.now(),
  };

  // 타입별 데이터 수집
  if (type === 'note') {
    marker.text = document.getElementById('marker-note-text').value.trim();
    if (!marker.text) { showToast('메모를 입력해주세요.', 'warning'); return; }

  } else if (type === 'photo') {
    marker.photos = State.photoDataUrls || [];
    marker.caption = document.getElementById('marker-photo-caption').value.trim();
    if (marker.photos.length === 0) { showToast('사진을 추가해주세요.', 'warning'); return; }

  } else if (type === 'apt') {
    const size = document.getElementById('marker-apt-size').value.trim();
    marker.aptData = {
      complexName: document.getElementById('marker-apt-complex').value.trim(),
      dong:        document.getElementById('marker-apt-dong').value.trim(),
      floor:       document.getElementById('marker-apt-floor').value.trim(),
      size,
      price:       document.getElementById('marker-apt-price').value.trim(),
      jeonse:      document.getElementById('marker-apt-jeonse').value.trim(),
      priceSource: document.getElementById('marker-apt-source').value,
      direction:   document.getElementById('marker-apt-direction').value,
      notes:       document.getElementById('marker-apt-notes').value.trim(),
    };
    // 면적을 ㎡ 숫자로 읽을 수 있을 때만 단위를 적는다. 단위가 있어야 평단가를 계산한다.
    if (PriceCalc.parseArea(size) != null) marker.aptData.sizeUnit = 'm2';

  } else if (type === 'rate') {
    marker.ratings = {};
    document.querySelectorAll('.rating-slider').forEach((s) => {
      marker.ratings[s.dataset.key] = parseInt(s.value);
    });
    marker.rateNote = document.getElementById('marker-rate-note').value.trim();
    const grades = collectGrades();
    if (Object.keys(grades).length > 0) marker.grades = grades;

  } else if (type === 'voice') {
    if (!State.savedAudioBlob) { showToast('음성을 녹음해주세요.', 'warning'); return; }
    marker.audioDataUrl = await blobToDataUrl(State.savedAudioBlob);
    State.savedAudioBlob = null;

  } else if (type === 'checklist') {
    const checklist = collectChecklistData();
    const memo = document.getElementById('marker-checklist-memo').value.trim();
    const hasInfo  = Object.keys(checklist.info).length > 0;
    const hasCheck = Object.keys(checklist.checks).length > 0;
    if (!hasInfo && !hasCheck && !memo) {
      showToast('체크리스트 항목을 하나 이상 입력해주세요.', 'warning');
      return;
    }
    marker.checklist = checklist;
    marker.checklistMemo = memo;
  }

  await Storage.saveMarker(marker);
  session.markerCount = (session.markerCount || 0) + 1;
  await Storage.saveSession(session);

  if (mode === 'detail') {
    State.currentDetailMarkers.push(marker);
    MapManager.addDetailMarker(marker, (m) => showDetailMarkerPopup(m));
    renderDetailTimeline(State.currentDetailMarkers);
    renderDetailCompare();
    document.getElementById('detail-stat-markers').textContent = State.currentDetailMarkers.length;
  } else {
    MapManager.addTrackMarker(marker, (m) => showTrackMarkerDetail(m));
  }

  closeMarkerModal();
  showToast('기록이 추가되었습니다.', 'success');
}

// ── 매물 탭: 입력하는 동안 평단가 · 전세가율 · 갭을 바로 계산해 보여준다 ──

function markerModalSession() {
  return State.markerModalMode === 'detail' ? State.currentDetailSession : State.activeSession;
}

function updateAptCalcBox() {
  const box = document.getElementById('apt-calc-box');
  if (!box) return;

  const priceText  = document.getElementById('marker-apt-price').value.trim();
  const jeonseText = document.getElementById('marker-apt-jeonse').value.trim();
  const sizeText   = document.getElementById('marker-apt-size').value.trim();

  if (!priceText && !jeonseText) { box.hidden = true; box.innerHTML = ''; return; }

  const sum = PriceCalc.summarize({ price: priceText, jeonse: jeonseText, size: sizeText, sizeUnit: 'm2' });
  const warnings = PriceCalc.validate(sum.sale, sum.jeonse);
  const unreadable = [];
  if (priceText && sum.sale == null) unreadable.push('매매가');
  if (jeonseText && sum.jeonse == null) unreadable.push('전세가');
  if (sizeText && sum.supplyM2 == null) unreadable.push('공급면적');
  if (unreadable.length > 0) {
    warnings.unshift(`${unreadable.join(' · ')}을(를) 숫자로 읽지 못했습니다. 입력한 그대로 저장되지만 계산과 비교에서는 빠집니다. (예: 15억 5,000 / 112)`);
  }

  const calcRow = (label, value) => `<div class="calc-row"><span>${label}</span><span>${value}</span></div>`;
  const rows = [];
  if (sum.sale != null)   rows.push(calcRow('매매가', PriceCalc.formatEok(sum.sale)));
  if (sum.jeonse != null) rows.push(calcRow('전세가', PriceCalc.formatEok(sum.jeonse)));
  if (sum.pricePerPyeong != null) {
    rows.push(calcRow(`평단가 (공급 ${PriceCalc.formatM2WithPyeong(sum.supplyM2)})`, PriceCalc.formatPerPyeong(sum.pricePerPyeong)));
  }
  if (sum.jeonseRatio != null) rows.push(calcRow('전세가율', PriceCalc.formatPercent(sum.jeonseRatio)));
  if (sum.gap != null)         rows.push(calcRow('갭 (매매 − 전세)', PriceCalc.formatEok(sum.gap)));

  const isToh = Regulations.isToh(sessionRegionName(markerModalSession()));
  box.innerHTML = rows.join('')
    + warnings.map((w) => `<div class="calc-warn">⚠️ ${escapeHtml(w)}</div>`).join('')
    + (isToh && sum.gap != null ? `<div class="calc-note">ⓘ ${Regulations.TOH_GAP_NOTE}.</div>` : '');
  box.hidden = false;
}

// ── 사진 처리 ────────────────────────────────────────────────

function handlePhotoSelect(files) {
  const preview = document.getElementById('marker-photo-preview');
  Array.from(files).forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      State.photoDataUrls.push(e.target.result);
      const img = document.createElement('img');
      img.src = e.target.result;
      img.className = 'photo-thumb';
      preview.appendChild(img);
    };
    reader.readAsDataURL(file);
  });
}

// ── 음성 녹음 ────────────────────────────────────────────────

async function toggleAudioRecording() {
  const btn = document.getElementById('btn-record-audio');
  if (State.isRecordingAudio) {
    stopAudioRecording();
  } else {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      State.mediaRecorder = new MediaRecorder(stream);
      State.audioChunks = [];
      State.mediaRecorder.ondataavailable = (e) => State.audioChunks.push(e.data);
      State.mediaRecorder.onstop = () => {
        State.savedAudioBlob = new Blob(State.audioChunks, { type: 'audio/webm' });
        stream.getTracks().forEach((t) => t.stop());
        const url = URL.createObjectURL(State.savedAudioBlob);
        document.getElementById('audio-playback').src = url;
        document.getElementById('audio-playback').style.display = 'block';
        btn.textContent = '🎙️ 다시 녹음';
        btn.classList.remove('recording');
      };
      State.mediaRecorder.start();
      State.isRecordingAudio = true;
      btn.textContent = '⏹ 녹음 중지';
      btn.classList.add('recording');
      document.getElementById('recording-status').textContent = '녹음 중…';
    } catch (e) {
      showToast('마이크 접근 권한이 필요합니다.', 'error');
    }
  }
}

function stopAudioRecording() {
  if (State.mediaRecorder && State.isRecordingAudio) {
    State.mediaRecorder.stop();
    State.isRecordingAudio = false;
    document.getElementById('recording-status').textContent = '';
  }
}

// ── 기록 뷰 ──────────────────────────────────────────────────

async function renderRecords(query = '') {
  let sessions = await Storage.getSessions();
  if (query) {
    const q = query.toLowerCase();
    sessions = sessions.filter((s) => (s.regionName || s.complexName || '').toLowerCase().includes(q));
  }

  const listEl = document.getElementById('records-list');
  if (sessions.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📭</div>
        <p>${query ? '검색 결과가 없습니다.' : '기록이 없습니다.'}</p>
      </div>`;
    return;
  }

  listEl.innerHTML = sessions.map((s) => `
    <div class="session-card record-card" data-id="${s.id}">
      <div class="session-card-header">
        <div>
          <div class="session-name">${escapeHtml(s.regionName || s.complexName || '-')}</div>
          <div class="session-date">${formatDate(s.startTime)}</div>
          <div class="reg-chips">${buildRegChipsHtml(sessionRegionName(s))}</div>
        </div>
        <button class="btn-delete-session" data-id="${s.id}" title="삭제">🗑️</button>
      </div>
      <div class="session-stats">
        <span>🚶 ${s.totalDistance ? Tracker.formatDistance(s.totalDistance) : '-'}</span>
        <span>⏱ ${s.endTime ? Tracker.formatDuration(s.endTime - s.startTime) : '-'}</span>
        <span>📍 ${s.markerCount || 0}개</span>
        ${s.overallRating ? `<span>${'⭐'.repeat(s.overallRating)}</span>` : ''}
      </div>
      ${s.memo ? `<div class="session-memo">"${escapeHtml(s.memo.slice(0,80))}"</div>` : ''}
    </div>
  `).join('');

  listEl.querySelectorAll('.record-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.classList.contains('btn-delete-session')) return;
      openDetailView(card.dataset.id);
    });
  });

  listEl.querySelectorAll('.btn-delete-session').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (confirm('이 임장 기록을 삭제할까요?')) {
        await Storage.deleteSession(btn.dataset.id);
        showToast('삭제되었습니다.', 'info');
        renderRecords(query);
      }
    });
  });
}

// ── 상세 뷰 ──────────────────────────────────────────────────

async function openDetailView(sessionId, returnView = 'records') {
  const session = await Storage.getSession(sessionId);
  if (!session) { showToast('임장 기록을 찾을 수 없습니다.', 'warning'); return; }
  const markers = await Storage.getMarkersBySession(sessionId);

  State.currentDetailSession = session;
  State.currentDetailMarkers = markers;
  State.detailReturnView = returnView;

  // 헤더
  document.getElementById('detail-title').textContent = session.regionName || session.complexName || '-';
  document.getElementById('detail-date').textContent  = formatDate(session.startTime);
  document.getElementById('detail-reg-chips').innerHTML = buildRegChipsHtml(sessionRegionName(session));
  document.getElementById('detail-reg-box').innerHTML   = buildRegBoxHtml(sessionRegionName(session));

  // 통계
  const duration = session.endTime ? Tracker.formatDuration(session.endTime - session.startTime) : '-';
  document.getElementById('detail-stat-dist').textContent     = session.totalDistance ? Tracker.formatDistance(session.totalDistance) : '-';
  document.getElementById('detail-stat-duration').textContent = duration;
  document.getElementById('detail-stat-markers').textContent  = markers.length;
  document.getElementById('detail-stat-rating').textContent   = session.overallRating ? '⭐'.repeat(session.overallRating) : '-';

  // 종합 메모
  const memoEl = document.getElementById('detail-memo');
  memoEl.textContent = session.memo || '종합 메모 없음';
  memoEl.style.color = session.memo ? '#374151' : '#9CA3AF';

  // 마커 타임라인
  renderDetailTimeline(markers);
  renderDetailCompare();

  showView('detail');

  // 지도 초기화 (뷰 전환 후). 지도를 탭하면 그 위치에 메모 핀을 바로 추가할 수 있다.
  setTimeout(() => {
    MapManager.initDetailMap('detail-map', session, markers,
      (m) => showDetailMarkerPopup(m),
      (latlng) => openMarkerModal({ mode: 'detail', pos: { lat: latlng.lat, lng: latlng.lng } })
    );
    resetCadastralToggle('detail');
  }, 150);
}

function renderDetailTimeline(markers) {
  const listEl = document.getElementById('detail-timeline');
  if (markers.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><p>추가된 기록이 없습니다.</p></div>';
    return;
  }

  listEl.innerHTML = markers.map((m) => {
    const cfg = MapManager.MARKER_ICONS[m.type] || MapManager.MARKER_ICONS.note;
    const time = new Date(m.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const preview = buildMarkerPreview(m);
    return `
      <div class="timeline-item" data-id="${m.id}">
        <div class="timeline-icon" style="background:${cfg.color}">${cfg.emoji}</div>
        <div class="timeline-content">
          <div class="timeline-header">
            <span class="timeline-type">${cfg.label}</span>
            <span class="timeline-time">${time}</span>
          </div>
          <div class="timeline-preview">${preview}</div>
        </div>
      </div>`;
  }).join('');

  listEl.querySelectorAll('.timeline-item').forEach((item) => {
    item.addEventListener('click', () => {
      const m = State.currentDetailMarkers.find((mk) => mk.id === item.dataset.id);
      if (m) {
        MapManager.panDetailTo(m.lat, m.lng);
        showDetailMarkerPopup(m);
      }
    });
  });
}

function buildMarkerPreview(m) {
  if (m.type === 'note')  return escapeHtml((m.text || '').slice(0, 80));
  if (m.type === 'photo') return `📷 사진 ${(m.photos || []).length}장${m.caption ? ` · ${escapeHtml(m.caption.slice(0,40))}` : ''}`;
  if (m.type === 'voice') return '🎙️ 음성 메모';
  if (m.type === 'apt') {
    const a = m.aptData || {};
    const parts = [];
    if (a.complexName) parts.push(a.complexName);
    if (a.dong)        parts.push(`${a.dong}동`);
    if (a.floor)       parts.push(`${a.floor}층`);
    const sum = PriceCalc.summarize(a);
    if (a.size)        parts.push(PriceCalc.formatSize(a));
    if (a.price)       parts.push(`매매 ${sum.sale != null ? PriceCalc.formatEok(sum.sale) : a.price}`);
    if (sum.jeonseRatio != null) parts.push(`전세가율 ${PriceCalc.formatPercent(sum.jeonseRatio)}`);
    return escapeHtml(parts.join(' · ')) || '매물 정보';
  }
  if (m.type === 'rate') {
    const r = m.ratings || {};
    const avg = Object.values(r).length
      ? (Object.values(r).reduce((a, b) => a + b, 0) / Object.values(r).length).toFixed(1)
      : '-';
    const g = normalizeGrades(m.grades);
    const gradeText = LOCATION_GRADE_ITEMS
      .filter((item) => g[item.key])
      .map((item) => `${item.label} ${g[item.key]}`)
      .join(' ');
    return `평균 평점 ${avg}점${gradeText ? ` · 입지 ${gradeText}` : ''}`;
  }
  if (m.type === 'checklist') {
    const cl = m.checklist || {};
    const counts = countCheckLevels(cl.checks);
    const name = cl.info && cl.info.complexName ? `${escapeHtml(cl.info.complexName)} · ` : '';
    return `🏢 ${name}좋음 ${counts.good} · 보통 ${counts.mid} · 나쁨 ${counts.bad}`;
  }
  return '';
}

// ── 마커 팝업 (상세 뷰) ──────────────────────────────────────

function showDetailMarkerPopup(marker) {
  const cfg  = MapManager.MARKER_ICONS[marker.type] || MapManager.MARKER_ICONS.note;
  const time = new Date(marker.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });

  let bodyHtml = '';

  if (marker.type === 'note') {
    bodyHtml = `<p class="popup-text">${escapeHtml(marker.text || '')}</p>`;
  } else if (marker.type === 'photo') {
    const imgs = (marker.photos || []).map((url) =>
      `<img src="${url}" class="popup-photo" />`
    ).join('');
    bodyHtml = `
      <div class="popup-photos">${imgs}</div>
      ${marker.caption ? `<p class="popup-caption">${escapeHtml(marker.caption)}</p>` : ''}`;
  } else if (marker.type === 'apt') {
    bodyHtml = buildAptPopupHtml(marker);
  } else if (marker.type === 'rate') {
    const r = marker.ratings || {};
    const labels = {
      transport: '교통', school: '학군', amenities: '편의시설',
      noise: '소음', parking: '주차', sunlight: '일조량', view: '조망'
    };
    bodyHtml = `
      <div class="popup-ratings">
        ${Object.entries(r).map(([k, v]) =>
          `<div class="rating-row">
            <span class="rating-label">${labels[k] || k}</span>
            <div class="rating-bar-wrap"><div class="rating-bar" style="width:${v*20}%"></div></div>
            <span class="rating-val">${v}</span>
          </div>`
        ).join('')}
      </div>
      ${marker.rateNote ? `<p class="popup-text">${escapeHtml(marker.rateNote)}</p>` : ''}
      ${buildGradeBadgesHtml(marker.grades) ? `
        <div class="checklist-result-title" style="margin-top:14px">🏅 입지 등급</div>
        ${buildGradeBadgesHtml(marker.grades)}
        <p class="disclaimer">${PriceCalc.DISCLAIMER}</p>` : ''}`;
  } else if (marker.type === 'voice') {
    bodyHtml = marker.audioDataUrl
      ? `<audio controls src="${marker.audioDataUrl}" class="popup-audio"></audio>`
      : '<p>음성 파일을 불러올 수 없습니다.</p>';
  } else if (marker.type === 'checklist') {
    bodyHtml = buildChecklistPopupHtml(marker);
  }

  document.getElementById('popup-icon').textContent  = cfg.emoji;
  document.getElementById('popup-type').textContent  = cfg.label;
  document.getElementById('popup-time').textContent  = time;
  document.getElementById('popup-body').innerHTML    = bodyHtml;
  document.getElementById('popup-marker-id').value  = marker.id;
  document.getElementById('modal-marker-popup').classList.add('active');
}

function closeDetailMarkerPopup() {
  document.getElementById('modal-marker-popup').classList.remove('active');
}

async function deleteCurrentMarker() {
  const id = document.getElementById('popup-marker-id').value;
  if (!id) return;
  if (!confirm('이 기록을 삭제할까요?')) return;

  await Storage.deleteMarker(id);
  State.currentDetailMarkers = State.currentDetailMarkers.filter((m) => m.id !== id);
  MapManager.removeDetailMarker(id);

  // 세션 마커 수 업데이트
  if (State.currentDetailSession) {
    State.currentDetailSession.markerCount = State.currentDetailMarkers.length;
    await Storage.saveSession(State.currentDetailSession);
  }

  closeDetailMarkerPopup();
  renderDetailTimeline(State.currentDetailMarkers);
  renderDetailCompare();
  document.getElementById('detail-stat-markers').textContent = State.currentDetailMarkers.length;
  showToast('삭제되었습니다.', 'info');
}

// ── 추적 중 마커 팝업 (간단) ─────────────────────────────────

function showTrackMarkerDetail(marker) {
  const cfg = MapManager.MARKER_ICONS[marker.type] || MapManager.MARKER_ICONS.note;
  showToast(`${cfg.emoji} ${cfg.label} 기록`, 'info');
}

// ── 설정 · 백업/공유 모달 ────────────────────────────────────

function openSettingsModal() {
  document.getElementById('modal-settings').classList.add('active');
  document.getElementById('btn-export-folder').hidden = !Backup.isFileSystemAccessSupported();

  const shareSupported = Backup.isShareSupported();
  document.getElementById('btn-share-backup').hidden = !shareSupported;
  document.getElementById('share-not-supported').hidden = shareSupported;

  document.getElementById('input-vworld-key').value = Config.getVworldApiKey();
}

function handleSaveVworldKey() {
  const key = document.getElementById('input-vworld-key').value.trim();
  if (!key) { showToast('브이월드 인증키를 입력해주세요.', 'warning'); return; }
  Config.setVworldApiKey(key);
  showToast('브이월드 API 키를 저장했습니다.', 'success');
}

function handleClearVworldKey() {
  Config.setVworldApiKey('');
  document.getElementById('input-vworld-key').value = '';
  showToast('브이월드 API 키를 삭제했습니다.', 'info');
}

function closeSettingsModal() {
  document.getElementById('modal-settings').classList.remove('active');
}

async function handleExportJson() {
  try {
    await Backup.exportToDownload();
    showToast('백업 파일을 저장했습니다.', 'success');
  } catch (e) {
    showToast(e.message || '내보내기에 실패했습니다.', 'error');
  }
}

async function handleImportJson(file) {
  if (!file) return;
  if (!confirm('가져온 백업으로 복원하면 기존 로컬 기록과 병합됩니다. 계속할까요?')) return;
  try {
    await Backup.importFromFile(file);
    showToast('백업 파일을 복원했습니다.', 'success');
    await renderHome();
  } catch (e) {
    showToast(e.message || '가져오기에 실패했습니다.', 'error');
  }
}

async function handleExportToFolder() {
  try {
    await Backup.exportToLocalFolder();
    showToast('선택한 폴더에 저장했습니다.', 'success');
  } catch (e) {
    showToast(e.message || '폴더 저장에 실패했습니다.', 'error');
  }
}

async function handleShareBackup() {
  try {
    await Backup.shareBackup();
  } catch (e) {
    if (e.name === 'AbortError') return; // 사용자가 공유 시트를 취소함
    showToast(e.message || '공유에 실패했습니다.', 'error');
  }
}

// ── 별점 표시 ────────────────────────────────────────────────

function updateStarDisplay(val) {
  document.getElementById('star-display').textContent = val > 0 ? '⭐'.repeat(val) : '미평가';
}

// ── 유틸 ─────────────────────────────────────────────────────

function showToast(msg, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = msg;
  document.getElementById('toast-container').appendChild(toast);
  setTimeout(() => toast.classList.add('show'), 10);
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 2800);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')} ${d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`;
}

function row(label, value) {
  return `<tr><td class="td-label">${label}</td><td class="td-val">${escapeHtml(value)}</td></tr>`;
}

function buildChecklistPopupHtml(marker) {
  const cl = marker.checklist || {};
  const info = cl.info || {};
  const checks = cl.checks || {};

  const counts = countCheckLevels(checks);
  const pct    = counts.total ? Math.round((counts.good / counts.total) * 100) : 0;

  const infoGroup = APT_CHECKLIST_SCHEMA.find((g) => g.key === 'basic');
  const infoRows = (infoGroup ? infoGroup.fields : [])
    .filter((f) => info[f.key])
    .map((f) => row(f.label, info[f.key]))
    .join('');

  const checkGroups = APT_CHECKLIST_SCHEMA.filter((g) => g.checks).map((g) => {
    const items = g.checks.map((c) => {
      const level = CHECK_LEVELS.find((l) => l.key === normalizeCheckValue(checks[`${g.key}.${c.key}`]));
      return `<div class="checklist-result-item ${level ? '' : 'no'}">${level ? level.icon : CHECK_UNRATED_ICON} ${escapeHtml(c.label)}${level ? ` — ${level.label}` : ''}</div>`;
    }).join('');
    return `<div class="checklist-result-group"><div class="checklist-result-title">${g.title}</div>${items}</div>`;
  }).join('');

  return `
    <div class="checklist-summary">
      <span class="checklist-summary-val">좋음 ${counts.good}/${counts.total}</span>
      <div class="checklist-summary-bar"><div class="checklist-summary-fill" style="width:${pct}%"></div></div>
      <span class="checklist-counts">보통 ${counts.mid} · 나쁨 ${counts.bad}</span>
    </div>
    ${infoRows ? `<table class="popup-table" style="margin-bottom:12px">${infoRows}</table>` : ''}
    ${checkGroups}
    ${marker.checklistMemo ? `<p class="popup-text" style="margin-top:10px">${escapeHtml(marker.checklistMemo)}</p>` : ''}`;
}

// 매물 팝업: 입력값과 함께 평단가 · 전세가율 · 갭을 계산해 보여준다.
function buildAptPopupHtml(marker) {
  const a = marker.aptData || {};
  const sum = PriceCalc.summarize(a);
  const price  = sum.sale != null ? PriceCalc.formatEok(sum.sale) : (a.price || '-');
  const jeonse = sum.jeonse != null ? PriceCalc.formatEok(sum.jeonse) : (a.jeonse || '-');
  const isToh  = Regulations.isToh(sessionRegionName(State.currentDetailSession));
  const warnings = PriceCalc.validate(sum.sale, sum.jeonse);

  return `
    <table class="popup-table">
      ${a.complexName ? row('단지명', a.complexName) : ''}
      ${row('동/호', a.dong ? `${a.dong}동` : '-')}
      ${row('층수', a.floor ? `${a.floor}층` : '-')}
      ${row(a.sizeUnit === 'm2' ? '공급면적' : '면적', a.size ? PriceCalc.formatSize(a) : '-')}
      ${row('매매가', price)}
      ${row('전세가', jeonse)}
      ${a.priceSource ? row('가격 구분', PriceCalc.SOURCE_LABEL[sum.source]) : ''}
      ${sum.pricePerPyeong != null ? row('평단가', PriceCalc.formatPerPyeong(sum.pricePerPyeong)) : ''}
      ${sum.jeonseRatio != null ? row('전세가율', PriceCalc.formatPercent(sum.jeonseRatio)) : ''}
      ${sum.gap != null ? row('갭', PriceCalc.formatEok(sum.gap)) : ''}
      ${row('방향', a.direction || '-')}
    </table>
    ${warnings.map((w) => `<div class="calc-warn">⚠️ ${escapeHtml(w)}</div>`).join('')}
    ${isToh && sum.gap != null ? `<div class="calc-note">ⓘ ${Regulations.TOH_GAP_NOTE}.</div>` : ''}
    ${a.notes ? `<p class="popup-text" style="margin-top:10px">${escapeHtml(a.notes)}</p>` : ''}`;
}

// ── 매물 비교표 ──────────────────────────────────────────────

/**
 * 비교표 HTML. 매물이 열, 지표가 행이다.
 * 평단가 최저 · 전세가율 최고 · 갭 최소를 ★ 로 표시하고, 토허 지역 매물은 갭 강조에서 뺀다.
 */
function buildCompareTableHtml(columns) {
  const best = Compare.bestValues(columns);
  const hasToh = columns.some((c) => c.isToh);
  const sources = new Set(columns.filter((c) => c.summary.sale != null).map((c) => c.summary.source));

  const headCells = columns.map((c) => {
    const sub = [c.dong && `${c.dong}동`, c.floor && `${c.floor}층`].filter(Boolean).join(' ');
    return `
      <th scope="col">
        <button type="button" class="compare-col-head" data-marker-id="${escapeHtml(c.id)}" data-session-id="${escapeHtml(c.sessionId)}">${escapeHtml(c.complexName || '단지명 없음')}</button>
        ${sub ? `<div class="compare-col-sub">${escapeHtml(sub)}</div>` : ''}
      </th>`;
  }).join('');

  const line = (label, cellFn) =>
    `<tr><th scope="row">${label}</th>${columns.map((c) => cellFn(c)).join('')}</tr>`;
  const plain = (text) => `<td>${escapeHtml(text || PriceCalc.MISSING)}</td>`;
  const metric = (c, text, bestSet, bestLabel, extra = '') => {
    const isBest = bestSet && bestSet.has(c.id);
    return `<td class="${isBest ? 'best' : ''}">${text}${isBest ? `<span class="compare-best-mark" title="${bestLabel}" aria-label="${bestLabel}">★</span>` : ''}${extra}</td>`;
  };
  const tohInfo = `<span class="compare-info" title="${Regulations.TOH_GAP_NOTE}" aria-label="${Regulations.TOH_GAP_NOTE}">ⓘ</span>`;

  const rows = [
    line('지역', (c) => `<td>${escapeHtml(c.regionName || PriceCalc.MISSING)}<div class="reg-chips">${buildRegChipsHtml(c.regionName)}</div></td>`),
    line('조사일', (c) => plain(c.date)),
    line('면적', (c) => plain(c.sizeText)),
    line('매매가', (c) => plain(PriceCalc.formatEok(c.summary.sale))),
    line('전세가', (c) => plain(PriceCalc.formatEok(c.summary.jeonse))),
    line('평단가', (c) => metric(c, PriceCalc.formatPerPyeong(c.summary.pricePerPyeong), best.pricePerPyeong, '평단가 최저')),
    line('전세가율', (c) => metric(c, PriceCalc.formatPercent(c.summary.jeonseRatio), best.jeonseRatio, '전세가율 최고')),
    line('갭', (c) => metric(c, PriceCalc.formatEok(c.summary.gap), best.gap, '갭 최소', c.isToh && c.summary.gap != null ? tohInfo : '')),
    line('가격 구분', (c) => plain(c.summary.sale != null || c.summary.jeonse != null ? PriceCalc.SOURCE_LABEL[c.summary.source] : '')),
    line('방향', (c) => plain(c.direction)),
  ].join('');

  const legend = [
    '★ 평단가 최저 · 전세가율 최고 · 갭 최소 (비교할 값이 2개 이상일 때만 표시).',
    hasToh ? `ⓘ ${Regulations.TOH_GAP_NOTE}. 그래서 이 지역 매물은 갭 최소 표시에서 뺍니다.` : '',
    sources.size > 1 ? '호가와 실거래가가 섞여 있습니다. 기준이 다른 값끼리는 그대로 견주기 어렵습니다.' : '',
    '평단가는 공급면적(㎡)을 넣은 매물만 계산합니다.',
    PriceCalc.DISCLAIMER,
  ].filter(Boolean).map((t) => `<div>${t}</div>`).join('');

  return `
    <div class="compare-scroll">
      <table class="compare-table">
        <thead><tr><th scope="row">단지</th>${headCells}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="compare-legend">${legend}</div>`;
}

// 비교 화면(하단 메뉴 "비교"): 모든 임장의 매물 기록을 한 표에서 견준다.
async function renderCompareView() {
  const sessions = await Storage.getSessions();
  const markers = await Storage.getAllMarkers();
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  State.compareEntries = markers
    .filter((m) => m.type === 'apt' && sessionById.has(m.sessionId))
    .map((m) => ({ marker: m, session: sessionById.get(m.sessionId) }));

  // 지역 · 정렬 선택 상자. 고른 값은 다시 그려도 유지한다.
  const regionSel = document.getElementById('compare-region');
  const sortSel   = document.getElementById('compare-sort');
  const prevRegion = regionSel.value;
  const regions = [...new Set(State.compareEntries.map((e) => sessionRegionName(e.session)).filter(Boolean))].sort();
  regionSel.innerHTML = ['<option value="">전체 지역</option>']
    .concat(regions.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`))
    .join('');
  regionSel.value = regions.includes(prevRegion) ? prevRegion : '';
  if (sortSel.options.length === 0) {
    sortSel.innerHTML = Object.entries(Compare.SORT_KEYS)
      .map(([key, cfg]) => `<option value="${key}">${cfg.label}</option>`)
      .join('');
  }

  renderCompareTable();
}

function renderCompareTable() {
  const wrap = document.getElementById('compare-table-wrap');
  const csvBtn = document.getElementById('btn-compare-csv');
  const region = document.getElementById('compare-region').value;
  const sortKey = document.getElementById('compare-sort').value;

  const entries = region
    ? State.compareEntries.filter((e) => sessionRegionName(e.session) === region)
    : State.compareEntries;
  State.compareColumns = Compare.sortColumns(Compare.buildColumns(entries, Regulations.todayString()), sortKey);

  csvBtn.hidden = State.compareColumns.length === 0;
  if (State.compareColumns.length === 0) {
    wrap.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <p>비교할 매물 기록이 없어요.<br>임장 중 <b>+ 기록 추가 → 🏠 매물</b>에<br>매매가 · 전세가를 남기면 여기서 견줄 수 있어요.</p>
      </div>`;
    return;
  }
  wrap.innerHTML = buildCompareTableHtml(State.compareColumns);
}

// 상세보기 화면: 이 임장에서 남긴 매물이 2개 이상이면 그 자리에서 비교표를 보여준다.
function renderDetailCompare() {
  const section = document.getElementById('detail-compare-section');
  const session = State.currentDetailSession;
  if (!section || !session) return;

  const entries = State.currentDetailMarkers.map((marker) => ({ marker, session }));
  const columns = Compare.buildColumns(entries, Regulations.todayString());
  section.hidden = columns.length < 2;
  document.getElementById('detail-compare-wrap').innerHTML = columns.length < 2 ? '' : buildCompareTableHtml(columns);
}

// 비교표의 단지 이름을 누르면: 비교 화면에서는 그 임장의 상세보기로, 상세보기에서는 지도의 그 기록으로 간다.
function handleCompareHeadClick(btn) {
  if (State.currentView === 'detail') {
    const m = State.currentDetailMarkers.find((mk) => mk.id === btn.dataset.markerId);
    if (m) {
      MapManager.panDetailTo(m.lat, m.lng);
      showDetailMarkerPopup(m);
    }
    return;
  }
  openDetailView(btn.dataset.sessionId, 'compare');
}

function handleExportCompareCsv() {
  if (State.compareColumns.length === 0) return;
  const blob = new Blob([Compare.toCsv(State.compareColumns)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `imgangr-apt-compare-${Regulations.todayString()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('매물 비교표를 CSV 파일로 저장했습니다.', 'success');
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.readAsDataURL(blob);
  });
}

// ── 이벤트 리스너 등록 ───────────────────────────────────────

function bindEvents() {
  // 네비게이션
  // data-view가 없는 항목(예: 매뉴얼 링크)은 일반 링크로 동작한다.
  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const view = btn.dataset.view;
      if (view === 'records') await renderRecords();
      if (view === 'compare') await renderCompareView();
      showView(view);
    });
  });

  // 홈
  document.getElementById('btn-new-session').addEventListener('click', openNewSessionModal);
  document.getElementById('btn-cancel-session').addEventListener('click', closeNewSessionModal);
  document.getElementById('btn-start-session').addEventListener('click', startSession);
  document.getElementById('input-region-name').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') startSession();
  });

  // 추적 컨트롤
  document.getElementById('btn-add-marker').addEventListener('click', () => openMarkerModal({ mode: 'track' }));
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-end-session').addEventListener('click', confirmEndSession);

  // 지적편집도 토글
  document.getElementById('btn-toggle-cadastral-track').addEventListener('click', () => toggleCadastralLayer('track'));
  document.getElementById('btn-toggle-cadastral-detail').addEventListener('click', () => toggleCadastralLayer('detail'));

  // 임장 종료 모달
  document.getElementById('btn-cancel-end').addEventListener('click', cancelEndSession);
  document.getElementById('btn-confirm-end').addEventListener('click', endSession);
  document.getElementById('overall-rating').addEventListener('input', (e) => {
    updateStarDisplay(parseInt(e.target.value));
  });

  // 마커 모달
  document.getElementById('btn-close-marker').addEventListener('click', closeMarkerModal);
  document.getElementById('btn-save-marker').addEventListener('click', saveMarker);
  document.querySelectorAll('.marker-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchMarkerTab(tab.dataset.type));
  });

  // 좋음 · 보통 · 나쁨 / S · A · B · C 토글 (모달을 열 때마다 새로 그리므로 위임으로 받는다)
  document.getElementById('modal-marker').addEventListener('click', (e) => {
    const btn = e.target.closest('.level-btn');
    if (btn) handleLevelToggleClick(btn);
  });

  // 매물 탭: 가격 · 면적을 입력하는 동안 바로 계산
  ['marker-apt-size', 'marker-apt-price', 'marker-apt-jeonse'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateAptCalcBox);
  });

  // 사진 입력
  document.getElementById('input-photo').addEventListener('change', (e) => {
    handlePhotoSelect(e.target.files);
  });

  // 음성 녹음
  document.getElementById('btn-record-audio').addEventListener('click', toggleAudioRecording);

  // 평가 슬라이더
  document.querySelectorAll('.rating-slider').forEach((slider) => {
    slider.addEventListener('input', () => {
      slider.nextElementSibling.textContent = slider.value;
    });
  });

  // 마커 팝업 닫기
  document.getElementById('btn-close-popup').addEventListener('click', closeDetailMarkerPopup);
  document.getElementById('btn-delete-marker').addEventListener('click', deleteCurrentMarker);

  // 상세 뷰 뒤로가기
  document.getElementById('btn-detail-back').addEventListener('click', async () => {
    if (State.detailReturnView === 'compare') {
      await renderCompareView();
      showView('compare');
      return;
    }
    await renderRecords();
    showView('records');
  });

  // 매물 비교
  document.getElementById('compare-region').addEventListener('change', renderCompareTable);
  document.getElementById('compare-sort').addEventListener('change', renderCompareTable);
  document.getElementById('btn-compare-csv').addEventListener('click', handleExportCompareCsv);
  ['compare-table-wrap', 'detail-compare-wrap'].forEach((id) => {
    document.getElementById(id).addEventListener('click', (e) => {
      const btn = e.target.closest('.compare-col-head');
      if (btn) handleCompareHeadClick(btn);
    });
  });

  // 기록 검색
  document.getElementById('records-search').addEventListener('input', (e) => {
    renderRecords(e.target.value);
  });

  // 설정 · 백업/공유
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-close-settings').addEventListener('click', closeSettingsModal);
  document.getElementById('btn-save-vworld-key').addEventListener('click', handleSaveVworldKey);
  document.getElementById('btn-clear-vworld-key').addEventListener('click', handleClearVworldKey);
  document.getElementById('btn-export-json').addEventListener('click', handleExportJson);
  document.getElementById('btn-export-folder').addEventListener('click', handleExportToFolder);
  document.getElementById('btn-share-backup').addEventListener('click', handleShareBackup);
  document.getElementById('input-import-json').addEventListener('change', (e) => {
    handleImportJson(e.target.files[0]);
    e.target.value = '';
  });

  // 모달 외부 클릭으로 닫기
  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal && modal.id !== 'modal-marker' && modal.id !== 'modal-end-session') {
        modal.classList.remove('active');
      }
    });
  });
}

// ── 앱 초기화 ────────────────────────────────────────────────

async function init() {
  try {
    await Storage.init();
    bindEvents();
    renderGradeCriteria();
    await renderHome();
    showView('home');
  } catch (e) {
    console.error('초기화 실패:', e);
    document.body.innerHTML = `<div style="padding:2rem;text-align:center;color:#EF4444">
      <h2>앱 초기화에 실패했습니다.</h2>
      <p>${e.message}</p>
    </div>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
