const test = require('node:test');
const assert = require('node:assert/strict');
const Compare = require('../web/js/compare.js');
const { normalizeCheckValue, countCheckLevels, APT_CHECKLIST_SCHEMA } = require('../web/js/checklist.js');
const { normalizeGrades } = require('../web/js/grades.js');

const TODAY = '2026-12-06';
const ts = (y, m, d) => new Date(y, m - 1, d, 10, 0).getTime();

const seongdong = { id: 's1', regionName: '성동구' };
const gunpo = { id: 's2', regionName: '군포시' };

function apt(id, session, timestamp, aptData) {
  return { marker: { id, sessionId: session.id, type: 'apt', timestamp, aptData }, session };
}

const entries = [
  apt('m1', seongdong, ts(2026, 11, 28), { complexName: '텐즈힐', dong: '101', floor: '10', size: '83', sizeUnit: 'm2', price: '20억 5,500', jeonse: '8억 250', priceSource: 'actual', direction: '남향', notes: '로열층, 수리됨' }),
  apt('m2', gunpo, ts(2026, 12, 1), { complexName: '가나아파트', size: '80', sizeUnit: 'm2', price: '6억', jeonse: '4억', priceSource: 'asking' }),
  apt('m3', gunpo, ts(2026, 12, 2), { complexName: '다라아파트', size: '82', sizeUnit: 'm2', price: '7억', jeonse: '4억 5,000', priceSource: 'asking' }),
  apt('m4', gunpo, ts(2026, 12, 3), { complexName: '가격 미입력' }),
  { marker: { id: 'n1', sessionId: 's2', type: 'note', timestamp: ts(2026, 12, 3), text: '메모' }, session: gunpo },
];

test('buildColumns: 매물 기록만 열로 만들고 지표 · 규제를 붙인다', () => {
  const cols = Compare.buildColumns(entries, TODAY);
  assert.deepEqual(cols.map((c) => c.id), ['m1', 'm2', 'm3', 'm4']);

  const [tenz, gana] = cols;
  assert.equal(tenz.date, '2026-11-28');
  assert.equal(tenz.sizeText, '83㎡(25.1평)');
  assert.equal(tenz.summary.pricePerPyeong, 8185);
  assert.equal(tenz.regulation.region, '서울시 성동구');
  assert.equal(tenz.isToh, true);
  assert.equal(gana.isToh, false);
  assert.equal(gana.regulation.region, null);
});

test('bestValues: 토허 지역 매물은 갭 최소 강조에서 뺀다', () => {
  const tohCheap = apt('m9', seongdong, ts(2026, 12, 4), { complexName: '갭 작은 토허 매물', size: '60', sizeUnit: 'm2', price: '5억', jeonse: '4억 9,000' });
  const cols = Compare.buildColumns([...entries, tohCheap], TODAY);
  const best = Compare.bestValues(cols);

  assert.deepEqual([...best.gap], ['m2']);            // 갭 2억. m9(갭 1,000)는 토허라 제외
  assert.deepEqual([...best.jeonseRatio], ['m9']);    // 전세가율은 규제와 무관하게 비교
  assert.deepEqual([...best.pricePerPyeong], ['m2']);
});

test('bestValues: 비교할 값이 2개 미만이면 강조하지 않는다', () => {
  const best = Compare.bestValues(Compare.buildColumns([entries[0], entries[3]], TODAY));
  assert.equal(best.pricePerPyeong.size + best.jeonseRatio.size + best.gap.size, 0);
});

test('sortColumns: 값이 없는 열은 뒤로', () => {
  const cols = Compare.buildColumns(entries, TODAY);
  assert.deepEqual(Compare.sortColumns(cols, 'recent').map((c) => c.id), ['m4', 'm3', 'm2', 'm1']);
  assert.deepEqual(Compare.sortColumns(cols, 'sale').map((c) => c.id), ['m2', 'm3', 'm1', 'm4']);
  assert.deepEqual(Compare.sortColumns(cols, 'jeonseRatio').map((c) => c.id), ['m2', 'm3', 'm1', 'm4']);
  assert.deepEqual(Compare.sortColumns(cols, 'nope').map((c) => c.id), ['m4', 'm3', 'm2', 'm1']);
});

test('toCsv: BOM + 머리행 + 만원 단위 숫자, 쉼표가 든 칸은 따옴표로 감싼다', () => {
  const csv = Compare.toCsv(Compare.buildColumns(entries.slice(0, 2), TODAY));
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  const lines = csv.slice(1).trimEnd().split('\r\n');
  assert.equal(lines[0], '날짜,지역,단지명,동,층,공급면적,매매가,전세가,평단가,전세가율,갭,출처,방향,비고');
  assert.equal(lines[1], '2026-11-28,성동구,텐즈힐,101,10,83,205500,80250,8185,39,125250,실거래,남향,"로열층, 수리됨"');
  assert.equal(lines[2], '2026-12-01,군포시,가나아파트,,,80,60000,40000,2479,67,20000,직접 조사,,');
});

test('체크리스트: 예전 true/false 기록을 3단 값으로 읽는다', () => {
  assert.equal(normalizeCheckValue(true), 'good');
  assert.equal(normalizeCheckValue(false), null);
  assert.equal(normalizeCheckValue('bad'), 'bad');
  assert.equal(normalizeCheckValue('weird'), null);
  assert.deepEqual(
    countCheckLevels({ a: true, b: false, c: 'mid', d: 'bad', e: 'good' }),
    { good: 2, mid: 1, bad: 1, total: 4 }
  );
  assert.deepEqual(countCheckLevels(undefined), { good: 0, mid: 0, bad: 0, total: 0 });
});

test('체크리스트: 항목 key 는 그룹 안에서 겹치지 않는다', () => {
  APT_CHECKLIST_SCHEMA.forEach((g) => {
    const keys = (g.fields || g.checks).map((i) => i.key);
    assert.equal(new Set(keys).size, keys.length, g.key);
  });
  const total = APT_CHECKLIST_SCHEMA.reduce((n, g) => n + (g.checks ? g.checks.length : 0), 0);
  assert.equal(total, 19);
});

test('입지 등급: 유효한 값만 남긴다', () => {
  assert.deepEqual(normalizeGrades({ job: 'A', transit: 'S', school: 'D', nope: 'A' }), { job: 'A', transit: 'S' });
  assert.deepEqual(normalizeGrades(undefined), {});
});
