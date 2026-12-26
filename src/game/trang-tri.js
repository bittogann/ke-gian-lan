/*
 * Đồ trang trí mua bằng xu, mua một lần dùng mãi. Giao diện và máy chủ dùng chung. Hình vẽ ở ../ui/trang-tri.jsx.
 * Thêm món mới: thêm vào DECOR, rồi vẽ hình cùng tên bên đó. Tên chỉ gồm chữ thường và gạch ngang; đã bán ra thì đừng đổi tên hay bỏ.
 */
const SLOTS = { mu: "Mũ", kinh: "Kính", khung: "Khung", vao: "Vào phòng" };
const DECOR = {
  "mu-sinh-nhat": { slot: "mu", name: "Mũ sinh nhật", price: 60 },
  "non-la": { slot: "mu", name: "Nón lá", price: 80 },
  "tai-meo": { slot: "mu", name: "Tai mèo", price: 100 },
  "mu-cao-boi": { slot: "mu", name: "Mũ cao bồi", price: 120 },
  "mu-phu-thuy": { slot: "mu", name: "Mũ phù thủy", price: 150 },
  "vuong-mien": { slot: "mu", name: "Vương miện", price: 250 },
  "kinh-ram": { slot: "kinh", name: "Kính râm", price: 60 },
  "kinh-3d": { slot: "kinh", name: "Kính 3D", price: 70 },
  "kinh-tim": { slot: "kinh", name: "Kính trái tim", price: 90 },
  "kinh-sao": { slot: "kinh", name: "Kính ngôi sao", price: 90 },
  "mat-na": { slot: "kinh", name: "Mặt nạ", price: 120 },
  "kinh-pixel": { slot: "kinh", name: "Kính cực ngầu", price: 150 },
  "khung-go": { slot: "khung", name: "Khung gỗ", price: 60 },
  "khung-hoa": { slot: "khung", name: "Khung hoa", price: 90 },
  "khung-sao": { slot: "khung", name: "Khung sao đêm", price: 120 },
  "khung-bang": { slot: "khung", name: "Khung băng", price: 150 },
  "khung-lua": { slot: "khung", name: "Khung lửa", price: 180 },
  "khung-vang": { slot: "khung", name: "Khung vàng", price: 250 },
  "vao-phao-giay": { slot: "vao", name: "Pháo giấy", price: 100 },
  "vao-khoi": { slot: "vao", name: "Khói ninja", price: 120 },
  "vao-set": { slot: "vao", name: "Sấm sét", price: 150 },
  "vao-tham-do": { slot: "vao", name: "Thảm đỏ", price: 200 },
};
const isDecor = (k) => typeof k === "string" && Object.hasOwn(DECOR, k);

/** Đồ đang đeo cất thành một dòng chữ "non-la.kinh-ram". Đọc ra dạng { mu: "non-la", kinh: "kinh-ram" }, bỏ món không còn tồn tại. */
const readWorn = (s) => Object.fromEntries(String(s || "").split(".").filter(isDecor).map((k) => [DECOR[k].slot, k]));
const wornText = (o) => Object.keys(SLOTS).map((slot) => o[slot]).filter(isDecor).join(".");
/** Đeo hoặc tháo một món. Mỗi chỗ chỉ đeo được một món. */
const wearText = (s, k, on) => { const o = readWorn(s); const { slot } = DECOR[k]; if (on) o[slot] = k; else if (o[slot] === k) delete o[slot]; return wornText(o); };

export { DECOR, SLOTS, isDecor, readWorn, wearText, wornText };
