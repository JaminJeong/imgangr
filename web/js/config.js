/**
 * config.js
 * 사용자별 로컬 설정값(브이월드 API 키 등) 저장.
 * 임장 데이터(IndexedDB)와 달리 계정 개념이 없는 단순 문자열 설정이라 localStorage를 사용한다.
 */
const CONFIG_KEYS = {
  VWORLD_API_KEY: 'imgangr_vworld_api_key',
};

const Config = {
  getVworldApiKey() {
    try {
      return localStorage.getItem(CONFIG_KEYS.VWORLD_API_KEY) || '';
    } catch (_) {
      return '';
    }
  },

  setVworldApiKey(key) {
    try {
      if (key) localStorage.setItem(CONFIG_KEYS.VWORLD_API_KEY, key);
      else localStorage.removeItem(CONFIG_KEYS.VWORLD_API_KEY);
    } catch (_) { /* 시크릿 모드 등에서 localStorage 접근 불가 시 조용히 무시 */ }
  },
};
