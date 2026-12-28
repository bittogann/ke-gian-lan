/* Hằng số của Đặt Boom. Giao diện và máy chủ dùng chung, nên không được đụng tới window hay mạng. */

const MIN_BOOM = 2;
const TICK = 50; // máy chủ tính một nhịp mỗi chừng này mili giây, mọi mốc giờ dưới đây đếm bằng nhịp
const sec = (s) => Math.round((s * 1000) / TICK);
const FUSE = sec(2.6); // đặt xong bao lâu thì nổ
const FLAME = sec(0.5); // lửa còn cháy, vẫn gây sát thương trong chừng này
const SAFE = sec(1.6); // mất giáp thì được miễn sát thương chừng này
const SLIDE = 9 / (1000 / TICK); // bom bị đá trượt mấy ô mỗi nhịp
const COUNT = 3; // giây đếm ngược trước mỗi hiệp
const REST = 5; // giây xem kết quả giữa hai hiệp
const ALONE = sec(15); // chỉ còn bot sống thì hiệp kéo dài thêm nhiều nhất chừng này

/** Chỉ số lúc đầu và mức tối đa. Chặn trên để không ai mạnh vượt quá xa. */
const BASE = { bomb: 1, fire: 2, speed: 0, shield: 0, kick: 0, pierce: 0 };
const TOP = { bomb: 6, fire: 7, speed: 5, shield: 1, kick: 1, pierce: 1 };
/** Tốc độ, tính bằng ô mỗi nhịp. */
const paceOf = (speed) => (3.7 + 0.42 * speed) / (1000 / TICK);
/** Vật phẩm. n: tỉ lệ trong túi. rare: chỉ giấu trong gạch xa chỗ xuất phát, để không ai mạnh lên quá sớm. */
const ITEMS = {
  bomb: { name: "Thêm bom", about: "Đặt thêm được một quả cùng lúc", n: 30 },
  fire: { name: "Tầm nổ", about: "Lửa lan xa thêm một ô", n: 28 },
  speed: { name: "Tốc độ", about: "Chạy nhanh hơn", n: 22 },
  shield: { name: "Áo giáp", about: "Đỡ được một lần trúng lửa", n: 8, rare: true },
  kick: { name: "Đá bom", about: "Hiện nút đá: quả bom trước mặt trượt đi", n: 8, rare: true },
  pierce: { name: "Xuyên gạch", about: "Lửa đi xuyên qua gạch vỡ được", n: 4, rare: true },
};
/** Bao nhiêu phần gạch có giấu đồ. */
const DROPS = { it: ["Ít", 0.22], vua: ["Vừa", 0.36], nhieu: ["Nhiều", 0.52] };
const ROUND_SECONDS = [60, 90, 120, 180];
const MAX_ROUNDS = 7;
/** Cỡ bản đồ: tới 6 người, từ 7 người (luôn là số lẻ), bao nhiêu phần trăm ô có gạch, và chỉ số cộng thêm lúc xuất phát để bàn rộng không bị loãng. */
const SIZES = { vua: ["Vừa", [13, 11], [17, 13], 72, {}], rong: ["Rộng", [17, 13], [21, 15], 62, { speed: 1 }], lon: ["Khổng lồ", [21, 15], [25, 17], 54, { speed: 1, fire: 1, bomb: 1 }] };
/**
 * Các bản đồ. wall(c, r, d, e, mx, my): ô này có tường cứng không; d và e là khoảng cách tới mép gần nhất nên bàn luôn đối xứng, mx và my là tâm bàn.
 * Hàng và cột ngoài cùng luôn trống, tường chỉ đứng ở hàng lẻ, để chỗ xuất phát nào cũng thoáng. Hình vẽ ở ../ui/boom-map.js.
 */
const odd = (c, r) => c % 2 === 1 && r % 2 === 1;
const MAPS = {
  "san-thuong": { name: "Sân thượng", wall: odd },
  "cho-noi": { name: "Chợ nổi", wall: (c, r, d, e, mx, my) => odd(c, r) && !(Math.abs(c - mx) <= 3 && Math.abs(r - my) <= 1) }, // bãi trống giữa chợ
  "den-long": { name: "Phố đèn lồng", wall: (c, r, d) => r % 2 === 1 && d % 3 !== 0 }, // từng dãy nhà
  "dong-que": { name: "Đồng quê", wall: (c, r, d, e) => odd(d, e) && (d + e) % 4 !== 0 }, // thoáng, ít chỗ nấp
  "bai-bien": { name: "Bãi biển", wall: (c, r, d, e, mx) => odd(c, r) && (d < 4 || Math.abs(c - mx) < 2 || e === 1) }, // hai khoảng cát rộng
};
const RANDOM_MAP = "ngau-nhien"; // mỗi hiệp một bản đồ
const BOOM_DEFAULTS = { rounds: 3, roundSec: 120, drop: "vua", size: "rong", map: RANDOM_MAP, open: true };
const BOOM_TITLES = {
  hunter: { name: "Trùm phá hoại", say: (n) => `Hạ ${n} người` },
  digger: { name: "Thợ phá gạch", say: (n) => `Phá ${n} viên gạch` },
  picker: { name: "Tay săn đồ", say: (n) => `Nhặt ${n} món` },
  oops: { name: "Tự hủy", say: (n) => `Dính bom của mình ${n} lần` },
};

/** Màu áo theo chỗ ngồi trong trận, để nhận ra nhau từ xa. */
const SHIRTS = ["#1d7bff", "#ef4444", "#10b981", "#f59e0b", "#a855f7", "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#94a3b8", "#8b5a2b", "#14532d"];

/** Hướng đi: 0 đứng yên, 1 lên, 2 phải, 3 xuống, 4 trái. */
const DIR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];

export { ALONE, BASE, BOOM_DEFAULTS, BOOM_TITLES, COUNT, DIR, DROPS, FLAME, FUSE, ITEMS, MAPS, MAX_ROUNDS, MIN_BOOM, RANDOM_MAP, REST, ROUND_SECONDS, SAFE, SHIRTS, SIZES, SLIDE, TICK, TOP, paceOf, sec };
