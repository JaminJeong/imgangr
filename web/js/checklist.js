/**
 * checklist.js
 * 아파트 단지(단지 전체) 임장 체크리스트 항목 정의.
 * 항목 구성은 실제 부동산 임장 체크리스트 자료(단지 기본정보 · 외관/관리 ·
 * 커뮤니티/부대시설 · 입지/주변환경 · 조망/일조/소음)를 참고해 정리했다.
 *
 * 각 체크 항목은 좋음 · 보통 · 나쁨 3단으로 평가한다 (apt_report 디자인 계획서의 "현장 모드").
 * 체크박스(예/아니오)로는 "나쁨"과 "아직 안 봄"을 구분할 수 없어서 3단으로 바꿨다.
 */

// 3단 평가 값. 저장 값은 key 이고, 고르지 않은 항목은 저장하지 않는다(미평가).
const CHECK_LEVELS = [
  { key: 'good', label: '좋음', icon: '✅' },
  { key: 'mid',  label: '보통', icon: '➖' },
  { key: 'bad',  label: '나쁨', icon: '❌' },
];
const CHECK_UNRATED_ICON = '⬜';

/**
 * 저장된 체크 값을 3단 값으로 맞춘다.
 * 예전 기록은 true/false 로 저장돼 있다: true → 좋음, false → 미평가(나쁨인지 안 본 것인지 알 수 없음).
 */
function normalizeCheckValue(v) {
  if (v === true) return 'good';
  return CHECK_LEVELS.some((l) => l.key === v) ? v : null;
}

/** 체크 값 묶음을 { good, mid, bad, total(평가한 항목 수) } 로 센다 */
function countCheckLevels(checks) {
  const counts = { good: 0, mid: 0, bad: 0, total: 0 };
  Object.values(checks || {}).forEach((v) => {
    const level = normalizeCheckValue(v);
    if (!level) return;
    counts[level] += 1;
    counts.total += 1;
  });
  return counts;
}

const APT_CHECKLIST_SCHEMA = [
  {
    key: 'basic',
    title: '🏢 단지 기본 정보',
    fields: [
      { key: 'complexName', label: '단지명', placeholder: '예) 래미안원베일리' },
      { key: 'households', label: '총 세대수', placeholder: '예) 1,200세대' },
      { key: 'builtYear',  label: '준공연도',  placeholder: '예) 2015년' },
      { key: 'far',        label: '용적률 / 건폐율', placeholder: '예) 250% / 20%' },
      { key: 'heating',    label: '난방 방식', type: 'select', options: ['개별난방', '지역난방', '중앙난방'] },
      { key: 'parking',    label: '세대당 주차대수', placeholder: '예) 1.2대' },
    ],
  },
  {
    key: 'exterior',
    title: '🧱 외관 · 관리 상태',
    checks: [
      { key: 'wallCondition',  label: '외벽 균열 · 누수 · 도색 상태' },
      { key: 'security',       label: '경비 · 보안 (CCTV, 출입통제)' },
      { key: 'landscape',      label: '조경 · 산책로 관리' },
      { key: 'trashArea',      label: '분리수거장 정리 상태' },
      { key: 'playgroundSafe', label: '놀이터 안전 · CCTV' },
    ],
  },
  {
    key: 'community',
    title: '🏋️ 커뮤니티 · 부대시설',
    checks: [
      { key: 'elevatorEnough', label: '엘리베이터 대수 (라인당 2대 이상이면 좋음)' },
      { key: 'communityCenter', label: '커뮤니티센터 (헬스장 · 독서실 · 골프연습장 등)' },
      { key: 'kidsFacility',   label: '키즈카페 · 어린이집 등 육아시설' },
      { key: 'playground',     label: '놀이터 · 휴게공간' },
      { key: 'shops',          label: '단지 내 · 인근 상가' },
    ],
  },
  {
    key: 'location',
    title: '🚉 입지 · 주변 환경',
    checks: [
      { key: 'subway10min',    label: '역 접근성 (도보 10분 이내면 좋음)' },
      { key: 'elementary5min', label: '초등학교 접근성 (도보 5분 이내면 좋음)' },
      { key: 'convenience',    label: '마트 · 편의점 · 병원 접근성' },
      { key: 'noHazard',       label: '유해시설 (변전소 · 고압선 · 소각장 · 유흥가가 없으면 좋음)' },
      { key: 'slope',          label: '언덕 · 경사 (완만하면 좋음)' },
    ],
  },
  {
    key: 'environment',
    title: '☀️ 조망 · 일조 · 소음',
    checks: [
      { key: 'southFacing', label: '동 배치 (남향 위주면 좋음)' },
      { key: 'goodView',    label: '조망 (강 · 공원 · 산 등)' },
      { key: 'noNoise',     label: '도로 · 철도 소음 (조용하면 좋음)' },
      { key: 'sunlightOk',  label: '동 간격 · 일조' },
    ],
  },
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { APT_CHECKLIST_SCHEMA, CHECK_LEVELS, normalizeCheckValue, countCheckLevels };
}
