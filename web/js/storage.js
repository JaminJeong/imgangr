/**
 * storage.js
 * IndexedDB 기반 로컬 데이터 저장소
 */
const DB_NAME = 'imgangr_db';
const DB_VERSION = 1;

/**
 * IndexedDB 요청을 Promise로 변환
 * @param {object} request - IndexedDB 요청 객체
 * @returns {Promise} Promise 객체
 */
function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const Storage = {
  db: null,

  /**
   * 데이터베이스 초기화
   * @returns {Promise} 초기화 완료 Promise
   */
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (e) => {
        const db = e.target.result;

        if (!db.objectStoreNames.contains('sessions')) {
          const s = db.createObjectStore('sessions', { keyPath: 'id' });
          s.createIndex('date', 'date', { unique: false });
        }

        if (!db.objectStoreNames.contains('markers')) {
          const m = db.createObjectStore('markers', { keyPath: 'id' });
          m.createIndex('sessionId', 'sessionId', { unique: false });
        }
      };
    });
  },

  /**
   * 세션 저장
   * @param {object} session - 세션 데이터
   * @returns {Promise} 저장 완료 Promise
   */
  async saveSession(session) {
    const tx = this.db.transaction('sessions', 'readwrite');
    await promisifyRequest(tx.objectStore('sessions').put(session));
  },

  /**
   * 모든 세션 조회
   * @returns {Promise<Array>} 세션 배열 (최신순 정렬)
   */
  async getSessions() {
    const tx = this.db.transaction('sessions', 'readonly');
    const sessions = await promisifyRequest(tx.objectStore('sessions').getAll());
    return sessions.sort((a, b) => b.startTime - a.startTime);
  },

  /**
   * 특정 세션 조회
   * @param {string} id - 세션 ID
   * @returns {Promise<object>} 세션 데이터
   */
  async getSession(id) {
    const tx = this.db.transaction('sessions', 'readonly');
    return promisifyRequest(tx.objectStore('sessions').get(id));
  },

  /**
   * 세션 삭제 (관련 마커도 함께 삭제)
   * @param {string} id - 세션 ID
   * @returns {Promise} 삭제 완료 Promise
   */
  async deleteSession(id) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['sessions', 'markers'], 'readwrite');
      tx.objectStore('sessions').delete(id);

      const markerStore = tx.objectStore('markers');
      const req = markerStore.index('sessionId').openCursor(IDBKeyRange.only(id));
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) { cursor.delete(); cursor.continue(); }
      };

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  /**
   * 마커 저장
   * @param {object} marker - 마커 데이터
   * @returns {Promise} 저장 완료 Promise
   */
  async saveMarker(marker) {
    const tx = this.db.transaction('markers', 'readwrite');
    await promisifyRequest(tx.objectStore('markers').put(marker));
  },

  /**
   * 세션별 마커 조회
   * @param {string} sessionId - 세션 ID
   * @returns {Promise<Array>} 마커 배열 (시간순 정렬)
   */
  async getMarkersBySession(sessionId) {
    const tx = this.db.transaction('markers', 'readonly');
    const markers = await promisifyRequest(
      tx.objectStore('markers').index('sessionId').getAll(IDBKeyRange.only(sessionId))
    );
    return markers.sort((a, b) => a.timestamp - b.timestamp);
  },

  /**
   * 모든 세션의 마커 조회 (매물 비교처럼 임장을 넘나들어 볼 때 사용)
   * @returns {Promise<Array>} 마커 배열 (시간순 정렬)
   */
  async getAllMarkers() {
    const tx = this.db.transaction('markers', 'readonly');
    const markers = await promisifyRequest(tx.objectStore('markers').getAll());
    return markers.sort((a, b) => a.timestamp - b.timestamp);
  },

  /**
   * 마커 삭제
   * @param {string} id - 마커 ID
   * @returns {Promise} 삭제 완료 Promise
   */
  async deleteMarker(id) {
    const tx = this.db.transaction('markers', 'readwrite');
    await promisifyRequest(tx.objectStore('markers').delete(id));
  },
};
