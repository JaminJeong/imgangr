/**
 * manual.js
 * 사용자 매뉴얼 페이지의 동적 기능: 목차 칩/스크롤 추적, 본문 검색·하이라이트,
 * 화면 탐색기, 단계 안내, 탭, 권한 확인, 체크리스트(기기에 저장), 테마 전환.
 * 원문 Markdown: docs/manual/README.md
 */
const CHECKLIST_STORAGE_KEY = 'imgangr-manual-checklist';
const THEME_STORAGE_KEY = 'imgangr-manual-theme';

const RATE_ITEMS = ['교통', '학군', '편의시설', '소음', '주차', '일조량', '조망'];

const HOTSPOT_TEXT = {
  settings: ['⚙️ 설정 · 백업', '백업 파일 저장/복원, 동기화 폴더 저장, 메일 등으로 공유를 할 수 있는 창을 엽니다.', '#backup'],
  stats:    ['📊 누적 통계', '지금까지의 총 임장 횟수와 총 이동 거리를 합산해 보여줍니다.', '#screens'],
  new:      ['📍 새 임장 시작', '구 이름을 입력하고 GPS 경로 기록을 시작합니다.', '#begin'],
  recent:   ['🗂️ 최근 임장 기록', '최신 5건이 카드로 표시됩니다. 카드를 누르면 상세 화면으로 이동합니다.', '#detail'],
  nav:      ['🧭 하단 메뉴', '홈 · 기록 · 매뉴얼 사이를 이동합니다. 추적·상세 화면에서는 숨겨집니다.', '#screens'],
};

// localStorage는 사생활 보호 모드 등에서 예외를 던질 수 있으므로 감싸서 쓴다.
const SafeStore = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* 저장 불가 시 무시 */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* 저장 불가 시 무시 */ }
  },
};

// ── 목차 칩 + 스크롤 추적 ────────────────────────────────────

function buildChips() {
  const chips = document.getElementById('m-chips');
  chips.innerHTML = [...document.querySelectorAll('.m-section')]
    .map((s) => `<a class="m-chip" href="#${s.id}" data-target="${s.id}">${s.dataset.title}</a>`)
    .join('');
}

function setActiveChip(id) {
  const chips = document.getElementById('m-chips');
  chips.querySelectorAll('.m-chip').forEach((c) => {
    const active = c.dataset.target === id;
    c.classList.toggle('active', active);
    // scrollIntoView는 페이지 세로 스크롤까지 건드리므로 가로 위치만 직접 맞춘다.
    if (active) {
      chips.scrollTo({ left: c.offsetLeft - chips.clientWidth / 2 + c.clientWidth / 2, behavior: 'smooth' });
    }
  });
}

function initScrollSpy() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setActiveChip(e.target.id); });
  }, { rootMargin: '-160px 0px -60% 0px' });
  document.querySelectorAll('.m-section').forEach((s) => observer.observe(s));

  const topBtn = document.getElementById('btn-top');
  window.addEventListener('scroll', () => { topBtn.hidden = window.scrollY < 600; }, { passive: true });
  topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

// ── 검색 ─────────────────────────────────────────────────────

function clearHighlights() {
  document.querySelectorAll('mark[data-hit]').forEach((m) => {
    m.replaceWith(document.createTextNode(m.textContent));
  });
  document.querySelectorAll('.m-section').forEach((s) => s.normalize());
}

function highlightIn(section, query) {
  const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement.closest('script, style, button.m-hot')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const q = query.toLowerCase();
  const nodes = [];
  while (walker.nextNode()) {
    if (walker.currentNode.nodeValue.toLowerCase().includes(q)) nodes.push(walker.currentNode);
  }

  const marks = [];
  nodes.forEach((node) => {
    const text = node.nodeValue;
    const lower = text.toLowerCase();
    const frag = document.createDocumentFragment();
    let pos = 0;
    let idx;
    while ((idx = lower.indexOf(q, pos)) !== -1) {
      frag.append(text.slice(pos, idx));
      const mark = document.createElement('mark');
      mark.dataset.hit = '';
      mark.textContent = text.slice(idx, idx + q.length);
      frag.append(mark);
      marks.push(mark);
      pos = idx + q.length;
    }
    frag.append(text.slice(pos));
    node.replaceWith(frag);
  });
  return marks;
}

// 검색어가 숨겨진 영역(탭 패널, FAQ, 단계 설명) 안에 있으면 펼쳐서 보이게 한다.
function revealMark(mark) {
  const details = mark.closest('details');
  if (details) details.open = true;

  const panel = mark.closest('.m-panel');
  if (panel) activateMarkerTab(panel.dataset.panel);

  const osPanel = mark.closest('.m-os-panel');
  if (osPanel) activateOsTab(osPanel.dataset.os);

  const step = mark.closest('.m-steps li');
  if (step) setStep(step.closest('[data-stepper]'), [...step.parentElement.children].indexOf(step));
}

function runSearch(query) {
  clearHighlights();
  const q = query.trim();
  const sections = document.querySelectorAll('.m-section');
  const countEl = document.getElementById('m-search-count');
  let total = 0;
  let firstMark = null;

  sections.forEach((s) => {
    const chip = document.querySelector(`.m-chip[data-target="${s.id}"]`);
    if (!q) {
      s.classList.remove('hide');
      chip.classList.remove('dim');
      return;
    }
    const marks = highlightIn(s, q);
    s.classList.toggle('hide', marks.length === 0);
    chip.classList.toggle('dim', marks.length === 0);
    if (marks.length) {
      revealMark(marks[0]);
      firstMark = firstMark || marks[0];
    }
    total += marks.length;
  });

  countEl.textContent = q ? `${total}건` : '';
  document.getElementById('m-empty').hidden = !q || total > 0;
  if (firstMark) firstMark.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function initSearch() {
  const input = document.getElementById('m-search');
  let timer = null;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value), 200);
  });

  // ?q=백업 형태로 들어오면 바로 검색한다.
  const initial = new URLSearchParams(location.search).get('q');
  if (initial) {
    input.value = initial;
    runSearch(initial);
  }
}

// ── 화면 탐색기 ──────────────────────────────────────────────

function showHotspot(key) {
  const [title, desc, link] = HOTSPOT_TEXT[key];
  document.querySelectorAll('.m-hot').forEach((h) => h.classList.toggle('active', h.dataset.hot === key));
  document.getElementById('m-explain').innerHTML =
    `<b>${title}</b>${desc}<br><a href="${link}">자세히 보기 →</a>`;
}

function initExplorer() {
  document.querySelectorAll('.m-hot').forEach((h) => {
    h.addEventListener('click', () => showHotspot(h.dataset.hot));
  });
  showHotspot('new');
}

// ── 단계 안내 ────────────────────────────────────────────────

function setStep(stepper, index) {
  const items = stepper.querySelectorAll('.m-steps li');
  const i = Math.max(0, Math.min(items.length - 1, index));
  stepper.dataset.current = i;
  items.forEach((li, n) => {
    li.classList.toggle('done', n < i);
    li.classList.toggle('current', n === i);
  });
  stepper.querySelector('[data-step="prev"]').disabled = i === 0;
  stepper.querySelector('[data-step="next"]').disabled = i === items.length - 1;
  stepper.querySelector('.m-step-pos').textContent = `${i + 1} / ${items.length}`;
}

function initSteppers() {
  document.querySelectorAll('[data-stepper]').forEach((stepper) => {
    stepper.querySelectorAll('.m-steps li').forEach((li, n) => {
      li.addEventListener('click', () => setStep(stepper, n));
    });
    stepper.querySelector('[data-step="prev"]').addEventListener('click', () => setStep(stepper, +stepper.dataset.current - 1));
    stepper.querySelector('[data-step="next"]').addEventListener('click', () => setStep(stepper, +stepper.dataset.current + 1));
    setStep(stepper, 0);
  });
}

// ── 기록 종류 탭 + 평가 미리보기 ─────────────────────────────

function activateMarkerTab(type) {
  document.querySelectorAll('.m-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === type));
  document.querySelectorAll('.m-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === type));
}

function initMarkerTabs() {
  document.querySelectorAll('.m-tab').forEach((t) => {
    t.addEventListener('click', () => activateMarkerTab(t.dataset.tab));
  });

  const demo = document.getElementById('m-rate-demo');
  demo.innerHTML = RATE_ITEMS.map((label) => `
    <label class="m-rate-row">
      <span>${label}</span>
      <input type="range" min="1" max="5" value="3" />
      <output>3</output>
    </label>`).join('') + '<div class="m-rate-avg"></div>';

  const updateAvg = () => {
    const values = [...demo.querySelectorAll('input')].map((i) => +i.value);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    demo.querySelector('.m-rate-avg').textContent = `평균 ${avg.toFixed(1)}점`;
  };
  demo.querySelectorAll('input').forEach((input) => {
    input.addEventListener('input', () => {
      input.nextElementSibling.textContent = input.value;
      updateAvg();
    });
  });
  updateAvg();
}

// ── 권한: OS별 안내 + 현재 기기 상태 확인 ────────────────────

function activateOsTab(os) {
  document.querySelectorAll('.m-os-tab').forEach((t) => t.classList.toggle('active', t.dataset.os === os));
  document.querySelectorAll('.m-os-panel').forEach((p) => p.classList.toggle('active', p.dataset.os === os));
}

function detectOs() {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

async function queryPermission(name) {
  if (!navigator.permissions) return '확인 불가';
  try {
    const { state } = await navigator.permissions.query({ name });
    return { granted: '✅ 허용됨', denied: '⛔ 차단됨', prompt: '❔ 사용 시 물어봄' }[state] || state;
  } catch {
    return '확인 불가 (이 브라우저 미지원)';
  }
}

async function checkPermissions() {
  const result = document.getElementById('m-perm-result');
  const secure = window.isSecureContext
    ? '✅ 보안 연결(HTTPS) — 위치·카메라·마이크 사용 가능'
    : '⛔ 보안 연결 아님 — HTTPS 주소로 접속해야 합니다';
  const [geo, cam, mic] = await Promise.all(
    ['geolocation', 'camera', 'microphone'].map(queryPermission),
  );
  result.innerHTML = `
    <li>${secure}</li>
    <li>📍 위치: ${geo}</li>
    <li>📷 카메라: ${cam}</li>
    <li>🎙️ 마이크: ${mic}</li>`;
}

function initPermissions() {
  document.querySelectorAll('.m-os-tab').forEach((t) => {
    t.addEventListener('click', () => activateOsTab(t.dataset.os));
  });
  activateOsTab(detectOs());
  document.getElementById('btn-perm-check').addEventListener('click', checkPermissions);
}

// ── 백업 기능 지원 여부 배지 ─────────────────────────────────

function initEnvBadges() {
  let shareOk = false;
  try {
    shareOk = !!navigator.canShare &&
      navigator.canShare({ files: [new File(['{}'], 'probe.json', { type: 'application/json' })] });
  } catch { shareOk = false; }
  const support = {
    folder: typeof window.showDirectoryPicker === 'function',
    share: shareOk,
  };
  document.querySelectorAll('[data-env]').forEach((card) => {
    const ok = support[card.dataset.env];
    const badge = card.querySelector('.m-env');
    badge.classList.add(ok ? 'ok' : 'no');
    badge.textContent = ok ? '이 기기에서 사용 가능' : '이 기기에서는 표시되지 않음';
  });
}

// ── 체크리스트 ───────────────────────────────────────────────

function loadChecklist() {
  try { return JSON.parse(SafeStore.get(CHECKLIST_STORAGE_KEY)) || {}; } catch { return {}; }
}

function updateProgress() {
  const boxes = [...document.querySelectorAll('#m-checklist input')];
  const done = boxes.filter((b) => b.checked).length;
  document.getElementById('m-progress-bar').style.width = `${(done / boxes.length) * 100}%`;
  document.getElementById('m-progress-text').textContent =
    done === boxes.length ? `${done} / ${boxes.length} 완료 🎉` : `${done} / ${boxes.length}`;
}

function initChecklist() {
  const saved = loadChecklist();
  const boxes = document.querySelectorAll('#m-checklist input');
  boxes.forEach((b) => {
    b.checked = !!saved[b.dataset.key];
    b.addEventListener('change', () => {
      saved[b.dataset.key] = b.checked;
      SafeStore.set(CHECKLIST_STORAGE_KEY, JSON.stringify(saved));
      updateProgress();
    });
  });
  document.getElementById('btn-check-reset').addEventListener('click', () => {
    boxes.forEach((b) => { b.checked = false; saved[b.dataset.key] = false; });
    SafeStore.remove(CHECKLIST_STORAGE_KEY);
    updateProgress();
  });
  updateProgress();
}

// ── 테마 ─────────────────────────────────────────────────────

function initTheme() {
  const root = document.documentElement;
  const saved = SafeStore.get(THEME_STORAGE_KEY);
  if (saved) root.dataset.theme = saved;

  document.getElementById('btn-theme').addEventListener('click', () => {
    const isDark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = isDark ? 'light' : 'dark';
    SafeStore.set(THEME_STORAGE_KEY, root.dataset.theme);
  });
}

// ── 초기화 ───────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  buildChips();
  initScrollSpy();
  initExplorer();
  initSteppers();
  initMarkerTabs();
  initPermissions();
  initEnvBadges();
  initChecklist();
  initSearch();
});
