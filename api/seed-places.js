// Tao san vai diem trao doi thuc pham mau (chi them khi collection con trong)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const placeSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const Place = mongoose.model('Place', placeSchema);

const samples = [
  {
    name: 'Tủ lạnh chia sẻ Cộng đồng Bến Nghé',
    type: 'tu_lanh_chia_se',
    address: '12 Nguyễn Thái Bình, Quận 1, TP.HCM',
    lat: 10.7731,
    lng: 106.7027,
    hours: [{ days: [1, 2, 3, 4, 5, 6], open: '08:00', close: '20:00' }],
    foods: ['Rau củ', 'Bánh mì', 'Sữa hộp'],
    phone: '0901 000 001',
    note: 'Mang túi riêng khi nhận nhé. Có thể bổ sung thực phẩm còn hạn.',
  },
  {
    name: 'Điểm phát cơm trưa Hòa Hưng',
    type: 'phat_do_an',
    address: '285 Cách Mạng Tháng Tám, Quận 10, TP.HCM',
    lat: 10.7732,
    lng: 106.662,
    hours: [{ days: [0, 1, 2, 3, 4, 5, 6], open: '11:00', close: '13:00' }],
    foods: ['Cơm hộp', 'Canh', 'Trái cây'],
    phone: '',
    note: 'Phát đến khi hết phần.',
  },
  {
    name: 'Chợ giá rẻ An Đông',
    type: 'cho_gia_re',
    address: 'Chợ An Đông, Quận 5, TP.HCM',
    lat: 10.756,
    lng: 106.669,
    hours: [{ days: [0, 1, 2, 3, 4, 5, 6], open: '06:00', close: '18:00' }],
    foods: ['Rau củ', 'Trứng', 'Gạo'],
    phone: '0901 000 003',
    note: 'Giá dành cho mọi người, không cần giấy tờ.',
  },
  {
    name: 'Kho thực phẩm chia sẻ Thủ Đức',
    type: 'kho_thuc_pham',
    address: '45 Võ Văn Ngân, TP Thủ Đức, TP.HCM',
    lat: 10.8498,
    lng: 106.7725,
    hours: [{ days: [1, 2, 3, 4, 5], open: '09:00', close: '17:00' }],
    foods: ['Mì gói', 'Gạo', 'Dầu ăn', 'Sữa bột'],
    phone: '',
    note: 'Nhận theo hộ gia đình, tối đa 2 lần/tuần.',
  },
];

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const count = await Place.countDocuments();
  if (count > 0) {
    console.log('Da co ' + count + ' dia diem, khong seed them.');
  } else {
    await Place.insertMany(samples);
    console.log('Da seed ' + samples.length + ' dia diem mau.');
  }
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
