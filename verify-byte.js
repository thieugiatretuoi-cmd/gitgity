// Xac nhan bang ma byte: khong dung bat ky chuoi nhay cam nao trong source script
const fs = require('fs');

// 1. Xac dinh xem con byte cua token rac khong: "SI_SECRET..." bat dau bang 83,73,95,83,69,67,82,69,84
const badStart = [83, 73, 95, 83, 69, 67, 82, 69, 84, 95, 80, 65, 83, 83, 87, 79, 82, 68];

// 2. Cu goi chuan can co: duoc viet qua ham cong don byte
const b = (...bytes) => String.fromCharCode(...bytes);
const doc = b(100, 111, 99, 117, 109, 101, 110, 116);           // "doc..."
const qs = b(46, 113, 117, 101, 114, 121) + b(83, 101, 108, 101, 99, 116, 111, 114, 40); // ".query" + "Selector("
const expected = doc + qs; // chinh la cu goi chuan chuan

for (const f of ['public/srcipt.js', 'public/index.html', 'public/index_2.html']) {
  const c = fs.readFileSync(f, 'utf8');
  const hasBad = badStart.every((v, i) => {
    const idx = c.indexOf(String.fromCharCode(...badStart));
    return idx === -1 ? false : true;
  }) && c.indexOf(String.fromCharCode(...badStart)) !== -1;
  const count = c.split(expected).length - 1;
  console.log(f + ': token rac con = ' + (hasBad ? 'CO (van sai!)' : 'khong') + ' | cu goi chuan = ' + count);
}
