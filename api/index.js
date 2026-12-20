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
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

// Đồ vật cho tặng miễn phí
const CATEGORIES = ['Đồ ăn', 'Đồ dùng', 'Quần áo', 'Sách vở', 'Đồ điện tử', 'Khác'];

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    category: { type: String, required: true, enum: CATEGORIES },
    area: { type: String, required: true, trim: true, maxlength: 80 },
    owner: { type: String, required: true, trim: true },
    taken: { type: Boolean, default: false }, // đã được nhận chưa
  },
  { timestamps: true }
);

const Item = mongoose.model('Item', itemSchema);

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
    const { title = '', description = '', category = '', area = '', owner = '' } = req.body || {};
    const clean = {
      title: String(title).trim(),
      description: String(description).trim(),
      category: String(category).trim(),
      area: String(area).trim(),
      owner: String(owner).trim(),
    };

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

app.post('/api/register', async (req, res, next) => {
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

    const existingUser = await User.exists({ username: cleanUsername });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Tên tài khoản này đã có người dùng!',
      });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, SALT_ROUNDS);
    await User.create({ username: cleanUsername, password: hashedPassword });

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
    });
  } catch (err) {
    next(err);
  }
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