/**
 * grades.js
 * 입지 등급(S · A · B · C) 항목과 판정 기준표.
 * 기준은 apt_report 저장소의 입지평가 기준(price/criteria.md, 수도권)을 옮긴 것이다.
 * ⭐ 평가 탭의 1~5점이 "체감 만족도"라면, 입지 등급은 근거 수치로 판정하는 등급이다.
 */
const LOCATION_GRADE_LEVELS = ['S', 'A', 'B', 'C'];

const LOCATION_GRADE_ITEMS = [
  {
    key: 'job', label: '직장',
    criteria: { S: '종사자수 30만명 이상', A: '종사자수 20만명 이상', B: '종사자수 10만명 이상', C: '그 외' },
  },
  {
    key: 'transit', label: '교통',
    criteria: { S: '강남 30분 이내', A: '강남 1시간 이내 · 부도심 30분 이내', B: '부도심 1시간 이내', C: '그 외' },
  },
  {
    key: 'school', label: '학군',
    criteria: { S: '학업성취도 95% 이상', A: '학업성취도 90% 이상', B: '학업성취도 85% 이상', C: '학업성취도 80% 이상' },
  },
  {
    key: 'env', label: '환경',
    criteria: { S: '1km 이내 백화점 2개 이상', A: '1km 이내 백화점 1개 이상', B: '1km 이내 대형마트 2개 이상', C: '그 외' },
  },
  {
    key: 'supply', label: '공급',
    criteria: { S: '3년간 공급 없음', A: '인구수×0.05% 이내', B: '인구수×0.05%의 2배 이내', C: '인구수×0.05%의 2배 이상' },
  },
];

/** 저장된 등급 묶음에서 유효한 값만 남긴다 */
function normalizeGrades(grades) {
  const out = {};
  LOCATION_GRADE_ITEMS.forEach((item) => {
    const v = grades && grades[item.key];
    if (LOCATION_GRADE_LEVELS.includes(v)) out[item.key] = v;
  });
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { LOCATION_GRADE_LEVELS, LOCATION_GRADE_ITEMS, normalizeGrades };
}
