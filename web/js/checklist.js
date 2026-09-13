/**
 * checklist.js
 * 아파트 단지(단지 전체) 임장 체크리스트 항목 정의.
 * 항목 구성은 실제 부동산 임장 체크리스트 자료(단지 기본정보 · 외관/관리 ·
 * 커뮤니티/부대시설 · 입지/주변환경 · 조망/일조/소음)를 참고해 정리했다.
 */
const APT_CHECKLIST_SCHEMA = [
  {
    key: 'basic',
    title: '🏢 단지 기본 정보',
    fields: [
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
      { key: 'wallCondition',  label: '외벽 균열 · 누수 · 도색 상태 양호' },
      { key: 'security',       label: '경비 · 보안 상태 양호 (CCTV, 출입통제)' },
      { key: 'landscape',      label: '조경 · 산책로 관리 양호' },
      { key: 'trashArea',      label: '분리수거장 정리 상태 양호' },
      { key: 'playgroundSafe', label: '놀이터 안전 · CCTV 설치' },
    ],
  },
  {
    key: 'community',
    title: '🏋️ 커뮤니티 · 부대시설',
    checks: [
      { key: 'elevatorEnough', label: '엘리베이터 대수 충분 (라인당 2대 이상)' },
      { key: 'communityCenter', label: '커뮤니티센터 (헬스장 · 독서실 · 골프연습장 등)' },
      { key: 'kidsFacility',   label: '키즈카페 · 어린이집 등 육아시설' },
      { key: 'playground',     label: '놀이터 · 휴게공간' },
    ],
  },
  {
    key: 'location',
    title: '🚉 입지 · 주변 환경',
    checks: [
      { key: 'subway10min',    label: '역세권 (도보 10분 이내)' },
      { key: 'elementary5min', label: '초등학교 도보 5분 이내 (초품아)' },
      { key: 'convenience',    label: '마트 · 편의점 · 병원 접근성 양호' },
      { key: 'noHazard',       label: '유해시설 없음 (변전소 · 고압선 · 소각장 · 유흥가 등)' },
    ],
  },
  {
    key: 'environment',
    title: '☀️ 조망 · 일조 · 소음',
    checks: [
      { key: 'southFacing', label: '남향 위주 동 배치' },
      { key: 'goodView',    label: '조망 양호 (강 · 공원 · 산 등)' },
      { key: 'noNoise',     label: '도로 · 철도 소음 없음' },
      { key: 'sunlightOk',  label: '인접 동 간격 충분 (일조 방해 없음)' },
    ],
  },
];
