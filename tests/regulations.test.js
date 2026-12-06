const test = require('node:test');
const assert = require('node:assert/strict');
const Regulations = require('../web/js/regulations.js');

test('데이터: 10·15 대책 37곳 × 3종 + 2026-07 추가 3곳', () => {
  const regions = new Set(Regulations.rows.map((r) => r.region));
  assert.equal(regions.size, 40);
  assert.equal(Regulations.rows.length, 37 * 3 + 3);
  // 만료일은 토허에만 있다
  Regulations.rows.forEach((r) => {
    assert.equal(r.expires != null, r.type === '토허', `${r.region} ${r.type}`);
  });
});

test('match: 자유 입력 지역명을 찾는다', () => {
  const cases = {
    '성동구': '서울시 성동구',
    '서울 강서구': '서울시 강서구',
    '강서구': '서울시 강서구',
    '성동구 행당동': '서울시 성동구',
    '분당': '성남시 분당구',
    '수지구': '용인시 수지구',
    '안양 동안구': '안양시 동안구',
    '의왕': '의왕시',
    '구리시': '구리시',
    '동탄': '화성시 동탄구',
    '중구': '서울시 중구',
  };
  Object.entries(cases).forEach(([input, expected]) => {
    assert.equal(Regulations.match(input), expected, input);
  });
});

test('match: 대상이 아니거나 이름만 같은 다른 지역은 null', () => {
  ['', null, '부산 강서구', '인천 중구', '일산동구', '세종시', '성남', '화성'].forEach((input) => {
    assert.equal(Regulations.match(input), null, String(input));
  });
  assert.equal(Regulations.match('중랑구'), '서울시 중랑구');
});

test('forRegion: 날짜에 따라 유효 · 만료 지남을 나눈다', () => {
  const before = Regulations.forRegion('성동구', '2025-10-17');
  assert.deepEqual(before.active.map((r) => r.type), ['조정', '투기']); // 토허는 10-20부터

  const now = Regulations.forRegion('성동구', '2026-12-06');
  assert.deepEqual(now.active.map((r) => r.type), ['토허', '조정', '투기']);
  assert.equal(now.lapsed.length, 0);

  const lastDay = Regulations.forRegion('성동구', '2026-12-31');
  assert.equal(lastDay.active.length, 3);

  const after = Regulations.forRegion('성동구', '2027-01-01');
  assert.deepEqual(after.active.map((r) => r.type), ['조정', '투기']);
  assert.deepEqual(after.lapsed.map((r) => r.type), ['토허']);

  assert.deepEqual(Regulations.forRegion('해운대구', '2026-12-06'), { region: null, active: [], lapsed: [] });
});

test('forRegion: YYYY-MM 지정일은 그 달 1일로 본다', () => {
  assert.equal(Regulations.isToh('구리시', '2026-06-30'), false);
  assert.equal(Regulations.isToh('구리시', '2026-07-01'), true);
  assert.equal(Regulations.isToh('구리시', '2027-12-31'), true);
});

test('expiringSoon: 30일 안에 끝나는 규제만, 지역 중복 없이', () => {
  const soon = Regulations.expiringSoon(['성동구', '서울 성동구', '구리시', '해운대구'], '2026-12-06');
  assert.equal(soon.length, 1);
  assert.equal(soon[0].region, '서울시 성동구');
  assert.equal(soon[0].type, '토허');
  assert.equal(soon[0].daysLeft, 25);

  assert.equal(Regulations.expiringSoon(['성동구'], '2026-11-01').length, 0);
  assert.equal(Regulations.expiringSoon(['성동구'], '2026-12-31')[0].daysLeft, 0);
  assert.equal(Regulations.expiringSoon(['성동구'], '2027-01-01').length, 0);
});

test('formatBadge · todayString', () => {
  assert.equal(Regulations.formatBadge({ type: '토허', expires: '2026-12-31' }), '토허 ~2026-12-31');
  assert.equal(Regulations.formatBadge({ type: '조정', expires: null }), '조정');
  assert.equal(Regulations.todayString(new Date(2026, 11, 6)), '2026-12-06');
});
