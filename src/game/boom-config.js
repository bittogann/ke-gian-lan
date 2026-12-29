/* Hằng số của Đặt Boom. Giao diện và máy chủ dùng chung, nên không được đụng tới window hay mạng. */

const MIN_BOOM = 2;
const TICK = 50; // máy chủ tính một nhịp mỗi chừng này mili giây, mọi mốc giờ dưới đây đếm bằng nhịp
const sec = (s) => Math.round((s * 1000) / TICK);
const FUSE = sec(2.6); // đặt xong bao lâu thì nổ
const FLAME = sec(0.5); // lửa còn cháy, vẫn gây sát thương trong chừng này
const SAFE = sec(1.6); // mất giáp thì được miễn sát thương chừng này
const SLIDE = 9 / (1000 / TICK); // bom bị đá trượt mấy ô mỗi nhịp
const COUNT = 3; // giây đếm ngược trước mỗi hiệp
const OPEN = 5; // hiệp đầu đếm lâu hơn: điện thoại còn nạp khung cảnh, người chơi cần kịp nhìn bản đồ và đội của mình
const REST = 5; // giây xem kết quả giữa hai hiệp
const ALONE = sec(32); // chỉ còn bot sống thì đồng hồ nhảy thẳng tới gần giờ tử thần

/** Giờ tử thần: DEATH nhịp cuối, tường lửa khép từ mép vào. BURN: còn chừng này nhịp thì vòng ngoài thứ 1 tới 5 bắt cháy, mỗi vòng báo trước WARN nhịp. */
const DEATH = sec(30);
const WARN = sec(2);
const BURN = [28, 24, 20, 16, 12].map(sec);

/** Dính lửa thì bị nhốt trong bóng. Đấu lẻ không có ai cứu, nên mỗi hiệp tự thoát được một lần, trừ trong giờ tử thần. */
const TRAP = { le: sec(4), doi: sec(5) };
const GRACE = sec(0.6); // vừa bị nhốt thì đối thủ chưa chạm vỡ ngay được
const REACH = 0.62; // chạm vào bóng là gần nhau chừng này ô

/** Người bị loại đứng ngoài bàn ném bom vào: chờ bao lâu giữa hai quả, bay bao lâu, lửa lan mấy ô, ném xa nhất mấy ô. */
const GHOST = { wait: sec(8), fly: sec(0.7), fire: 1, far: 6, pace: 0.4 }; // pace: đi quanh bàn mấy ô mỗi nhịp

/** Chỉ số lúc đầu và mức tối đa. Chặn trên để không ai mạnh vượt quá xa. */
const BASE = { bomb: 1, fire: 2, speed: 1, shield: 0, kick: 0, pierce: 0 };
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
const MAX_BOOM = 4;
/** Bàn nào cũng rộng chừng này ô. Số lẻ để có hàng và cột chính giữa. */
const [WIDE, TALL] = [21, 15];
const MODES = { le: "Đấu lẻ", doi: "Đội 2 đấu 2", boss: "Đánh boss" };
const TEAMS = [{ name: "Đội Xanh", color: "#1d7bff" }, { name: "Đội Đỏ", color: "#ef4444" }];
/**
 * Các bản đồ. Hình vẽ ở ../ui/boom-map.js, cùng khóa.
 *
 * put: vật cứng chặn lửa, mỗi dòng [tên, cột, hàng, rộng, cao], chỉ khai báo góc trên bên trái, ba góc kia tự lật theo nên bàn luôn cân.
 * Vật to chiếm nhiều ô, mỗi bản đồ có một vật lớn ở giữa làm điểm nhấn. Hàng và cột ngoài cùng luôn để trống.
 * show: đặc sản của bản đồ, cứ một lúc lại xảy ra một lần, luật ở boom-dac-san.js. warn: câu báo trước, secs: kéo dài mấy giây. lane: các cột không bao giờ có gạch.
 * full: bao nhiêu phần trăm ô trống có đồ vỡ được. bomb, items: tên quả bom và sáu vật phẩm ở nơi đó, tác dụng thì bản đồ nào cũng như nhau.
 */
const MAPS = {
  "cau-rong": {
    show: { name: "Rồng phun lửa", warn: "Rồng sắp phun lửa!", about: "Rồng phun lửa dọc hai hàng đang nhấp nháy đỏ. Gạch chắn được lửa.", secs: 0.8 },
    name: "Cầu Rồng", at: "Đà Nẵng", full: 38, bomb: "Ngọc rồng",
    items: { bomb: "Ngọc nước", fire: "Lửa rồng", speed: "Ván lướt sóng", shield: "Vảy rồng", kick: "Vuốt rồng", pierce: "Sừng rồng" },
    put: [["rong", 1, 7, 2, 1], ["rong", 4, 7, 3, 1], ["rong", 8, 7, 5, 1], ["den", 2, 2, 1, 1], ["xe", 4, 2, 2, 1], ["quay", 7, 2, 2, 1], ["den", 10, 1, 1, 1], ["bon", 2, 4, 2, 1], ["tim", 6, 5, 1, 1], ["cot", 8, 5, 1, 1], ["den", 10, 4, 1, 1], ["cot", 1, 5, 1, 1], ["bon", 4, 5, 2, 1]],
  },
  "sai-gon": {
    show: { name: "Shipper chạy qua", warn: "Shipper sắp giao đồ!", about: "Hai xe máy chạy dọc hai con đường và làm rơi hai món đồ giống nhau.", secs: 1.6 }, lane: [8, 12],
    name: "Sài Gòn sôi động", at: "Thành phố Hồ Chí Minh", full: 42, bomb: "Cà phê đá",
    items: { bomb: "Cà phê sữa", fire: "Ớt sa tế", speed: "Xe máy", shield: "Mũ bảo hiểm", kick: "Dép tổ ong", pierce: "Mũi khoan" },
    put: [["cho", 9, 6, 3, 3], ["den", 2, 2, 1, 1], ["cay", 4, 1, 1, 1], ["bao", 6, 2, 1, 1], ["tram", 10, 2, 1, 1], ["buyt", 4, 4, 3, 1], ["cay", 1, 4, 1, 1], ["xich", 2, 6, 2, 1], ["bao", 5, 6, 1, 1], ["cay", 7, 6, 1, 1], ["bao", 10, 4, 1, 1], ["cay", 2, 5, 1, 1], ["tram", 7, 1, 1, 1]],
  },
  "hoi-an": {
    show: { name: "Đèn trời rơi", warn: "Đèn trời sắp rơi!", about: "Đèn lồng rơi xuống các ô nhấp nháy đỏ rồi cháy lan ra bốn ô kề bên.", secs: 0.6 },
    name: "Phố cổ Hội An", at: "Quảng Nam", full: 38, bomb: "Đèn lồng",
    items: { bomb: "Hoa đăng", fire: "Ngọn nến", speed: "Quạt giấy", shield: "Nón lá", kick: "Guốc mộc", pierce: "Tên tre" },
    put: [["chua", 8, 7, 5, 1], ["nha", 2, 2, 3, 1], ["sap", 6, 2, 2, 1], ["giay", 9, 1, 1, 1], ["nha", 9, 4, 3, 1], ["tru", 1, 4, 1, 1], ["nha", 4, 5, 3, 1], ["gieng", 4, 7, 1, 1], ["giay", 2, 6, 1, 1], ["tru", 8, 5, 1, 1], ["tru", 6, 7, 1, 1], ["sap", 3, 4, 2, 1], ["giay", 7, 3, 1, 1]],
  },
  "cuu-long": {
    show: { name: "Nước chảy xiết", warn: "Nước sắp chảy xiết!", about: "Dòng nước đẩy mọi quả bom trôi theo hướng mũi tên.", secs: 3 },
    name: "Miền sông nước", at: "Đồng bằng sông Cửu Long", full: 38, bomb: "Sầu riêng",
    items: { bomb: "Dừa xiêm", fire: "Ớt hiểm", speed: "Mái chèo", shield: "Lá sen", kick: "Cua đồng", pierce: "Sào nhọn" },
    put: [["ghe", 8, 7, 5, 1], ["xuong", 2, 2, 3, 1], ["mieu", 6, 1, 1, 1], ["lu", 7, 3, 1, 1], ["xuong", 9, 2, 3, 1], ["coc", 1, 4, 1, 1], ["be", 3, 5, 2, 1], ["coc", 6, 5, 1, 1], ["lu", 9, 5, 1, 1], ["mieu", 4, 7, 1, 1], ["coc", 2, 7, 1, 1], ["mieu", 5, 3, 1, 1], ["lu", 6, 7, 1, 1], ["coc", 8, 4, 1, 1]],
  },
  "ha-long": {
    show: { name: "Sóng lớn", warn: "Sóng lớn sắp tới!", about: "Sóng quét qua cả bàn và cuốn hết bom đi.", secs: 1.5 },
    name: "Vịnh Hạ Long", at: "Quảng Ninh", full: 38, bomb: "Cá nóc",
    items: { bomb: "Ngọc trai", fire: "San hô lửa", speed: "Cánh buồm", shield: "Mai rùa", kick: "Bạch tuộc", pierce: "Cá kiếm" },
    put: [["hon", 9, 6, 3, 3], ["nui", 3, 2, 2, 2], ["da", 6, 1, 1, 1], ["hai", 7, 3, 1, 1], ["buom", 9, 2, 3, 1], ["da", 1, 4, 1, 1], ["neo", 5, 5, 1, 1], ["buom", 2, 6, 2, 1], ["da", 7, 6, 1, 1], ["neo", 10, 4, 1, 1], ["hai", 5, 7, 1, 1], ["da", 8, 4, 1, 1], ["neo", 3, 4, 1, 1]],
  },
  "mui-ne": {
    show: { name: "Bão cát", warn: "Bão cát sắp tới!", about: "Cát mù mịt, chỉ còn nhìn rõ quanh mình.", secs: 5 },
    name: "Đồi cát Mũi Né", at: "Bình Thuận", full: 38, bomb: "Thanh long",
    items: { bomb: "Bầu nước", fire: "Nắng gắt", speed: "Ván trượt cát", shield: "Xương rồng", kick: "Giày cát", pierce: "Ốc xoắn" },
    put: [["vom", 9, 6, 3, 3], ["mom", 3, 2, 2, 1], ["cay", 1, 3, 1, 1], ["thung", 6, 1, 1, 1], ["thap", 7, 3, 1, 1], ["thuyen", 9, 2, 3, 1], ["thung", 3, 4, 1, 1], ["mom", 5, 5, 2, 1], ["cay", 1, 5, 1, 1], ["thap", 3, 6, 1, 1], ["cay", 9, 4, 1, 1], ["thung", 7, 7, 1, 1], ["cay", 5, 7, 1, 1], ["thap", 5, 3, 1, 1]],
  },
  "tay-bac": {
    show: { name: "Rừng mọc lại", warn: "Rừng sắp mọc lại!", about: "Cây cỏ mọc lại ở các ô nhấp nháy vàng, có khi giấu đồ.", secs: 0.5 },
    name: "Rừng Tây Bắc", at: "Tây Bắc", full: 38, bomb: "Quả còn",
    items: { bomb: "Quả thông", fire: "Ngọn đuốc", speed: "Móng ngựa", shield: "Khiên mây", kick: "Ủng rừng", pierce: "Tên nỏ" },
    put: [["san", 8, 6, 5, 3], ["cay", 2, 2, 1, 1], ["da", 4, 2, 2, 1], ["goc", 7, 1, 1, 1], ["coi", 9, 2, 3, 1], ["rom", 1, 4, 1, 1], ["cay", 7, 3, 1, 1], ["da", 3, 5, 2, 1], ["goc", 6, 5, 1, 1], ["rom", 9, 4, 1, 1], ["cay", 5, 7, 1, 1], ["goc", 2, 7, 1, 1], ["cay", 4, 3, 1, 1]],
  },
};
/**
 * Đánh boss: 1 tới 4 người cùng phe. LIVES: mỗi người có mấy mạng khi đánh 1, 2, 3, 4 người. BOSS_SECONDS: hạ trong chừng này giây, không thì thua.
 * TRAP_BOSS: bị nhốt thì đồng đội có chừng này nhịp để cứu; không ai cứu thì mất một mạng. Đánh một mình thì chờ ít hơn.
 */
const LIVES = [0, 4, 3, 2, 2];
const BOSS_SECONDS = 180;
const TRAP_BOSS = [sec(2), sec(4)];
/** Trùm của từng bản đồ. hp: máu khi đánh một mình. put: hai loại cột xếp so le trên bàn, chừa lối rộng ba ô cho trùm đi. */
const BOSSES = {
  "cau-rong": { name: "Rồng Thép", hp: 20, put: ["den", "den"], about: "Bò quanh bàn, dừng lại thì phun lửa. Đánh vào khúc nào cũng trúng.", tip: "Nó nghỉ sau khi phun lửa: đặt bom lúc đó đau gấp đôi." },
  "sai-gon": { name: "Vua Kẹt Xe", hp: 20, put: ["cay", "tram"], about: "Rồ máy rồi húc thẳng tới mép bàn.", tip: "Húc xong nó choáng: đặt bom lúc đó đau gấp đôi." },
  "hoi-an": { name: "Đèn Lồng Ma", hp: 10, put: ["tru", "gieng"], about: "Biến mất rồi hiện lại cùng bóng giả, thả đèn lửa xuống chỗ có người.", tip: "Con thật có ngọn lửa xanh trên đầu." },
  "cuu-long": { name: "Cá Sấu Chúa", hp: 20, put: ["coc", "lu"], about: "Lặn dưới sàn rồi vọt lên đớp.", tip: "Đớp xong nó nằm thở: đặt bom rồi chạy ra trước khi nó quật đuôi." },
  "ha-long": { name: "Bạch Tuộc Vịnh", hp: 20, put: ["da", "da"], about: "Ngồi giữa bàn, quật xúc tu từ mép vào và phun mực quanh mình.", tip: "Đánh vào xúc tu đang nằm trên sàn cũng làm nó mất máu." },
  "mui-ne": { name: "Bọ Cạp Cát", hp: 18, put: ["cay", "thung"], about: "Đuổi theo người, chích từ xa và gọi đàn con.", tip: "Bom chặn đường được đàn con. Gọi con xong nó nghỉ." },
  "tay-bac": { name: "Người Đá Rêu", hp: 20, put: ["cay", "goc"], about: "Nhảy tới dậm đất, sóng đất lan bốn hướng, ném đá chắn đường.", tip: "Đứng chéo góc với nó thì sóng đất không tới. Dậm xong nó nghỉ." },
};
/** Mọi vật cứng của một bản đồ, đã lật ra đủ bốn góc: [{ k, c, r, w, h }]. boss: bàn đánh boss, chỉ có mười bốn cây cột. */
function things(map, boss) {
  const seen = new Set();
  const [a, b] = BOSSES[map].put;
  const list = boss ? [[a, 2, 2, 1, 1], [b, 6, 2, 1, 1], [a, 10, 2, 1, 1], [b, 2, 7, 1, 1], [a, 6, 7, 1, 1]] : MAPS[map].put;
  return list.flatMap(([k, c, r, w, h]) => [[c, r], [WIDE - c - w, r], [c, TALL - r - h], [WIDE - c - w, TALL - r - h]].filter(([x, y]) => !seen.has(`${x},${y}`) && seen.add(`${x},${y}`)).map(([x, y]) => ({ k, c: x, r: y, w, h })));
}
const RANDOM_MAP = "ngau-nhien"; // mỗi hiệp một bản đồ
const BOOM_DEFAULTS = { mode: "le", rounds: 3, roundSec: 120, drop: "vua", map: RANDOM_MAP, open: true };
const BOOM_TITLES = {
  slayer: { name: "Khắc tinh của boss", say: (n) => `Trừ của boss ${n} máu` },
  hunter: { name: "Trùm phá hoại", say: (n) => `Hạ ${n} người` },
  digger: { name: "Thợ phá gạch", say: (n) => `Phá ${n} viên gạch` },
  picker: { name: "Tay săn đồ", say: (n) => `Nhặt ${n} món` },
  oops: { name: "Tự hủy", say: (n) => `Dính bom của mình ${n} lần` },
};

/** Màu áo khi đấu lẻ, để nhận ra nhau từ xa. Đấu đội thì mặc màu đội. */
const SHIRTS = ["#1d7bff", "#ef4444", "#10b981", "#f59e0b"];

/** Hướng đi: 0 đứng yên, 1 lên, 2 phải, 3 xuống, 4 trái. */
const DIR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];

export { ALONE, BASE, BOOM_DEFAULTS, BOOM_TITLES, BOSSES, BOSS_SECONDS, LIVES, TRAP_BOSS, BURN, COUNT, OPEN, DEATH, DIR, DROPS, FLAME, FUSE, GHOST, GRACE, ITEMS, MAPS, MAX_BOOM, MAX_ROUNDS, MIN_BOOM, MODES, RANDOM_MAP, REACH, REST, ROUND_SECONDS, SAFE, SHIRTS, SLIDE, TALL, TEAMS, TICK, TOP, TRAP, WARN, WIDE, paceOf, sec, things };
