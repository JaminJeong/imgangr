/**
 * compare.js
 * 매물 비교표의 데이터 모델과 CSV 내보내기 (순수 함수만 둔다. 화면 그리기는 app.js).
 * apt_report 저장소의 "단지 비교"를 현장 기록에 맞게 줄인 것이다:
 *   - 매물이 열, 지표가 행
 *   - 평단가 최저 · 전세가율 최고 · 갭 최소를 강조
 *   - 토지거래허가구역 매물은 갭 최소 강조에서 뺀다 (갭투자가 사실상 막혀 있어 "유리한 값"이 아니다)
 * 상세 배경: docs/apt-report-review.md
 */
const CompareDeps = (typeof module !== 'undefined' && module.exports)
  ? { PriceCalc: require('./priceCalc.js'), Regulations: require('./regulations.js') }
  : { PriceCalc, Regulations };

// CSV 의 "출처" 열 값. apt_report 의 prices.csv 는 직접 조사한 호가를 "직접 조사"로 적는다.
const COMPARE_CSV_SOURCE = { asking: '직접 조사', actual: '실거래', unknown: '' };

const COMPARE_CSV_HEADER = [
  '날짜', '지역', '단지명', '동', '층', '공급면적', '매매가', '전세가',
  '평단가', '전세가율', '갭', '출처', '방향', '비고',
];

const COMPARE_SORT_KEYS = {
  recent:         { label: '최근 기록순',   value: (c) => c.timestamp,              direction: 'desc' },
  sale:           { label: '매매가 낮은순', value: (c) => c.summary.sale,           direction: 'asc' },
  pricePerPyeong: { label: '평단가 낮은순', value: (c) => c.summary.pricePerPyeong, direction: 'asc' },
  jeonseRatio:    { label: '전세가율 높은순', value: (c) => c.summary.jeonseRatio,  direction: 'desc' },
  gap:            { label: '갭 작은순',     value: (c) => c.summary.gap,            direction: 'asc' },
};

const Compare = {
  SORT_KEYS: COMPARE_SORT_KEYS,
  CSV_HEADER: COMPARE_CSV_HEADER,

  _dateString(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  /**
   * 매물 기록 목록을 비교표의 열로 바꾼다.
   * @param {Array<{marker: object, session: object}>} entries - 매물(apt) 마커와 그 마커가 속한 세션
   * @param {string} today - 규제 상태를 판단할 날짜 (YYYY-MM-DD)
   */
  buildColumns(entries, today) {
    const { PriceCalc: calc, Regulations: regs } = CompareDeps;
    return (entries || [])
      .filter((e) => e && e.marker && e.marker.type === 'apt')
      .map(({ marker, session }) => {
        const a = marker.aptData || {};
        const regionName = (session && (session.regionName || session.complexName)) || '';
        const reg = regs.forRegion(regionName, today);
        return {
          id: marker.id,
          sessionId: marker.sessionId,
          timestamp: marker.timestamp,
          date: this._dateString(marker.timestamp),
          regionName,
          regulation: reg,
          isToh: reg.active.some((r) => r.type === '토허'),
          complexName: a.complexName || '',
          dong: a.dong || '',
          floor: a.floor || '',
          direction: a.direction || '',
          notes: a.notes || '',
          sizeText: calc.formatSize(a),
          summary: calc.summarize(a),
        };
      });
  },

  /** 값이 없는 열은 항상 뒤로 보낸다 */
  sortColumns(columns, sortKey) {
    const cfg = COMPARE_SORT_KEYS[sortKey] || COMPARE_SORT_KEYS.recent;
    const sign = cfg.direction === 'asc' ? 1 : -1;
    return [...columns].sort((x, y) => {
      const a = cfg.value(x);
      const b = cfg.value(y);
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return (a - b) * sign;
    });
  },

  /** 행별 최적값을 가진 열 id 집합 */
  bestValues(columns) {
    const { PriceCalc: calc } = CompareDeps;
    const pick = (field, direction, excludeToh) => calc.findBest(
      columns.map((c) => ({ key: c.id, value: c.summary[field], excluded: excludeToh && c.isToh })),
      direction
    );
    return {
      pricePerPyeong: pick('pricePerPyeong', 'min', false),
      jeonseRatio: pick('jeonseRatio', 'max', false),
      gap: pick('gap', 'min', true),
    };
  },

  _csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  },

  /**
   * 엑셀에서 바로 열리는 CSV (UTF-8 BOM, 가격은 만원 단위 숫자).
   * 날짜 · 단지명 · 매매가 · 전세가 · 출처 · 비고 열은 apt_report 의 prices.csv 와 뜻이 같아서
   * 그쪽 시세 기록에 옮겨 붙일 수 있다 (단지ID 는 apt_report 에서 직접 붙인다).
   */
  toCsv(columns) {
    const lines = [COMPARE_CSV_HEADER.join(',')];
    columns.forEach((c) => {
      const s = c.summary;
      lines.push([
        c.date, c.regionName, c.complexName, c.dong, c.floor,
        s.supplyM2, s.sale, s.jeonse, s.pricePerPyeong, s.jeonseRatio, s.gap,
        COMPARE_CSV_SOURCE[s.source], c.direction, c.notes,
      ].map((v) => this._csvCell(v)).join(','));
    });
    return `﻿${lines.join('\r\n')}\r\n`;
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = Compare;
