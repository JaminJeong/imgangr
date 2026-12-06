/**
 * regulations.js
 * 지역 규제 데이터(토지거래허가구역 · 조정대상지역 · 투기과열지구)와 조회 함수.
 *
 * 임장 지역명(구)을 넣으면 그 지역의 규제 상태를 알려준다. 토지거래허가구역에서는
 * 실거주 의무 때문에 전세를 낀 매수(갭투자)가 사실상 막히므로, 갭 값을 읽는 법이 달라진다.
 *
 * ⚠️ 이 데이터는 apt_report 저장소의 규제 데이터(price/regulations.csv, 시장조사 보고서)를
 *    옮긴 것으로, 원본에서도 전 항목이 "원문 확인 필요" 상태다. 화면에는 항상
 *    기준일과 "확인 필요" 표시를 함께 보여준다. 지정이 연장 · 해제되면 이 파일을 고친다.
 *    상세 배경: docs/apt-report-review.md
 */

// 이 데이터를 마지막으로 정리한 날짜
const REGULATION_AS_OF = '2026-12-06';

const SEOUL_DISTRICTS = [
  '강남구', '강동구', '강북구', '강서구', '관악구', '광진구', '구로구', '금천구', '노원구',
  '도봉구', '동대문구', '동작구', '마포구', '서대문구', '서초구', '성동구', '성북구', '송파구',
  '양천구', '영등포구', '용산구', '은평구', '종로구', '중구', '중랑구',
];

const GYEONGGI_1015_REGIONS = [
  '과천시', '광명시', '의왕시', '하남시',
  '성남시 분당구', '성남시 수정구', '성남시 중원구',
  '수원시 영통구', '수원시 장안구', '수원시 팔달구',
  '안양시 동안구', '용인시 수지구',
];

// 같은 발표로 묶인 지역은 규칙을 한 번만 적는다.
const REGULATION_GROUPS = [
  {
    basis: '10·15 대책(2025-10-15)',
    regions: SEOUL_DISTRICTS.map((d) => `서울시 ${d}`).concat(GYEONGGI_1015_REGIONS),
    rules: [
      { type: '토허', designated: '2025-10-20', expires: '2026-12-31' },
      { type: '조정', designated: '2025-10-16', expires: null }, // 해제 시까지라 만료일 없음
      { type: '투기', designated: '2025-10-16', expires: null },
    ],
  },
  {
    basis: '2026-07 추가 지정',
    regions: ['화성시 동탄구', '용인시 기흥구', '구리시'],
    rules: [
      { type: '토허', designated: '2026-07', expires: '2027-12-31' }, // 지정 일자 미확인
    ],
  },
];

// 같은 이름의 구가 있는 다른 광역시. 입력에 이 이름이 있으면 서울 · 경기 지역으로 보지 않는다.
const OTHER_METRO_NAMES = ['부산', '대구', '인천', '광주', '대전', '울산'];

const REGULATION_TYPE_ORDER = ['토허', '조정', '투기'];

const Regulations = {
  AS_OF: REGULATION_AS_OF,

  /** 토허 지역 매물의 갭 값 옆에 붙이는 설명 */
  TOH_GAP_NOTE: '토지거래허가구역: 실거주 의무로 전세를 낀 매수가 사실상 막혀 있습니다',

  LABEL: { 토허: '토지거래허가구역', 조정: '조정대상지역', 투기: '투기과열지구' },

  /** 전체 규제 목록을 1행 = (지역, 종류) 로 펼친 것 */
  rows: REGULATION_GROUPS.flatMap((g) =>
    g.regions.flatMap((region) => g.rules.map((rule) => ({ region, basis: g.basis, ...rule })))
  ),

  /** 오늘 날짜 (YYYY-MM-DD, 기기 현지 시간 기준) */
  todayString(now = new Date()) {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  /** "YYYY-MM" 은 그 달 1일로 본다 */
  _fullDate(d) {
    return d.length === 7 ? `${d}-01` : d;
  },

  _daysBetween(from, to) {
    const ms = Date.parse(`${this._fullDate(to)}T00:00:00Z`) - Date.parse(`${this._fullDate(from)}T00:00:00Z`);
    return Math.round(ms / 86400000);
  },

  /**
   * 자유롭게 적은 지역명에서 규제 데이터의 지역을 찾는다. 없으면 null.
   *   "성동구" → "서울시 성동구" / "분당" → "성남시 분당구" / "의왕" → "의왕시"
   *   "부산 강서구" → null (서울 강서구와 이름만 같은 다른 지역)
   */
  match(regionName) {
    const input = String(regionName || '').replace(/\s/g, '');
    if (!input) return null;

    const regions = [...new Set(this.rows.map((r) => r.region))];
    let best = null;
    let bestLen = 0;

    regions.forEach((region) => {
      const [city, district] = region.split(' ');
      const cityCore = city.replace(/시$/, '');
      // 구가 있으면 구 이름으로, 없으면(의왕시 등) 시 이름으로 찾는다.
      const full = district || city;
      const core = full.replace(/[시구]$/, '');
      // 한 글자짜리("중")는 아무 데나 걸리므로 "중구"처럼 온전한 이름일 때만 인정한다.
      const token = input.includes(full) ? full : (core.length >= 2 && input.includes(core) ? core : null);
      if (!token) return;

      const namesOtherMetro = OTHER_METRO_NAMES.some((n) => input.includes(n));
      if (namesOtherMetro && !input.includes(cityCore)) return;

      if (token.length > bestLen) {
        best = region;
        bestLen = token.length;
      }
    });

    return best;
  },

  _isActive(row, date) {
    return this._fullDate(row.designated) <= date && (row.expires == null || date <= row.expires);
  },

  /**
   * 지역 · 날짜의 규제 상태.
   *   active: 그 날짜에 유효한 규제 (토허 · 조정 · 투기 순)
   *   lapsed: 데이터상 만료일이 지난 규제 — 연장됐을 수 있으므로 숨기지 않고 "확인 필요"로 보여준다
   */
  forRegion(regionName, date = this.todayString()) {
    const region = this.match(regionName);
    if (!region) return { region: null, active: [], lapsed: [] };

    const byOrder = (a, b) => REGULATION_TYPE_ORDER.indexOf(a.type) - REGULATION_TYPE_ORDER.indexOf(b.type);
    const mine = this.rows.filter((r) => r.region === region);
    return {
      region,
      active: mine.filter((r) => this._isActive(r, date)).sort(byOrder),
      lapsed: mine.filter((r) => r.expires != null && date > r.expires).sort(byOrder),
    };
  },

  /** 그 날짜에 토지거래허가구역이 유효한 지역인지 */
  isToh(regionName, date = this.todayString()) {
    return this.forRegion(regionName, date).active.some((r) => r.type === '토허');
  },

  /**
   * 주어진 지역들 가운데 within 일 안에 만료되는 유효 규제 (홈 화면 알림용).
   * 같은 (지역, 종류)는 한 번만 돌려준다.
   */
  expiringSoon(regionNames, date = this.todayString(), within = 30) {
    const seen = new Set();
    const out = [];
    (regionNames || []).forEach((name) => {
      this.forRegion(name, date).active.forEach((r) => {
        if (r.expires == null) return;
        const daysLeft = this._daysBetween(date, r.expires);
        const key = `${r.region}|${r.type}`;
        if (daysLeft < 0 || daysLeft > within || seen.has(key)) return;
        seen.add(key);
        out.push({ ...r, daysLeft });
      });
    });
    return out;
  },

  /** 배지 글자: "토허 ~2026-12-31", "조정" */
  formatBadge(row) {
    return row.expires ? `${row.type} ~${row.expires}` : row.type;
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = Regulations;
