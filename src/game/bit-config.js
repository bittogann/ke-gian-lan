/* Hằng số của BitParty. Giao diện, khung cảnh và máy chủ dùng chung, nên không được đụng tới window hay mạng. */
const TICK = 50; // một nhịp mấy mili giây, mọi mốc giờ dưới đây đếm bằng nhịp
const sec = (s) => Math.round((s * 1000) / TICK);
const MIN_BIT = 2;
const MAX_BIT = 6;
const ROUND = sec(60);
const RAD = 0.42; // bán kính một người
const PACE = 4.2 / (1000 / TICK); // chạy mấy đơn vị mỗi nhịp
const TURNS = 16; // cần điều khiển chia làm 16 hướng, 0 là đứng yên
/** Húc hoặc lướt: lao đi mấy nhịp, nhanh cỡ nào, chờ bao lâu mới được làm lại. */
const DASH = { ticks: 5, speed: 0.44, wait: sec(1.3) };
const KNOCK = { power: 0.55, fade: 0.86, stun: 9 }; // bị húc văng: lực đầu, giảm dần mỗi nhịp, mấy nhịp không điều khiển được
const JUMP = { ticks: 11, high: 1.0, wait: sec(0.9) };

/** Trống đồng: bán kính, bề rộng các vành từ ngoài vào, mỗi vành mấy mảnh, vành nào rớt lúc trận đã chạy được bao lâu (báo trước warn). */
const DRUM = { r: 6.4, rings: [1.3, 1.2], n: 20, fall: [sec(16), sec(31)], warn: sec(2.5) };
/** Sàn gạch lục giác. Giẫm vào thì nứt, sau crack thì rơi; tới hết grow thì gạch rơi còn mọc lại sau back. */
const HEX = { r: 0.72, w: 15, h: 10, crack: sec(1.1), back: sec(4.5), grow: sec(32) };
const HEXES = (() => { const out = []; const dx = HEX.r * Math.sqrt(3); const dz = HEX.r * 1.5; for (let r = 0; r < HEX.h; r++) for (let c = 0; c < HEX.w - (r % 2); c++) out.push([(c - (HEX.w - 1) / 2 + (r % 2) / 2) * dx, (r - (HEX.h - 1) / 2) * dz]); return out; })();
/** Bom nóng: ngòi của quả thứ mấy cháy bao lâu, nghỉ giữa hai quả, vừa nhận bom thì chưa bị chuyền ngược lại trong back. */
const BOMB = { fuse: [11, 10, 9, 8, 7].map(sec), rest: sec(1.5), back: sec(0.6), run: 1.1 };
const SICK = { wait: sec(3), run: 0.92, reach: 0.9, daze: sec(1.6) }; // chậm hơn người thường và không lướt được, vừa bị lây thì choáng daze
/** Cướp xu: trên đảo tối đa mấy đồng, bao lâu văng ra một đồng, vác tối đa, mỗi đồng làm chậm bao nhiêu, bị húc rơi mấy phần. */
const GOLD = { max: 14, every: sec(0.7), carry: 8, slow: 0.035, spill: 0.6 };
const HOMES = [[-3.7, -4.5], [3.7, -4.5], [6.9, 0], [3.7, 4.5], [-3.7, 4.5], [-6.9, 0]]; // sáu góc đều nhau, kéo ngang cho vừa màn hình: không nhà nào gần rương hơn hẳn
const HOME_R = 0.95;
const PAINT = { cell: 0.7, w: 29, h: 17, r: 0.62 };

/**
 * Hai mươi trò. wide, tall: sân chữ nhật; round: vật cản tròn [x, z, bán kính, món đồ]; boxes: vật cản vuông [x, z, nửa rộng, nửa dọc, món đồ].
 * Tên món đồ là khóa của PROPS trong ../ui/bit-vat.js. btn: chữ trên nút, about: luật trong một câu.
 */
const YARD = { wide: 20.4, tall: 12 };
const twin = (list) => list.flatMap(([x, z, ...o]) => [[x, z, ...o], [-x, -z, ...o]]); // đặt đối xứng qua tâm sân cho công bằng
/** Chuồng vịt của nhà thứ i: ba vách, cửa mở về giữa sân. [hướng vào x, hướng vào z] là chiều nhìn ra cửa. */
const PEN = { deep: 0.95, half: 1.25 };
const penFace = ([x, z]) => (z ? [0, -Math.sign(z)] : [-Math.sign(x), 0]);
const penWalls = HOMES.flatMap((h) => { const [fx, fz] = penFace(h); const [x, z] = h; const back = fx ? [x - fx * PEN.deep, z, 0.07, PEN.half, "nha"] : [x, z - fz * (PEN.deep + 0.28), PEN.half, 0.35, "nha"]; /* chuồng trên dưới sát rào nên bịt luôn khe phía sau */ return [back, ...[-1, 1].map((k) => [x + (fx ? 0 : k * PEN.half), z + (fx ? k * PEN.half : 0), fx ? PEN.deep : 0.07, fx ? 0.07 : PEN.deep, "nha"])]; });
/** Hang chuột: ba hàng so le. */
const HOLES = [[-7.6, -3.4], [-3.8, -3.4], [0, -3.4], [3.8, -3.4], [7.6, -3.4], [-5.7, 0], [-1.9, 0], [1.9, 0], [5.7, 0], [-7.6, 3.4], [-3.8, 3.4], [0, 3.4], [3.8, 3.4], [7.6, 3.4]];
const GAMES = {
  huc: { name: "Húc Nhau", btn: "Húc", about: "Húc người khác rớt khỏi trống. Vành ngoài sẽ vỡ dần." },
  sap: { name: "Sàn Sập", btn: "Nhảy", about: "Gạch giẫm vào sẽ rơi. Ở lại trên sàn lâu nhất thì thắng." },
  bom: { name: "Bom Nóng", btn: "Lướt", about: "Ôm bom thì chạm người khác để chuyền trước khi nổ.", ...YARD, round: [[0, 0, 1, "gieng"], ...twin([[6.2, -2.6, 0.6, "dao"], [6.4, 3, 0.6, "mai"], [3.4, 3.4, 0.6, "chum"]])], boxes: twin([[3.6, -2.2, 0.62, 0.62, "chung"]]) },
  mua: { name: "Né Mưa Đồ", btn: "Lướt", about: "Dép, dừa, sầu riêng rơi xuống. Nhìn bóng dưới đất mà né.", ...YARD, boxes: twin([[7.2, -3.4, 1.05, 0.5, "sap"]]), round: twin([[6.6, 3.2, 0.5, "thung"]]) },
  tron: { name: "Trốn Tìm", btn: "Hóa", about: "Biến thành đồ vật rồi đứng yên. Người tìm soi đèn bắt cho hết.", ...YARD, round: twin([[7.6, 3.6, 0.5, "chau"], [2.6, -3.8, 0.5, "chum"], [8.6, -1, 0.5, "thung"], [1.6, 4.4, 0.5, "chau"]]), boxes: twin([[4.6, -0.6, 0.85, 0.5, "ban"], [6.9, -4.2, 0.5, 0.5, "kien"], [4.2, 3.7, 0.36, 0.36, "ghe"], [0, -2, 0.5, 0.5, "kien"]]) },
  zombie: { name: "Zombie", btn: "Lướt", about: "Bị zombie chạm là thành zombie. Ráng trụ tới hết giờ.", ...YARD, round: [[0, 0, 0.26, "den"], ...twin([[7, 3.4, 0.5, "thung"]])], boxes: twin([[4.4, -2.6, 0.95, 0.5, "xe"], [3.6, 2.9, 0.52, 0.52, "kien"], [7.8, -1.2, 0.52, 0.52, "kien"]]) },
  pha: { name: "Kẻ Phá Hoại", btn: "Làm", about: "Cả nhóm làm nhiệm vụ, một người lén phá. Họp lại rồi bỏ phiếu.", min: 4, time: sec(90), ...YARD, boxes: [...twin([[7.6, -4.3, 0.75, 0.45, "may"], [7.6, 1.2, 0.75, 0.45, "may"], [0, -4.3, 0.75, 0.45, "may"]]), [-3.4, -4.6, 0.2, 1.4, "nha"], [-3.4, 4.6, 0.2, 1.4, "nha"], [3.4, -4.6, 0.2, 1.4, "nha"], [3.4, 4.6, 0.2, 1.4, "nha"], [-7.7, -1.7, 2.4, 0.2, "nha"], [7.7, 1.9, 2.4, 0.2, "nha"]] },
  xu: { name: "Cướp Xu", btn: "Húc", about: "Nhặt xu mang về nhà mình. Húc người khác cho rơi xu.", ...YARD, round: [[0, 0, 1.05], ...twin([[3.4, 0, 0.46, "thung"], [8.6, 4.2, 0.6, "da"], [8.6, -4, 0.6, "da"]]), [9.8, 1.6, 0.42, "nha"]], boxes: [[-9.4, 1.4, 0.9, 0.26, "nha"]] },
  to: { name: "Tô Màu", btn: "Lướt", about: "Chạy tới đâu tô tới đó. Nhiều màu nhất thì thắng.", wide: PAINT.w * PAINT.cell, tall: PAINT.h * PAINT.cell, round: twin([[5, -2.2, 0.6, "xo"], [5, 2.6, 0.6, "xo"], [0, -3, 0.6, "xo"]]) },
  bong: { name: "Đá Bóng Loạn", btn: "Sút", about: "Ba đấu ba, bóng khổng lồ. Nhặt đồ để phá đội kia.", ...YARD },
  quan: { name: "Quán Ăn Hỗn Loạn", btn: "Làm", about: "Cùng nấu và bưng món cho khách trước khi hết giờ.", ...YARD, boxes: [[-6.6, -4.6, 1, 0.55, "bep"], [-3.4, -4.6, 1, 0.55, "bep"], [3.4, -4.6, 1, 0.55, "quay"], [6.6, -4.6, 1, 0.55, "quay"], [-7.4, 0, 1, 0.55, "quay"], [0, -4.64, 0.95, 0.5, "nha"], ...[[-4.4, 2.6], [0.4, 3.4], [5.2, 2.4]].map(([x, z]) => [x, z, 1.5, 0.5, "nha"])], round: [[9.7, 1.4, 0.5, "nha"], [-9.7, -2.6, 0.5, "nha"]] },
  keo: { name: "Kéo Co", btn: "Kéo", about: "Ba đấu ba. Bấm đúng nhịp trống để kéo đội kia xuống vũng bùn.", ...YARD },
  nhay: { name: "Nhảy Sạp", btn: "Nhảy", about: "Qua lại các cặp sào tre khép mở theo nhịp. Mỗi cặp qua được là 1 điểm.", ...YARD },
  dua: { name: "Đua Trâu", btn: "Thúc", about: "Cưỡi trâu chạy bốn vòng ruộng. Né rơm, tránh vũng bùn.", ...YARD },
  den: { name: "Đèn Xanh Đèn Đỏ", btn: "Phanh", about: "Đèn xanh thì chạy, đèn đỏ mà còn nhúc nhích là phải về vạch đầu.", ...YARD },
  duong: { name: "Qua Đường", btn: "Phóng", about: "Băng qua đường đông xe, qua lại càng nhiều lượt càng nhiều điểm.", ...YARD },
  vit: { name: "Lùa Vịt", btn: "Hù", about: "Lùa vịt chạy lạc về chuồng của mình.", ...YARD, round: twin([[4.4, 1.2, 0.6, "da"]]), boxes: penWalls },
  chuot: { name: "Đập Chuột", btn: "Đập", about: "Chuột thò lên khỏi hang thì đập. Chuột đội vương miện được 5 điểm.", ...YARD, round: HOLES.map(([x, z]) => [x, z, 0.62, "nha"]) },
  dep: { name: "Ném Dép", btn: "Ném", about: "Nhặt dép ném nhau, trúng bốn lần là bị loại.", ...YARD, round: [...twin([[7.4, -3.6, 0.75, "bon"]]), [-9.7, 2, 0.5, "nha"], [9.7, 0.4, 0.5, "nha"], [9.7, -1, 0.5, "nha"]], boxes: twin([[3, -1.4, 0.52, 0.52, "kien"], [4.4, 3, 0.52, 0.52, "kien"]]).concat([[0, -5.5, 1.1, 0.55, "nha"]]) },
  ghe: { name: "Giành Ghế", btn: "Lướt", about: "Nhạc tắt thì chạy tới ngồi ghế nhựa. Ai không có ghế là bị loại.", ...YARD, boxes: twin([[9.3, -3.6, 0.34, 0.34, "nha"]]).slice(0, 1).concat([[-9.3, -3.6, 0.34, 0.34, "nha"]]) },
};
const HUE = ["#1d7bff", "#ef4444", "#ffc21a", "#12b886", "#9b4dff", "#ff7ac0"];

/** Đường đua trâu: khung chữ nhật bo góc, [nửa dài, nửa rộng, bo], mép ngoài và mép trong. */
const TRACK = { out: [10, 5.7, 4.6], in: [6.65, 2.35, 1.25], laps: 4, speed: 0.285, turn: 0.14, mud: [[-5, -4.2, 1.05], [5.4, 4.1, 1]] };
/** Bốn làn xe: [z, chiều chạy, tốc độ]. */
const LANES = [[-2.9, 1, 0.17], [-1, 1, 0.21], [1.1, -1, 0.22], [3.1, -1, 0.175]];
const POLES = { x: [-6, -3.6, -1.2, 1.2, 3.6, 6], z: 3.7, end: 7.75, wide: 0.6 };
const RUNWAY = { from: -8.7, to: 7.1, lane: (i) => -4.66 + i * 1.87 };
const BALL = { r: 0.95, goal: 2.1, x: 9.9 };
/** Bếp quán ăn: nồi, quầy thịt, quầy rau, thớt, chỗ khách ngồi. */
const KITCHEN = { pots: [[-7.1, -4.6], [-6.1, -4.6], [-3.9, -4.6], [-2.9, -4.6]], meat: [3.4, -4.6], herb: [6.6, -4.6], board: [-7.4, 0], seats: [[-4.4, 2.6], [0.4, 3.4], [5.2, 2.4]].flatMap(([x, z]) => [[x - 1.25, z], [x + 1.25, z]]) };
const DISGUISE = ["chau", "thung", "ghe", "chum", "kien"];
const MACHINES = GAMES.pha.boxes.filter((b) => b[4] === "may").map(([x, z]) => [x, z]);

/* Phòng chơi */
const INTRO = 6; // giây giới thiệu trò trước mỗi vòng
const REST = 7; // giây xem kết quả vòng
const ROUNDS = [3, 5, 7, 10, 15, 20];
const ALONE = sec(5); // người thật đã bị loại hết, còn lại toàn bot thì kết thúc sớm
const BIT_DEFAULTS = { rounds: 5, off: [], open: true }; // off: các trò chủ phòng tắt đi
const BIT_TITLES = {
  ace: { name: "Vua Trò Chơi", say: (n) => `Đứng nhất ${n} vòng` },
  tough: { name: "Sống Dai", say: (n) => `Trụ tới cuối ${n} vòng` },
  bully: { name: "Trùm Húc", say: (n) => `Húc văng người khác ${n} lần` },
  steady: { name: "Chăm Chỉ", say: (n) => `Vòng nào cũng có điểm, tổng ${n}` },
  oops: { name: "Số Nhọ", say: (n) => `Bị loại đầu tiên ${n} lần` },
};

export { ALONE, BIT_DEFAULTS, BIT_TITLES, INTRO, REST, ROUNDS, BALL, DISGUISE, HOLES, KITCHEN, LANES, MACHINES, PEN, POLES, RUNWAY, TRACK, penFace, BOMB, DASH, DRUM, GAMES, GOLD, HEX, HEXES, HOMES, HOME_R, HUE, JUMP, KNOCK, MAX_BIT, MIN_BIT, PACE, PAINT, RAD, ROUND, SICK, TICK, TURNS, sec };
