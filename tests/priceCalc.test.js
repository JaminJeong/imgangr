// 실행: node --test (저장소 루트에서)
const test = require('node:test');
const assert = require('node:assert/strict');
const PriceCalc = require('../web/js/priceCalc.js');

test('parsePrice: 여러 표기를 만원 단위로 해석한다', () => {
  const cases = {
    '15억 5,000': 155000,
    '15억': 150000,
    '15.5억': 155000,
    '8억5천': 85000,
    '8억 5천만원': 85000,
    '155000': 155000,
    '155,000': 155000,
    '5,500만': 5500,
    '5500만원': 5500,
    '3천': 3000,
    '15.5': 155000, // 단위 없는 작은 수는 억
    '8': 80000,
  };
  Object.entries(cases).forEach(([input, expected]) => {
    assert.equal(PriceCalc.parsePrice(input), expected, input);
  });
});

test('parsePrice: 해석할 수 없으면 null', () => {
  ['', '   ', null, undefined, '협의', '15억쯤', '억'].forEach((input) => {
    assert.equal(PriceCalc.parsePrice(input), null, String(input));
  });
});

test('parseArea', () => {
  assert.equal(PriceCalc.parseArea('84'), 84);
  assert.equal(PriceCalc.parseArea('84.9㎡'), 84.9);
  assert.equal(PriceCalc.parseArea('34평'), null);
  assert.equal(PriceCalc.parseArea(''), null);
});

// apt_report "구현 계약"의 검증용 기대값 (기준일 2026-11-28, 20평대)
test('계산: apt_report 기대값과 일치한다', () => {
  // 텐즈힐: 매매 205,500 · 전세 80,250 · 공급 83㎡
  assert.equal(PriceCalc.pricePerPyeong(205500, 83), 8185);
  assert.equal(PriceCalc.jeonseRatio(205500, 80250), 39);
  assert.equal(PriceCalc.gap(205500, 80250), 125250);
  // 보원: 매매 88,650 · 전세 35,000 · 공급 79㎡
  assert.equal(PriceCalc.pricePerPyeong(88650, 79), 3710);
  assert.equal(PriceCalc.gap(88650, 35000), 53650);
});

test('계산: 입력이 없으면 null', () => {
  assert.equal(PriceCalc.pricePerPyeong(null, 83), null);
  assert.equal(PriceCalc.pricePerPyeong(100000, 0), null);
  assert.equal(PriceCalc.jeonseRatio(100000, null), null);
  assert.equal(PriceCalc.gap(null, 50000), null);
});

test('summarize: 면적 단위를 아는 기록만 평단가를 계산한다', () => {
  const now = PriceCalc.summarize({ price: '20억 5,500', jeonse: '8억 250', size: '83', sizeUnit: 'm2', priceSource: 'asking' });
  assert.deepEqual(now, {
    sale: 205500, jeonse: 80250, supplyM2: 83,
    pricePerPyeong: 8185, jeonseRatio: 39, gap: 125250, source: 'asking',
  });

  const legacy = PriceCalc.summarize({ price: '15억 5,000', jeonse: '8억', size: '84' });
  assert.equal(legacy.pricePerPyeong, null);
  assert.equal(legacy.gap, 75000);
  assert.equal(legacy.source, 'unknown');

  assert.equal(PriceCalc.summarize(undefined).sale, null);
});

test('validate: 전세 ≥ 매매, 자릿수 오류를 경고한다', () => {
  assert.equal(PriceCalc.validate(155000, 80000).length, 0);
  assert.equal(PriceCalc.validate(155000, null).length, 0);
  assert.match(PriceCalc.validate(80000, 80000)[0], /전세가가 매매가/);
  assert.match(PriceCalc.validate(155000, 8000)[0], /전세가율이 매우 낮/);
  assert.match(PriceCalc.validate(1550, null)[0], /자릿수/);
  assert.match(PriceCalc.validate(15500000, null)[0], /자릿수/);
});

test('findBest: 동률은 모두, 제외 · 결측은 빼고, 후보 2개 미만이면 강조하지 않는다', () => {
  const items = [
    { key: 'a', value: 10 }, { key: 'b', value: 5 }, { key: 'c', value: 5 },
    { key: 'd', value: null }, { key: 'e', value: 1, excluded: true },
  ];
  assert.deepEqual([...PriceCalc.findBest(items, 'min')].sort(), ['b', 'c']);
  assert.deepEqual([...PriceCalc.findBest(items, 'max')], ['a']);
  assert.equal(PriceCalc.findBest([{ key: 'a', value: 1 }], 'min').size, 0);
});

test('표기', () => {
  assert.equal(PriceCalc.formatEok(205500), '20억 5,500');
  assert.equal(PriceCalc.formatEok(200000), '20억');
  assert.equal(PriceCalc.formatEok(5500), '5,500만');
  assert.equal(PriceCalc.formatEok(null), '—');
  assert.equal(PriceCalc.formatManwon(205500), '205,500');
  assert.equal(PriceCalc.formatPerPyeong(8185), '8,185만/평');
  assert.equal(PriceCalc.formatPercent(39), '39%');
  assert.equal(PriceCalc.formatM2WithPyeong(83), '83㎡(25.1평)');
  assert.equal(PriceCalc.formatSize({ size: '83', sizeUnit: 'm2' }), '83㎡(25.1평)');
  assert.equal(PriceCalc.formatSize({ size: '34' }), '34');
  assert.equal(PriceCalc.formatSize({}), '—');
});
