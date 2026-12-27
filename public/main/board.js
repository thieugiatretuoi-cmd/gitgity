// ===== WasteLess - Bang do doi vat cho tang =====

// Tên các danh mục hiển thị kèm emoji
const CATEGORY_EMOJI = {
  'Đồ ăn': '🍱',
  'Đồ dùng': '🥢',
  'Quần áo': '👕',
  'Sách vở': '📚',
  'Đồ điện tử': '🔌',
  'Khác': '📦',
};

let allCategories = [];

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

function getLoggedInUser() {
  return localStorage.getItem('wasteless_user') || '';
}

// ---------- Tải danh mục ----------

async function loadCategories() {
  try {
    const res = await fetch('/api/categories');
    const data = await readJsonResponse(res);
    allCategories = data.categories || [];
  } catch {
    allCategories = ['Đồ ăn', 'Đồ dùng', 'Quần áo', 'Sách vở', 'Đồ điện tử', 'Khác'];
  }

  const filterSelect = document.querySelector('#filterCategory');
  const postSelect = document.querySelector('#itemCategory');
  if (filterSelect) {
    allCategories.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      filterSelect.appendChild(opt);
    });
  }
  if (postSelect) {
    allCategories.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      postSelect.appendChild(opt);
    });
  }
}

// ---------- Tải danh sách đồ ----------

async function loadItems() {
  const listEl = document.querySelector('#itemList');
  const emptyEl = document.querySelector('#emptyMsg');
  if (!listEl) return;

  const q = document.querySelector('#searchName')?.value.trim() || '';
  const area = document.querySelector('#searchArea')?.value.trim() || '';
  const category = document.querySelector('#filterCategory')?.value || '';
  const onlyAvailable = document.querySelector('#onlyAvailable')?.checked ?? false;

  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (area) params.set('area', area);
  if (category) params.set('category', category);
  if (onlyAvailable) params.set('taken', 'false');

  listEl.innerHTML = '<p class="empty-msg">Đang tải...</p>';

  try {
    const res = await fetch('/api/items?' + params.toString());
    const data = await readJsonResponse(res);
    const items = data.items || [];

    emptyEl.style.display = items.length ? 'none' : 'block';
    listEl.innerHTML = '';

    items.forEach((item) => listEl.appendChild(renderItemCard(item)));
  } catch (err) {
    listEl.innerHTML = '';
    emptyEl.textContent = 'Không tải được danh sách: ' + err.message;
    emptyEl.style.display = 'block';
  }
}

function renderItemCard(item) {
  const card = document.createElement('article');
  card.className = 'item-card' + (item.taken ? ' taken' : '');

  const emoji = CATEGORY_EMOJI[item.category] || '📦';

  const top = document.createElement('div');
  top.className = 'item-top';
  top.innerHTML =
    '<h3 class="item-title"></h3><span class="item-emoji"></span>';
  top.querySelector('.item-title').textContent = item.title;
  top.querySelector('.item-emoji').textContent = emoji;
  card.appendChild(top);

  if (item.description) {
    const desc = document.createElement('p');
    desc.className = 'item-desc';
    desc.textContent = item.description;
    card.appendChild(desc);
  }

  const meta = document.createElement('div');
  meta.className = 'item-meta';
  const catTag = document.createElement('span');
  catTag.className = 'tag cat';
  catTag.textContent = item.category;
  meta.appendChild(catTag);

  const areaTag = document.createElement('span');
  areaTag.className = 'tag';
  areaTag.textContent = '📍 ' + item.area;
  meta.appendChild(areaTag);

  if (item.taken) {
    const takenTag = document.createElement('span');
    takenTag.className = 'tag taken-tag';
    takenTag.textContent = 'Đã có người nhận';
    meta.appendChild(takenTag);
  }
  card.appendChild(meta);

  const foot = document.createElement('div');
  foot.className = 'item-foot';
  const owner = document.createElement('span');
  owner.className = 'item-owner';
  owner.textContent = 'Niềm vui từ: ' + item.owner;
  foot.appendChild(owner);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'take-btn';
  btn.textContent = item.taken ? 'MỞ LẠI' : 'TÔI NHẬN MÓN NÀY';
  btn.addEventListener('click', () => toggleTaken(item, btn));
  foot.appendChild(btn);
  card.appendChild(foot);

  return card;
}

async function toggleTaken(item, btn) {
  btn.disabled = true;
  try {
    const res = await fetch('/api/items/' + item._id + '/taken', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taken: !item.taken }),
    });
    const data = await readJsonResponse(res);
    if (!res.ok) throw new Error(data.message || 'Thao tác thất bại.');
    loadItems();
  } catch (err) {
    alert(err.message);
    btn.disabled = false;
  }
}

// ---------- Đăng đồ mới ----------

async function submitItem(event) {
  event.preventDefault();

  const message = document.querySelector('#itemMessage');
  const button = document.querySelector('#itemForm .submit-btn');
  const user = getLoggedInUser();

  const payload = {
    title: document.querySelector('#itemTitle')?.value.trim() || '',
    category: document.querySelector('#itemCategory')?.value || '',
    area: document.querySelector('#itemArea')?.value.trim() || '',
    owner: document.querySelector('#itemOwner')?.value.trim() || user,
    description: document.querySelector('#itemDesc')?.value.trim() || '',
  };

  message.textContent = 'Đang đăng lên bản đồ...';
  message.className = 'message';
  button.disabled = true;

  try {
    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await readJsonResponse(res);
    if (!res.ok) throw new Error(data.message || 'Đăng thất bại.');

    message.textContent = 'Đã đăng lên bản đồ! Cảm ơn bạn thật nhiều. 💚';
    message.className = 'message success';
    document.querySelector('#itemForm').reset();
    loadItems();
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
  const user = getLoggedInUser();
  if (hello && user) hello.textContent = 'Xin chào, ' + user + '!';

  loadCategories();
  loadItems();

  document.querySelector('#itemForm')?.addEventListener('submit', submitItem);
  document.querySelector('#refreshBtn')?.addEventListener('click', loadItems);
  ['searchName', 'searchArea', 'filterCategory', 'onlyAvailable'].forEach((id) => {
    const el = document.querySelector('#' + id);
    el?.addEventListener('input', loadItems);
    el?.addEventListener('change', loadItems);
  });
});
