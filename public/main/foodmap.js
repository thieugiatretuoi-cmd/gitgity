// ===== WasteLess - Ban do diem trao doi thuc pham =====

const TYPE_META = {
  tu_lanh_chia_se: { label: 'Tủ lạnh chia sẻ', emoji: '🧊' },
  phat_do_an: { label: 'Điểm phát thực phẩm', emoji: '🍱' },
  cho_gia_re: { label: 'Chợ giá rẻ', emoji: '🛒' },
  kho_thuc_pham: { label: 'Kho thực phẩm chia sẻ', emoji: '📦' },
};

const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DEFAULT_CENTER = [10.7769, 106.7009]; // TP.HCM

let map = null;
let markerLayer = null;
let youMarker = null;
let places = [];
let userPos = null;
let markersById = {};

// ---------- Tiện ích ----------

async function readJsonResponse(response) {
  const text = await response.text();
  if (!text) throw new Error('Máy chủ chưa trả dữ liệu.');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Máy chủ không trả dữ liệu hợp lệ.');
  }
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function distanceMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function distTo(place) {
  if (!userPos) return null;
  return distanceMeters(userPos, { lat: place.lat, lng: place.lng });
}

function fmtDistance(m) {
  if (m == null) return '';
  return m < 1000
    ? Math.round(m) + ' m'
    : (m / 1000).toFixed(1).replace('.', ',') + ' km';
}

// ---------- Giờ mở cửa ----------

function isOpenNow(place, now = new Date()) {
  if (!Array.isArray(place.hours) || !place.hours.length) return false;
  const day = now.getDay();
  const minutes = now.getHours() * 60 + now.getMinutes();
  return place.hours.some((h) => {
    if (!Array.isArray(h.days) || !h.days.includes(day)) return false;
    const [oh, om] = String(h.open).split(':').map(Number);
    const [ch, cm] = String(h.close).split(':').map(Number);
    const open = oh * 60 + om;
    const close = ch * 60 + cm;
    if (close >= open) return minutes >= open && minutes < close;
    // Khung giờ qua đêm, ví dụ 22:00 - 02:00
    return minutes >= open || minutes < close;
  });
}

function hoursText(place) {
  if (!Array.isArray(place.hours) || !place.hours.length) {
    return 'Giờ mở cửa: chưa cập nhật';
  }
  return place.hours
    .map((h) => {
      const days = [...h.days]
        .sort((a, b) => a - b)
        .map((d) => DAY_LABELS[d])
        .join(', ');
      return days + ': ' + h.open + '–' + h.close;
    })
    .join(' · ');
}

// ---------- Bản đồ ----------

function initMap() {
  const mapEl = document.querySelector('#map');
  if (!mapEl) return;

  if (typeof L === 'undefined') {
    mapEl.innerHTML =
      '<p class="empty-msg">Không tải được thư viện bản đồ. Danh sách điểm vẫn xem được bên dưới nhé!</p>';
    return;
  }

  map = L.map('map', { scrollWheelZoom: false }).setView(DEFAULT_CENTER, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  markerLayer = L.layerGroup().addTo(map);

  // Bấm lên bản đồ để điền toạ độ vào form thêm điểm
  map.on('click', (e) => {
    const latInput = document.querySelector('#placeLat');
    const lngInput = document.querySelector('#placeLng');
    if (latInput && lngInput) {
      latInput.value = e.latlng.lat.toFixed(6);
      lngInput.value = e.latlng.lng.toFixed(6);
    }
  });
}

function makeIcon(place) {
  const meta = TYPE_META[place.type] || { emoji: '📍' };
  return L.divIcon({
    className: 'place-marker',
    html: '<span class="place-pin">' + meta.emoji + '</span>',
    iconSize: [38, 38],
    iconAnchor: [19, 22],
    popupAnchor: [0, -22],
  });
}

function popupHtml(place) {
  const meta = TYPE_META[place.type] || { label: 'Điểm trao đổi' };
  const open = isOpenNow(place);
  const foods = (place.foods || [])
    .map((f) => '<span class="popup-food">' + escapeHtml(f) + '</span>')
    .join('');
  const dir = 'https://www.google.com/maps/dir/?api=1&destination=' + place.lat + ',' + place.lng;

  return '<div class="place-popup">'
    + '<strong>' + escapeHtml(place.name) + '</strong>'
    + '<p class="popup-type">' + meta.label + ' · ' + (open ? '🟢 Đang mở' : '⚪ Đang đóng') + '</p>'
    + '<p>📍 ' + escapeHtml(place.address) + '</p>'
    + '<p class="popup-hours">🕒 ' + escapeHtml(hoursText(place)) + '</p>'
    + (foods ? '<div class="popup-foods">' + foods + '</div>' : '')
    + '<a class="popup-link" target="_blank" rel="noopener" href="' + dir + '">Chỉ đường ↗</a>'
    + '</div>';
}

function focusPlace(place) {
  if (!map || !markersById[place._id]) return;
  map.setView([place.lat, place.lng], 16);
  markersById[place._id].openPopup();
  const mapEl = document.querySelector('#map');
  if (mapEl) mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------- Lọc + hiển thị ----------

function getFilteredPlaces() {
  const q = (document.querySelector('#placeSearch')?.value || '').trim().toLowerCase();
  const type = document.querySelector('#placeType')?.value || '';
  const openOnly = document.querySelector('#openNow')?.checked || false;

  return places
    .filter((p) => {
      if (type && p.type !== type) return false;
      if (openOnly && !isOpenNow(p)) return false;
      if (q) {
        const hay = [p.name, p.address, (p.foods || []).join(' ')].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (userPos) return distTo(a) - distTo(b);
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
}

function render() {
  const list = getFilteredPlaces();

  const countEl = document.querySelector('#resultCount');
  if (countEl) {
    countEl.textContent = list.length
      ? 'Tìm thấy ' + list.length + ' điểm' + (userPos ? ' — gần bạn nhất xếp trước' : '')
      : '';
  }

  if (map && markerLayer) {
    markerLayer.clearLayers();
    markersById = {};
    list.forEach((p) => {
      const marker = L.marker([p.lat, p.lng], { icon: makeIcon(p), title: p.name })
        .bindPopup(popupHtml(p))
        .addTo(markerLayer);
      markersById[p._id] = marker;
    });

    if (list.length && !userPos) {
      const bounds = L.latLngBounds(list.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }
  }

  const listEl = document.querySelector('#placeList');
  const emptyEl = document.querySelector('#placeEmpty');
  if (!listEl) return;

  listEl.innerHTML = '';
  if (emptyEl) emptyEl.style.display = list.length ? 'none' : 'block';
  list.forEach((p) => listEl.appendChild(renderPlaceCard(p)));
}

function renderPlaceCard(place) {
  const meta = TYPE_META[place.type] || { label: 'Điểm trao đổi', emoji: '📍' };
  const open = isOpenNow(place);

  const card = document.createElement('article');
  card.className = 'item-card place-card';
  card.id = 'place-' + place._id;

  const top = document.createElement('div');
  top.className = 'item-top';
  const title = document.createElement('h3');
  title.className = 'item-title';
  title.textContent = place.name;
  const emoji = document.createElement('span');
  emoji.className = 'item-emoji';
  emoji.textContent = meta.emoji;
  top.appendChild(title);
  top.appendChild(emoji);
  card.appendChild(top);

  const typeTag = document.createElement('span');
  typeTag.className = 'tag place-type';
  typeTag.textContent = meta.label;
  card.appendChild(typeTag);

  const addr = document.createElement('p');
  addr.className = 'item-desc';
  addr.textContent = '📍 ' + place.address;
  card.appendChild(addr);

  const hours = document.createElement('p');
  hours.className = 'place-hours';
  hours.textContent = (open ? '🟢 Đang mở' : '⚪ Đang đóng') + ' · 🕒 ' + hoursText(place);
  card.appendChild(hours);

  if (place.foods && place.foods.length) {
    const foods = document.createElement('div');
    foods.className = 'item-meta';
    place.foods.forEach((f) => {
      const tag = document.createElement('span');
      tag.className = 'tag food';
      tag.textContent = f;
      foods.appendChild(tag);
    });
    card.appendChild(foods);
  }

  if (place.note) {
    const note = document.createElement('p');
    note.className = 'item-desc';
    note.textContent = 'ℹ️ ' + place.note;
    card.appendChild(note);
  }

  const foot = document.createElement('div');
  foot.className = 'item-foot';

  const dist = document.createElement('span');
  dist.className = 'item-owner';
  dist.textContent = userPos ? 'Cách bạn ~' + fmtDistance(distTo(place)) : '';
  foot.appendChild(dist);

  const actions = document.createElement('div');
  actions.className = 'place-actions';

  const showBtn = document.createElement('button');
  showBtn.type = 'button';
  showBtn.className = 'take-btn';
  showBtn.textContent = 'XEM TRÊN BẢN ĐỒ';
  showBtn.addEventListener('click', () => focusPlace(place));
  actions.appendChild(showBtn);

  const dirLink = document.createElement('a');
  dirLink.className = 'take-btn dir-btn';
  dirLink.target = '_blank';
  dirLink.rel = 'noopener';
  dirLink.href = 'https://www.google.com/maps/dir/?api=1&destination=' + place.lat + ',' + place.lng;
  dirLink.textContent = 'CHỈ ĐƯỜNG';
  actions.appendChild(dirLink);

  foot.appendChild(actions);
  card.appendChild(foot);

  return card;
}

// ---------- Tải dữ liệu ----------

async function loadPlaces() {
  const listEl = document.querySelector('#placeList');
  if (listEl) listEl.innerHTML = '<p class="empty-msg">Đang tải các điểm trao đổi...</p>';

  try {
    const res = await fetch('/api/places');
    const data = await readJsonResponse(res);
    places = data.places || [];
    render();
  } catch (err) {
    if (listEl) listEl.innerHTML = '';
    const emptyEl = document.querySelector('#placeEmpty');
    if (emptyEl) {
      emptyEl.textContent = 'Không tải được danh sách: ' + err.message;
      emptyEl.style.display = 'block';
    }
  }
}

// ---------- Định vị "gần tôi" ----------

function locateMe() {
  const msg = document.querySelector('#mapMessage');
  if (!navigator.geolocation) {
    if (msg) msg.textContent = 'Trình duyệt không hỗ trợ định vị. Bạn tìm theo tên hoặc khu vực vẫn tốt mà!';
    return;
  }

  if (msg) msg.textContent = 'Đang tìm vị trí của bạn...';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (msg) msg.textContent = 'Đã định vị xong — các điểm gần bạn nhất được xếp lên đầu.';

      if (map) {
        map.setView([userPos.lat, userPos.lng], 14);
        if (youMarker) youMarker.remove();
        youMarker = L.circleMarker([userPos.lat, userPos.lng], {
          radius: 8,
          color: '#1b1b1b',
          weight: 3,
          fillColor: '#16d829',
          fillOpacity: 1,
        })
          .addTo(map)
          .bindPopup('Bạn đang ở đây');
      }

      render();
    },
    () => {
      if (msg) msg.textContent = 'Không lấy được vị trí (bạn chưa cho phép). Tìm theo tên hoặc địa chỉ vẫn dùng được bình thường.';
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
  );
}

// ---------- Thêm điểm mới ----------

async function submitPlace(event) {
  event.preventDefault();

  const message = document.querySelector('#placeMessage');
  const button = document.querySelector('#placeForm .submit-btn');

  const days = [...document.querySelectorAll('.day-check:checked')].map((c) => Number(c.value));
  const open = document.querySelector('#placeOpen')?.value || '08:00';
  const close = document.querySelector('#placeClose')?.value || '18:00';

  const payload = {
    name: document.querySelector('#placeName')?.value.trim() || '',
    type: document.querySelector('#placeTypeNew')?.value || '',
    address: document.querySelector('#placeAddress')?.value.trim() || '',
    lat: document.querySelector('#placeLat')?.value,
    lng: document.querySelector('#placeLng')?.value,
    hours: days.length ? [{ days, open, close }] : [],
    foods: document.querySelector('#placeFoods')?.value.trim() || '',
    phone: document.querySelector('#placePhone')?.value.trim() || '',
    note: document.querySelector('#placeNote')?.value.trim() || '',
  };

  message.textContent = 'Đang lưu điểm mới...';
  message.className = 'message';
  button.disabled = true;

  try {
    const res = await fetch('/api/places', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await readJsonResponse(res);
    if (!res.ok) throw new Error(data.message || 'Thêm điểm thất bại.');

    message.textContent = 'Đã thêm điểm trao đổi! Cảm ơn bạn thật nhiều. 💚';
    message.className = 'message success';
    document.querySelector('#placeForm').reset();
    places.unshift(data.place);
    render();
  } catch (err) {
    message.textContent = err.message;
    message.className = 'message error';
  } finally {
    button.disabled = false;
  }
}

// ---------- Khởi động ----------

document.addEventListener('DOMContentLoaded', () => {
  const hello = document.querySelector('#hello');
  const user = localStorage.getItem('wasteless_user') || '';
  if (hello && user) hello.textContent = 'Xin chào, ' + user + '!';

  initMap();
  loadPlaces();

  document.querySelector('#placeSearch')?.addEventListener('input', render);
  document.querySelector('#placeType')?.addEventListener('change', render);
  document.querySelector('#openNow')?.addEventListener('change', render);
  document.querySelector('#locateBtn')?.addEventListener('click', locateMe);
  document.querySelector('#refreshBtn')?.addEventListener('click', loadPlaces);
  document.querySelector('#placeForm')?.addEventListener('submit', submitPlace);
});
