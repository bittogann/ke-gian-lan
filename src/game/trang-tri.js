/*
 * Đồ trang trí mua bằng xu, mua một lần dùng mãi. Giao diện và máy chủ dùng chung. Hình vẽ ở ../ui/trang-tri.jsx, riêng đồ của Đặt Boom xem BOOM_SLOTS.
 * Thêm món mới: thêm vào DECOR, rồi vẽ hình cùng tên bên đó. Tên chỉ gồm chữ thường và gạch ngang; đã bán ra thì đừng đổi tên hay bỏ.
 */
const FACE_SLOTS = { mu: "Mũ", kinh: "Kính", khung: "Khung", vao: "Vào phòng" };
/** Đồ của Đặt Boom, chỉ khác vẻ ngoài chứ không mạnh hơn. Hình 3D ở ../ui/boom-nguoi.js và ../ui/boom-bom.js, cùng khóa. */
const BOOM_SLOTS = { nv: "Nhân vật", ao: "Áo", bom: "Bom" };
const SLOTS = { ...FACE_SLOTS, ...BOOM_SLOTS };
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
  "nv-meo": { slot: "nv", name: "Mèo Mướp", price: 150 },
  "nv-cun": { slot: "nv", name: "Cún Vện", price: 150 },
  "nv-tho": { slot: "nv", name: "Thỏ Ngọc", price: 150 },
  "nv-ech": { slot: "nv", name: "Ếch Cốm", price: 150 },
  "nv-ga": { slot: "nv", name: "Gà Trống", price: 180 },
  "nv-gau-truc": { slot: "nv", name: "Gấu Trúc", price: 180 },
  "nv-trau": { slot: "nv", name: "Trâu Tơ", price: 200 },
  "nv-cao": { slot: "nv", name: "Cáo Lửa", price: 200 },
  "nv-ho": { slot: "nv", name: "Hổ Con", price: 220 },
  "nv-ca-map": { slot: "nv", name: "Cá Mập Con", price: 250 },
  "nv-bi-ngo": { slot: "nv", name: "Bí Ngô", price: 250 },
  "nv-ninja": { slot: "nv", name: "Ninja Đêm", price: 280 },
  "nv-robot": { slot: "nv", name: "Rô Bốt Tôn", price: 300 },
  "nv-phi-hanh": { slot: "nv", name: "Phi Hành Gia", price: 300 },
  "nv-phu-thuy": { slot: "nv", name: "Phù Thủy Nhỏ", price: 320 },
  "nv-hai-tac": { slot: "nv", name: "Thuyền Trưởng", price: 350 },
  "nv-sen": { slot: "nv", name: "Công Chúa Sen", price: 400 },
  "nv-rong": { slot: "nv", name: "Rồng Nhí", price: 500 },
  "ao-soc": { slot: "ao", name: "Áo sọc biển", price: 80 },
  "ao-ca-ro": { slot: "ao", name: "Áo ca rô", price: 80 },
  "ao-hoa": { slot: "ao", name: "Áo hoa biển", price: 90 },
  "ao-sao-vang": { slot: "ao", name: "Áo sao vàng", price: 100 },
  "ao-xuong": { slot: "ao", name: "Áo bộ xương", price: 110 },
  "ao-mua": { slot: "ao", name: "Áo mưa vàng", price: 120 },
  "ao-vest": { slot: "ao", name: "Vest lịch lãm", price: 130 },
  "ao-dai": { slot: "ao", name: "Áo dài sen", price: 150 },
  "ao-choang": { slot: "ao", name: "Áo choàng bay", price: 180 },
  "ao-giap": { slot: "ao", name: "Giáp hiệp sĩ", price: 200 },
  "ao-ten-lua": { slot: "ao", name: "Ba lô tên lửa", price: 220 },
  "ao-canh": { slot: "ao", name: "Cánh thiên thần", price: 250 },
  "bom-den": { slot: "bom", name: "Bom cổ điển", price: 80 },
  "bom-dua-hau": { slot: "bom", name: "Bom dưa hấu", price: 90 },
  "bom-bong": { slot: "bom", name: "Bom bóng đá", price: 100 },
  "bom-keo": { slot: "bom", name: "Bom kẹo", price: 110 },
  "bom-heo": { slot: "bom", name: "Bom heo đất", price: 130 },
  "bom-bi-ngo": { slot: "bom", name: "Bom bí ngô", price: 140 },
  "bom-meo": { slot: "bom", name: "Bom mèo mập", price: 150 },
  "bom-mat": { slot: "bom", name: "Bom mắt quái", price: 160 },
  "bom-trai-dat": { slot: "bom", name: "Bom trái đất", price: 180 },
  "bom-trung": { slot: "bom", name: "Trứng rồng", price: 200 },
  "bom-pha-le": { slot: "bom", name: "Bom pha lê", price: 250 },
  "bom-vang": { slot: "bom", name: "Bom hoàng gia", price: 300 },
};
const isDecor = (k) => typeof k === "string" && Object.hasOwn(DECOR, k);

/** Đồ đang đeo cất thành một dòng chữ "non-la.kinh-ram". Đọc ra dạng { mu: "non-la", kinh: "kinh-ram" }, bỏ món không còn tồn tại. */
const readWorn = (s) => Object.fromEntries(String(s || "").split(".").filter(isDecor).map((k) => [DECOR[k].slot, k]));
const wornText = (o) => Object.keys(SLOTS).map((slot) => o[slot]).filter(isDecor).join(".");
/** Đeo hoặc tháo một món. Mỗi chỗ chỉ đeo được một món. */
const wearText = (s, k, on) => { const o = readWorn(s); const { slot } = DECOR[k]; if (on) o[slot] = k; else if (o[slot] === k) delete o[slot]; return wornText(o); };

export { BOOM_SLOTS, DECOR, FACE_SLOTS, SLOTS, isDecor, readWorn, wearText, wornText };
