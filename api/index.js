const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;
const SALT_ROUNDS = 10;

if (!MONGODB_URI) {
  throw new Error('Thiếu biến môi trường MONGODB_URI trong file .env');
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---------- Database ----------
let dbConnection = null;

function connectDB() {
  if (!dbConnection) {
    dbConnection = mongoose.connect(MONGODB_URI)
      .then((m) => {
        console.log('Connected to MongoDB');
        return m;
      })
      .catch((err) => {
        dbConnection = null; // cho phép thử kết nối lại ở request sau
        throw err;
      });
  }
  return dbConnection;
}

// Đảm bảo DB sẵn sàng trước mọi request /api (cần thiết khi chạy serverless như Vercel)
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// ---------- Model ----------
// Vai trò người dùng trong hệ thống chia sẻ thực phẩm
const ROLES = ['nguoi_can_ho_tro', 'nha_tai_tro', 'tinh_nguyen_vien', 'quan_tri'];

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'nguoi_can_ho_tro' },
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

// Đồ vật / thực phẩm chia sẻ miễn phí
const CATEGORIES = ['Đồ ăn', 'Đồ dùng', 'Quần áo', 'Sách vở', 'Đồ điện tử', 'Khác'];

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    category: { type: String, required: true, enum: CATEGORIES },
    area: { type: String, required: true, trim: true, maxlength: 80 },
    owner: { type: String, required: true, trim: true },
    // Mở rộng cho thực phẩm chia sẻ
    quantity: { type: Number, min: 0, default: 1 },
    unit: { type: String, trim: true, maxlength: 20, default: 'phần' },
    expiresAt: { type: Date, default: null }, // hạn sử dụng
    taken: { type: Boolean, default: false }, // đã được nhận chưa
  },
  { timestamps: true }
);

const Item = mongoose.model('Item', itemSchema);

// Điểm trao đổi thực phẩm (bản đồ)
const PLACE_TYPES = ['tu_lanh_chia_se', 'phat_do_an', 'cho_gia_re', 'kho_thuc_pham'];

const placeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, required: true, enum: PLACE_TYPES },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    // Giờ mở cửa: days dùng quy ước của JS (0 = Chủ nhật ... 6 = Thứ bảy)
    hours: [
      {
        days: [{ type: Number, min: 0, max: 6 }],
        open: { type: String, default: '08:00' },
        close: { type: String, default: '18:00' },
      },
    ],
    foods: [{ type: String, trim: true, maxlength: 40 }],
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

const Place = mongoose.model('Place', placeSchema);

// ---------- Routes ----------
app.get('/api/users', (req, res) => {
  res.json({ message: 'API is working' });
});

// Danh sách đồ vật: ?category=&area=&q=&taken=false
app.get('/api/items', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.area) filter.area = new RegExp(String(req.query.area).trim(), 'i');
    if (req.query.q) filter.title = new RegExp(String(req.query.q).trim(), 'i');
    if (req.query.taken === 'false') filter.taken = false;

    const items = await Item.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
});

// Đăng đồ vật cho tặng
app.post('/api/items', async (req, res, next) => {
  try {
    const { title = '', description = '', category = '', area = '', owner = '', quantity = 1, unit = 'phần', expiresAt = null } = req.body || {};
    const clean = {
      title: String(title).trim(),
      description: String(description).trim(),
      category: String(category).trim(),
      area: String(area).trim(),
      owner: String(owner).trim(),
      quantity: Number(quantity) > 0 ? Number(quantity) : 1,
      unit: String(unit).trim().slice(0, 20) || 'phần',
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    };
    if (clean.expiresAt && isNaN(clean.expiresAt.getTime())) {
      return res.status(400).json({ success: false, message: 'Ngày hết hạn không hợp lệ!' });
    }

    if (!clean.title || !clean.category || !clean.area || !clean.owner) {
      return res.status(400).json({
        success: false,
        message: 'Điền đủ tên đồ, danh mục, khu vực và tên người đăng nha!',
      });
    }
    if (!CATEGORIES.includes(clean.category)) {
      return res.status(400).json({ success: false, message: 'Danh mục không hợp lệ!' });
    }

    const item = await Item.create(clean);
    res.status(201).json({ success: true, message: 'Đã đăng lên bản đồ!', item });
  } catch (err) {
    next(err);
  }
});

// Đánh dấu đồ vật đã được nhận / bỏ đánh dấu
app.patch('/api/items/:id/taken', async (req, res, next) => {
  try {
    const taken = Boolean(req.body && req.body.taken);
    const item = await Item.findByIdAndUpdate(
      req.params.id,
      { taken },
      { new: true }
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy món đồ này!' });
    }
    res.json({
      success: true,
      message: taken ? 'Đã đánh dấu món đồ được nhận!' : 'Đã mở lại món đồ!',
      item,
    });
  } catch (err) {
    next(err);
  }
});

// Danh mục có sẵn (cho frontend render select)
app.get('/api/categories', (req, res) => {
  res.json({ success: true, categories: CATEGORIES });
});

// ---------- Điểm trao đổi thực phẩm (bản đồ) ----------
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanHours(hours) {
  if (!Array.isArray(hours)) return [];
  const out = [];
  for (const h of hours) {
    if (!h || typeof h !== 'object') continue;
    const open = String(h.open || '').trim();
    const close = String(h.close || '').trim();
    if (!TIME_RE.test(open) || !TIME_RE.test(close)) continue;
    const days = Array.isArray(h.days)
      ? [...new Set(h.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
      : [];
    if (!days.length) continue;
    out.push({ days, open, close });
  }
  return out;
}

function cleanFoods(foods) {
  const arr = Array.isArray(foods) ? foods : String(foods || '').split(',');
  return arr.map((f) => String(f).trim()).filter(Boolean).slice(0, 20);
}

// Danh sách điểm: ?type=&q=
app.get('/api/places', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.type && PLACE_TYPES.includes(String(req.query.type))) {
      filter.type = String(req.query.type);
    }
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { address: rx }, { foods: rx }];
    }
    const places = await Place.find(filter).sort({ createdAt: -1 }).limit(300);
    res.json({ success: true, places, types: PLACE_TYPES });
  } catch (err) {
    next(err);
  }
});

// Thêm điểm trao đổi thực phẩm
app.post('/api/places', async (req, res, next) => {
  try {
    const { name = '', type = '', address = '', lat, lng, hours = [], foods = [], phone = '', note = '' } = req.body || {};
    const clean = {
      name: String(name).trim().slice(0, 120),
      type: String(type).trim(),
      address: String(address).trim().slice(0, 200),
      lat: Number(lat),
      lng: Number(lng),
      hours: cleanHours(hours),
      foods: cleanFoods(foods),
      phone: String(phone).trim().slice(0, 20),
      note: String(note).trim().slice(0, 300),
    };

    if (!clean.name || !clean.type || !clean.address || !Number.isFinite(clean.lat) || !Number.isFinite(clean.lng)) {
      return res.status(400).json({
        success: false,
        message: 'Điền đủ tên, loại điểm, địa chỉ và toạ độ (lat, lng)!',
      });
    }
    if (!PLACE_TYPES.includes(clean.type)) {
      return res.status(400).json({ success: false, message: 'Loại điểm không hợp lệ!' });
    }
    if (clean.lat < -90 || clean.lat > 90 || clean.lng < -180 || clean.lng > 180) {
      return res.status(400).json({ success: false, message: 'Toạ độ không hợp lệ!' });
    }

    const place = await Place.create(clean);
    res.status(201).json({ success: true, message: 'Đã thêm điểm trao đổi!', place });
  } catch (err) {
    next(err);
  }
});

app.post('/api/register', async (req, res, next) => {
  try {
    const { username = '', password = '', role = '' } = req.body || {};
    const cleanUsername = String(username).trim();
    const rawPassword = String(password);

    if (!cleanUsername || !rawPassword) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đủ tài khoản và mật khẩu!',
      });
    }

    const cleanRole = ROLES.includes(String(role)) ? String(role) : 'nguoi_can_ho_tro';

    const existingUser = await User.exists({ username: cleanUsername });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Tên tài khoản này đã có người dùng!',
      });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, SALT_ROUNDS);
    await User.create({ username: cleanUsername, password: hashedPassword, role: cleanRole });

    res.status(201).json({ success: true, message: 'User created successfully' });
  } catch (err) {
    // Lỗi trùng username do unique index (khi 2 request đăng ký cùng lúc)
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Tên tài khoản này đã có người dùng!',
      });
    }
    next(err);
  }
});

app.post('/api/login', async (req, res, next) => {
  try {
    const { username = '', password = '' } = req.body || {};
    const cleanUsername = String(username).trim();
    const rawPassword = String(password);

    if (!cleanUsername || !rawPassword) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đủ tài khoản và mật khẩu!',
      });
    }

    const user = await User.findOne({ username: cleanUsername });
    const isMatch = user && (await bcrypt.compare(rawPassword, user.password));

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tên tài khoản hoặc mật khẩu không đúng!',
      });
    }

    res.json({
      success: true,
      message: 'Đăng nhập thành công!',
      username: user.username,
      role: user.role,
    });
  } catch (err) {
    next(err);
  }
});

// 404 cho các API không tồn tại
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'Không tìm thấy API' });
});

// Error handler chung: log lỗi nội bộ, không trả chi tiết lỗi về client
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({
    success: false,
    message: 'Đã xảy ra lỗi, vui lòng thử lại sau!',
  });
});

// ---------- Start ----------
if (!process.env.VERCEL) {
  connectDB()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server is running at http://localhost:${PORT}/index.html`);
      });
    })
    .catch((err) => {
      console.error('Error connecting to MongoDB:', err);
      process.exit(1);
    });
}




module.exports = app;