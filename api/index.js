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

// ---------- Routes ----------
app.get('/api/users', (req, res) => {
  res.json({ message: 'API is working' });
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