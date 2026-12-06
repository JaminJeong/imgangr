/**
 * mapManager.js
 * Leaflet 지도 관리 (추적 지도 & 상세보기 지도)
 */
const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_TILE_MAX_ZOOM = 19;
const ROUTE_LINE_STYLE = { color: '#3B82F6', weight: 4, opacity: 0.85 };

// 지적편집도 (브이월드 WMS). 네이버/카카오 지도의 "지적편집도" 토글과 동일한 레이어.
// 사용하려면 브이월드에서 발급받은 API 키가 필요하다 (설정 모달에서 등록).
const VWORLD_WMS_URL = 'https://api.vworld.kr/req/wms';
const CADASTRAL_LAYERS = 'lp_pa_cbnd_bonbun,lp_pa_cbnd_bubun';
const CADASTRAL_STYLES = 'lp_pa_cbnd_bonbun,lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun_line,lp_pa_cbnd_bubun_line';

const MapManager = {
  trackMap: null,
  detailMap: null,
  trackPolyline: null,
  trackMarkers: [],
  userMarker: null,
  detailPolyline: null,
  detailMarkers: [],
  trackPendingMarker: null,
  detailPendingMarker: null,
  trackCadastralLayer: null,
  detailCadastralLayer: null,

  MARKER_ICONS: {
    note:      { emoji: '📝', color: '#F59E0B', label: '메모' },
    photo:     { emoji: '📸', color: '#3B82F6', label: '사진' },
    apt:       { emoji: '🏠', color: '#10B981', label: '매물' },
    checklist: { emoji: '🏢', color: '#0EA5E9', label: '단지체크' },
    rate:      { emoji: '⭐', color: '#8B5CF6', label: '평가' },
    voice:     { emoji: '🎙️', color: '#EF4444', label: '음성' },
  },

  // ── 추적 지도 ──────────────────────────────────────────────

  /**
   * 추적 지도 초기화
   * @param {string} containerId - 지도 컨테이너 ID
   * @param {object} center - 중심 좌표 {lat, lng}
   * @param {function} onMapClick - 지도 클릭 이벤트 핸들러
   */
  initTrackMap(containerId, center, onMapClick) {
    if (this.trackMap) {
      this.trackMap.remove();
      this.trackMap = null;
    }
    this.trackPolyline = null;
    this.trackMarkers = [];
    this.userMarker = null;
    this.trackPendingMarker = null;
    this.trackCadastralLayer = null;

    this.trackMap = this._createMap(containerId);

    if (center) {
      this.trackMap.setView([center.lat, center.lng], 17);
    }

    this.trackPolyline = L.polyline([], ROUTE_LINE_STYLE).addTo(this.trackMap);

    if (onMapClick) {
      this.trackMap.on('click', (e) => onMapClick(e.latlng));
    }

    return this.trackMap;
  },

  /**
   * 추적 지도의 사용자 위치 및 경로 업데이트
   * @param {object} point - 현재 위치 좌표 {lat, lng}
   * @param {array} route - 전체 경로 배열
   */
  updateTrackPosition(point, route) {
    if (!this.trackMap) return;

    // 경로 업데이트
    this.trackPolyline.addLatLng([point.lat, point.lng]);

    // 사용자 위치 마커
    if (!this.userMarker) {
      const icon = this._createDivIcon('<div class="user-dot"></div>', 24);
      this.userMarker = L.marker([point.lat, point.lng], { icon }).addTo(this.trackMap);
    } else {
      this.userMarker.setLatLng([point.lat, point.lng]);
    }

    this.trackMap.panTo([point.lat, point.lng]);
  },

  /**
   * 추적 지도에 마커 추가
   * @param {object} marker - 마커 데이터
   * @param {function} onClick - 마커 클릭 이벤트 핸들러
   */
  addTrackMarker(marker, onClick) {
    if (!this.trackMap) return;
    const icon = this._makeMarkerIcon(marker);
    const m = L.marker([marker.lat, marker.lng], { icon, bubblingMouseEvents: false })
      .addTo(this.trackMap)
      .on('click', () => onClick(marker));
    this.trackMarkers.push({ id: marker.id, leafletMarker: m });
  },

  /**
   * 추적 지도에서 마커 제거
   * @param {string} markerId - 마커 ID
   */
  removeTrackMarker(markerId) {
    const idx = this.trackMarkers.findIndex((m) => m.id === markerId);
    if (idx !== -1) {
      this.trackMap.removeLayer(this.trackMarkers[idx].leafletMarker);
      this.trackMarkers.splice(idx, 1);
    }
  },

  /**
   * 추적 지도 크기 재조정
   */
  invalidateTrackMap() {
    if (this.trackMap) setTimeout(() => this.trackMap.invalidateSize(), 100);
  },

  // ── 지도 탭 시 임시 핀 표시 (기록 저장 전 위치 확인용) ────────

  /**
   * 임시 핀 표시
   * @param {string} mapKind - 지도 종류 ('track' 또는 'detail')
   * @param {number} lat - 위도
   * @param {number} lng - 경도
   */
  showPendingPin(mapKind, lat, lng) {
    const map = mapKind === 'detail' ? this.detailMap : this.trackMap;
    if (!map) return;
    this.clearPendingPin(mapKind);
    const icon = this._createDivIcon('<div class="map-pending-pin"></div>', 22);
    const marker = L.marker([lat, lng], { icon, interactive: false }).addTo(map);
    if (mapKind === 'detail') this.detailPendingMarker = marker;
    else this.trackPendingMarker = marker;
  },

  /**
   * 임시 핀 제거
   * @param {string} mapKind - 지도 종류 ('track' 또는 'detail')
   */
  clearPendingPin(mapKind) {
    if (mapKind === 'detail') {
      if (this.detailPendingMarker) {
        this.detailMap.removeLayer(this.detailPendingMarker);
        this.detailPendingMarker = null;
      }
    } else {
      if (this.trackPendingMarker) {
        this.trackMap.removeLayer(this.trackPendingMarker);
        this.trackPendingMarker = null;
      }
    }
  },

  // ── 지적편집도 토글 (브이월드 WMS) ─────────────────────────

  /**
   * 지적편집도 레이어 표시/숨김
   * @param {string} mapKind - 지도 종류 ('track' 또는 'detail')
   * @param {boolean} visible - 표시 여부
   * @param {string} apiKey - 브이월드 API 키
   */
  setCadastralVisible(mapKind, visible, apiKey) {
    const map = mapKind === 'detail' ? this.detailMap : this.trackMap;
    const layerProp = mapKind === 'detail' ? 'detailCadastralLayer' : 'trackCadastralLayer';
    if (!map) return;

    if (!visible) {
      if (this[layerProp]) {
        map.removeLayer(this[layerProp]);
        this[layerProp] = null;
      }
      return;
    }

    if (this[layerProp]) return; // 이미 표시 중

    this[layerProp] = L.tileLayer.wms(VWORLD_WMS_URL, {
      version: '1.3.0',
      layers: CADASTRAL_LAYERS,
      styles: CADASTRAL_STYLES,
      format: 'image/png',
      transparent: true,
      opacity: 0.75,
      maxZoom: 22,
      maxNativeZoom: 19,
      key: apiKey,
    }).addTo(map);
  },

  // ── 상세보기 지도 ──────────────────────────────────────────

  /**
   * 상세보기 지도 초기화
   * @param {string} containerId - 지도 컨테이너 ID
   * @param {object} session - 세션 데이터
   * @param {array} markers - 마커 배열
   * @param {function} onMarkerClick - 마커 클릭 이벤트 핸들러
   * @param {function} onMapClick - 지도 클릭 이벤트 핸들러
   */
  initDetailMap(containerId, session, markers, onMarkerClick, onMapClick) {
    if (this.detailMap) {
      this.detailMap.remove();
      this.detailMap = null;
    }
    this.detailMarkers = [];
    this.detailPendingMarker = null;
    this.detailCadastralLayer = null;

    this.detailMap = this._createMap(containerId);

    if (onMapClick) {
      this.detailMap.on('click', (e) => onMapClick(e.latlng));
    }

    // 경로 그리기
    if (session.route && session.route.length > 0) {
      const latlngs = session.route.map((p) => [p.lat, p.lng]);
      this.detailPolyline = L.polyline(latlngs, { ...ROUTE_LINE_STYLE, opacity: 0.8 }).addTo(this.detailMap);

      L.marker(latlngs[0], { icon: this._createDivIcon('<div class="start-dot">S</div>', 28) })
        .addTo(this.detailMap);

      if (latlngs.length > 1) {
        L.marker(latlngs[latlngs.length - 1], { icon: this._createDivIcon('<div class="end-dot">E</div>', 28) })
          .addTo(this.detailMap);
      }

      this.detailMap.fitBounds(this.detailPolyline.getBounds(), { padding: [40, 40] });
    } else if (markers.length > 0) {
      this.detailMap.setView([markers[0].lat, markers[0].lng], 16);
    }

    // 마커 그리기
    markers.forEach((marker) => this.addDetailMarker(marker, onMarkerClick));

    setTimeout(() => this.detailMap.invalidateSize(), 200);
  },

  /**
   * 상세보기 지도에 마커 추가
   * @param {object} marker - 마커 데이터
   * @param {function} onClick - 마커 클릭 이벤트 핸들러
   */
  addDetailMarker(marker, onClick) {
    if (!this.detailMap) return;
    const icon = this._makeMarkerIcon(marker);
    const m = L.marker([marker.lat, marker.lng], { icon, bubblingMouseEvents: false })
      .addTo(this.detailMap)
      .on('click', () => onClick(marker));
    this.detailMarkers.push({ id: marker.id, leafletMarker: m });
  },

  /**
   * 상세보기 지도에서 마커 제거
   * @param {string} markerId - 마커 ID
   */
  removeDetailMarker(markerId) {
    const idx = this.detailMarkers.findIndex((m) => m.id === markerId);
    if (idx !== -1) {
      this.detailMap.removeLayer(this.detailMarkers[idx].leafletMarker);
      this.detailMarkers.splice(idx, 1);
    }
  },

  /**
   * 상세보기 지도에서 특정 위치로 이동
   * @param {number} lat - 위도
   * @param {number} lng - 경도
   */
  panDetailTo(lat, lng) {
    if (this.detailMap) this.detailMap.panTo([lat, lng]);
  },

  // ── 공통 유틸 ──────────────────────────────────────────────

  /**
   * 지도 생성
   * @param {string} containerId - 지도 컨테이너 ID
   * @returns {object} Leaflet 지도 객체
   */
  _createMap(containerId) {
    const map = L.map(containerId, { zoomControl: true, attributionControl: false });
    L.tileLayer(OSM_TILE_URL, { maxZoom: OSM_TILE_MAX_ZOOM }).addTo(map);
    return map;
  },

  /**
   * Div 아이콘 생성
   * @param {string} html - 아이콘 HTML
   * @param {number} size - 아이콘 크기
   * @returns {object} Leaflet DivIcon 객체
   */
  _createDivIcon(html, size) {
    return L.divIcon({
      html,
      className: '',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  },

  /**
   * 마커 아이콘 생성
   * @param {object} marker - 마커 데이터
   * @returns {object} Leaflet DivIcon 객체
   */
  _makeMarkerIcon(marker) {
    const cfg = this.MARKER_ICONS[marker.type] || this.MARKER_ICONS.note;

    // 사진 기록은 실제 사진을 지도 핀으로 보여줘서 위치와 사진을 바로 연결한다.
    if (marker.type === 'photo' && marker.photos && marker.photos[0]) {
      return L.divIcon({
        html: `<div class="map-marker-pin map-marker-photo" style="background-image:url('${marker.photos[0]}')"></div>`,
        className: '',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -20],
      });
    }

    return L.divIcon({
      html: `<div class="map-marker-pin" style="background:${cfg.color}">${cfg.emoji}</div>`,
      className: '',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
       popupAnchor: [0, -20],
    });
  },
};
