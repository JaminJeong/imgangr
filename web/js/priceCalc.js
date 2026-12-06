/**
 * priceCalc.js
 * 매물 시세 계산 · 표기 · 입력 검증 (순수 함수만 둔다).
 * 계산 규칙은 apt_report 저장소의 "구현 계약"(calc.ts · format.ts)과 같다.
 *   - 공급 평형 = 공급면적(㎡) ÷ 3.305785
 *   - 평단가   = 매매가 ÷ 공급 평형 (정수 반올림, 만원/평)
 *   - 전세가율 = 전세가 ÷ 매매가 (정수 % 반올림)
 *   - 갭       = 매매가 − 전세가
 * 모든 가격은 만원 단위 숫자로 다룬다. 상세 배경: docs/apt-report-review.md
 */
const PRICE_MISSING = '—';
const PRICE_NUMBER_FORMAT = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });

// 단위 없이 이 값보다 작은 숫자만 적으면 억 단위로 본다 (예: "15.5" → 15억 5,000).
// 아파트 매매 · 전세가가 1,000만원 미만일 일은 없기 때문이다.
const BARE_NUMBER_EOK_LIMIT = 1000;

// 전세가율이 이 값(%) 미만이거나 매매가가 범위를 벗어나면 0을 하나 더/덜 쓴 자릿수 오류로 의심한다.
const SUSPICIOUS_JEONSE_RATIO_MIN = 12.5; // apt_report validate_prices.py 의 8배 기준과 같다
const SALE_MIN_PLAUSIBLE = 3000;      // 3,000만원
const SALE_MAX_PLAUSIBLE = 3000000;   // 300억

const PriceCalc = {
  M2_PER_PYEONG: 3.305785,
  MISSING: PRICE_MISSING,

  /** 화면 아래 · 내보내기 파일에 넣는 고지 */
  DISCLAIMER: '사용자가 직접 입력 · 판정한 값이며 투자 권유가 아닙니다.',

  /** 가격 구분. 현장에서 중개사에게 들은 값은 호가, 실거래가 공개시스템에서 확인한 값은 실거래 */
  SOURCE_LABEL: { asking: '호가', actual: '실거래', unknown: '구분 없음' },

  // ── 입력 해석 ────────────────────────────────────────────────

  /**
   * 자유롭게 적은 가격을 만원 단위 숫자로 바꾼다. 해석하지 못하면 null.
   *   "15억 5,000" → 155000 / "15.5억" → 155000 / "8억5천" → 85000
   *   "155000" → 155000 / "5,500만" → 5500 / "15.5" → 155000 (단위 없는 작은 수는 억)
   */
  parsePrice(text) {
    if (text == null) return null;
    if (typeof text === 'number') return Number.isFinite(text) ? Math.round(text) : null;

    const s = String(text).replace(/[,\s]/g, '').replace(/원$/, '');
    if (!s) return null;

    const num = '(\\d+(?:\\.\\d+)?)';
    const m = s.match(new RegExp(`^(?:${num}억)?(?:${num}천)?${num}?(만)?$`));
    if (!m) return null;

    const [, eok, cheon, rest, man] = m;
    if (eok == null && cheon == null && rest == null) return null;

    const hasUnit = eok != null || cheon != null || man != null;
    if (!hasUnit) {
      const n = parseFloat(rest);
      return Math.round(n < BARE_NUMBER_EOK_LIMIT ? n * 10000 : n);
    }

    const total = (eok ? parseFloat(eok) * 10000 : 0)
      + (cheon ? parseFloat(cheon) * 1000 : 0)
      + (rest ? parseFloat(rest) : 0);
    return Math.round(total);
  },

  /** 면적 입력("84", "84㎡", "84.9")을 숫자로. 해석하지 못하면 null */
  parseArea(text) {
    if (text == null) return null;
    const m = String(text).replace(/[,\s]/g, '').match(/^(\d+(?:\.\d+)?)(?:㎡|m2|m²)?$/i);
    if (!m) return null;
    const n = parseFloat(m[1]);
    return n > 0 ? n : null;
  },

  // ── 계산 ─────────────────────────────────────────────────────

  supplyPyeong(supplyM2) {
    return supplyM2 / this.M2_PER_PYEONG;
  },

  pricePerPyeong(sale, supplyM2) {
    if (sale == null || !(supplyM2 > 0)) return null;
    return Math.round(sale / this.supplyPyeong(supplyM2));
  },

  jeonseRatio(sale, jeonse) {
    if (sale == null || jeonse == null || sale === 0) return null;
    return Math.round((jeonse / sale) * 100);
  },

  gap(sale, jeonse) {
    if (sale == null || jeonse == null) return null;
    return sale - jeonse;
  },

  /**
   * 매물 기록(aptData)에서 계산 가능한 지표를 한 번에 뽑는다.
   * 면적은 sizeUnit 이 'm2' 인 기록만 평단가 계산에 쓴다
   * (예전 기록은 ㎡인지 평인지 알 수 없어 계산하지 않는다).
   */
  summarize(aptData) {
    const a = aptData || {};
    const sale = this.parsePrice(a.price);
    const jeonse = this.parsePrice(a.jeonse);
    const supplyM2 = a.sizeUnit === 'm2' ? this.parseArea(a.size) : null;
    return {
      sale,
      jeonse,
      supplyM2,
      pricePerPyeong: this.pricePerPyeong(sale, supplyM2),
      jeonseRatio: this.jeonseRatio(sale, jeonse),
      gap: this.gap(sale, jeonse),
      source: this.SOURCE_LABEL[a.priceSource] ? a.priceSource : 'unknown',
    };
  },

  /**
   * 입력 실수로 보이는 값을 찾아 경고 문구 배열로 돌려준다 (저장을 막지는 않는다).
   * apt_report 의 validate_prices.py 와 같은 유형: 전세 ≥ 매매, 자릿수 오류.
   */
  validate(sale, jeonse) {
    const warnings = [];
    if (sale != null && (sale < SALE_MIN_PLAUSIBLE || sale > SALE_MAX_PLAUSIBLE)) {
      warnings.push(`매매가 ${this.formatEok(sale)} — 자릿수를 확인하세요.`);
    }
    if (sale != null && jeonse != null) {
      if (jeonse >= sale) {
        warnings.push('전세가가 매매가와 같거나 더 큽니다. 값을 확인하세요.');
      } else if ((jeonse / sale) * 100 < SUSPICIOUS_JEONSE_RATIO_MIN) {
        warnings.push('전세가율이 매우 낮습니다. 0을 빠뜨리거나 더 쓰지 않았는지 확인하세요.');
      }
    }
    return warnings;
  },

  /**
   * 값 목록에서 최적값(최소 또는 최대)을 가진 key 들. 동률이면 모두.
   * 값이 없거나 excluded 인 항목은 후보에서 빼고, 후보가 2개 미만이면 강조하지 않는다(빈 집합).
   */
  findBest(items, direction) {
    const cands = items.filter((i) => i.value != null && !i.excluded);
    if (cands.length < 2) return new Set();
    const values = cands.map((c) => c.value);
    const target = direction === 'min' ? Math.min(...values) : Math.max(...values);
    return new Set(cands.filter((c) => c.value === target).map((c) => c.key));
  },

  // ── 표기 ─────────────────────────────────────────────────────

  _isNum(n) {
    return n != null && Number.isFinite(n);
  },

  /** 표: 만원 + 쉼표. 205500 → "205,500" */
  formatManwon(n) {
    return this._isNum(n) ? PRICE_NUMBER_FORMAT.format(Math.round(n)) : PRICE_MISSING;
  },

  /** 카드 · 제목: 억 표기. 205500 → "20억 5,500", 200000 → "20억", 5500 → "5,500만" */
  formatEok(n) {
    if (!this._isNum(n)) return PRICE_MISSING;
    const sign = n < 0 ? '-' : '';
    const abs = Math.round(Math.abs(n));
    const eok = Math.floor(abs / 10000);
    const rest = abs % 10000;
    if (eok === 0) return `${sign}${PRICE_NUMBER_FORMAT.format(rest)}만`;
    return rest === 0 ? `${sign}${eok}억` : `${sign}${eok}억 ${PRICE_NUMBER_FORMAT.format(rest)}`;
  },

  /** 평단가: 8185 → "8,185만/평" */
  formatPerPyeong(n) {
    return this._isNum(n) ? `${this.formatManwon(n)}만/평` : PRICE_MISSING;
  },

  /** 정수 %: 39 → "39%" */
  formatPercent(n) {
    return this._isNum(n) ? `${Math.round(n)}%` : PRICE_MISSING;
  },

  /** ㎡ + 평 병기: 83 → "83㎡(25.1평)" */
  formatM2WithPyeong(m2) {
    if (!this._isNum(m2)) return PRICE_MISSING;
    const trimmed = Number.isInteger(m2) ? String(m2) : String(Math.round(m2 * 10) / 10);
    return `${trimmed}㎡(${this.supplyPyeong(m2).toFixed(1)}평)`;
  },

  /** 매물 기록의 면적 표기. 예전 기록(단위 모름)은 입력값을 그대로 보여준다. */
  formatSize(aptData) {
    const a = aptData || {};
    if (!a.size) return PRICE_MISSING;
    if (a.sizeUnit === 'm2') {
      const m2 = this.parseArea(a.size);
      if (m2 != null) return this.formatM2WithPyeong(m2);
    }
    return String(a.size);
  },
};

// Node(테스트)에서도 같은 파일을 불러 쓸 수 있게 한다. 브라우저에서는 전역 PriceCalc 를 쓴다.
if (typeof module !== 'undefined' && module.exports) module.exports = PriceCalc;
