/*
 * Mọi con số của Võ Đài Loạn Đả. Máy chủ và máy người chơi dùng chung. Muốn chỉnh cho cân bằng thì sửa ở đây, rồi chạy: node tests/vo-can.mjs
 * Đơn vị: một nhịp là TICK mili giây; độ dài tính theo cảnh vật (người cao chừng 1,65). Sàn chính ở độ cao 0.
 */
const TICK = 50;
const MIN_VO = 2;
const MAX_VO = 4;
const LIVES = 3;
const PICK = 12; // giây để chọn phái
const COUNT = 4; // giây đếm ngược; máy người chơi nạp cảnh trong lúc này
const HOLD = 16; // khi ai đó ra chiêu cuối, mọi người dừng lại chừng này nhịp để cùng xem
const ALONE = 100; // chỉ còn người máy: sau chừng này nhịp thì máy chủ đánh nốt cho xong
const MINUTES_VO = [2, 3, 4];
const VO_DEFAULTS = { open: true, mode: "le", arena: "ngau", minutes: 3, items: true };
const MODES_VO = { le: { name: "Mạnh ai nấy đánh" }, doi: { name: "2 đấu 2" } };

/* Võ đài: sàn [giữa, cao, nửa rộng]. Sàn đầu tiên là sàn chính, đứng chắc; các sàn sau nhảy xuyên từ dưới lên được. */
const ARENAS = {
  cho: { name: "Chợ Nổi", about: "Ba tầng ván, hai mũi ghe cong", at: [1.65, 9.7], plat: [[0, 0, 6.8], [-5.2, 1.95, 2.0], [5.2, 1.95, 2.0], [0, 3.75, 1.9]] },
  dinh: { name: "Mái Đình Đêm Trăng", about: "Cao nhất, dễ nhảy né", at: [1.85, 10.1], plat: [[0, 0, 7.7], [-5.2, 2.45, 1.7], [5.2, 2.45, 1.7], [0, 4.35, 1.55]] },
  xe: { name: "Nóc Xe Khách", about: "Thấy biển báo thì cúi đầu", at: [1.4, 9.9], plat: [[0, 0, 8.1], [-5.2, 1.86, 2.0], [5.2, 1.86, 1.95]], sign: { every: 260, warn: 34, speed: 0.75, y: [3.05, 4.7], half: 1.8 } },
};
const RANDOM_ARENA = "ngau";
const EDGE = { x: 11.6, low: -4.6, top: 12.5 }; // ra khỏi khung này là mất mạng

/* Chuyển động chung */
const G = 0.062; const FALL = 0.56; const DROP = 0.8; // rơi thường, và rơi nhanh khi đè xuống
const BODY = { half: 0.36, tall: 1.62, low: 0.95 };
const DODGE = { len: 8, inv: 6, v: 0.44, cd: 22 };
const HANG = { len: 50, inv: 8 };
const BACK = { wait: 30, inv: 46 }; // rớt đài: chờ rồi hiện lại, được che chở một lúc

/**
 * Một đòn. w: nhịp lấy đà, a: nhịp ra đòn, r: nhịp thu đòn; box: [sau, trước, dưới, trên] tính từ chân, trước là hướng mặt;
 * d: sát thương, b và g: lực văng gốc và phần tăng theo phần trăm, to: hướng văng [ngang, lên].
 * dash: [từ nhịp, tới nhịp, vận tốc], rise: bật lên, dive: đâm xuống tới khi chạm sàn, shoot: thứ ném ra ở nhịp w.
 */
const hit = (w, a, r, box, d, b, g, to, more) => ({ w, a, r, box, d, b, g, to, ...more });
/* Bốn chỉ số hiện trên màn hình: sức đánh, tốc độ, tầm xa, trụ vững; cộng lại luôn bằng 12. pow, run, jump, heavy là số thật đứng sau chúng; ult.k là sức của chiêu cuối. */
const SCHOOLS = {
  gay: { name: "Võ Gậy", stat: [3, 2, 5, 2], pow: 1.1, run: 0.27, jump: 0.575, heavy: 0.98, good: "Đánh trúng từ xa nhất", bad: "Ra đòn chậm, sợ bị áp sát",
    ult: { n: "PHONG BA CÔN", say: "Lốc xoáy cuốn mọi người lại rồi hất lên trời", len: 42, k: 1 },
    moves: [
      hit(3, 2, 6, [0.2, 2.3, 0.5, 1.2], 8, 0.24, 0.32, [1, 0.42], { n: "Đâm gậy", p: "gDam" }),
      hit(5, 3, 7, [-2.0, 2.2, 0.8, 1.75], 9, 0.28, 0.38, [1, 0.55], { n: "Quét ngang", p: "gQuay", out: 1 }),
      hit(3, 3, 7, [-0.3, 1.9, 0.6, 2.9], 8, 0.3, 0.36, [0.3, 1], { n: "Hất tung", p: "gHat", rise: 0.46 }),
      hit(3, 5, 6, [0, 1.8, -0.5, 1.3], 10, 0.28, 0.4, [0.8, 0.55], { n: "Bổ xuống", p: "gBo", dive: 0.6 }),
      hit(3, 9, 6, [-0.2, 1.3, -0.3, 1.5], 11, 0.32, 0.42, [0.9, 0.7], { n: "Chống gậy vọt", p: "gVot", dash: [2, 12, 0.4], rise: 0.5, cd: 80 }),
    ] },
  vovi: { name: "Vovinam", stat: [2, 5, 2, 3], pow: 0.89, run: 0.345, jump: 0.6, heavy: 1.05, good: "Nhanh nhất, nối đòn liên tục", bad: "Tay ngắn, từng đòn nhẹ",
    ult: { n: "RỒNG BAY KẸP CỔ", say: "Bay xuyên võ đài, kẹp cổ người đầu tiên trúng", len: 30, k: 1.25 },
    moves: [
      hit(1, 2, 3, [0.1, 1.35, 0.5, 1.3], 5, 0.16, 0.2, [1, 0.4], { n: "Đấm liên hoàn", p: "vDam" }),
      hit(3, 3, 5, [0.1, 1.6, 0.4, 1.4], 8, 0.27, 0.36, [1, 0.45], { n: "Đá tống", p: "vDa", dash: [2, 6, 0.3] }),
      hit(2, 3, 6, [-0.3, 1.25, 0.6, 2.3], 7, 0.28, 0.33, [0.25, 1], { n: "Đá hất", p: "vDaCao", rise: 0.5 }),
      hit(2, 6, 4, [-0.4, 0.8, -0.5, 0.9], 8, 0.26, 0.34, [0.7, 0.6], { n: "Đạp xuống", p: "vDap", dive: 0.66 }),
      hit(4, 7, 7, [-0.7, 1.4, 0.3, 1.5], 12, 0.33, 0.42, [0.9, 0.75], { n: "Đòn chân kẹp cổ", p: "vKep", dash: [3, 11, 0.5], cd: 90 }),
    ] },
  vat: { name: "Đô Vật", stat: [5, 1, 1, 5], pow: 1.1, run: 0.25, jump: 0.555, heavy: 1.16, good: "Khó bị văng, ôm ném người", bad: "Chậm, khó với tới kẻ chạy xa",
    ult: { n: "DỜI NON LẤP BIỂN", say: "Nhấc cả mặt sàn, đá trồi lên từng đợt", len: 34, k: 0.8 },
    moves: [
      hit(3, 2, 6, [0.1, 1.4, 0.4, 1.4], 11, 0.28, 0.4, [1, 0.45], { n: "Đấm tạ", p: "dDam" }),
      hit(4, 6, 7, [0.1, 1.2, 0.2, 1.5], 12, 0.32, 0.42, [1, 0.5], { n: "Húc vai", p: "dHuc", dash: [3, 10, 0.4], tough: 1 }),
      hit(3, 3, 8, [-0.4, 1.2, 0.8, 2.4], 11, 0.33, 0.42, [0.25, 1], { n: "Móc hất cằm", p: "dMoc", rise: 0.42 }),
      hit(4, 5, 8, [-1.7, 1.7, -0.4, 0.6], 11, 0.3, 0.4, [0.6, 0.9], { n: "Giậm rung sàn", p: "dGiam", dive: 0.7, out: 1 }),
      hit(3, 3, 9, [0, 1.35, 0.1, 1.6], 14, 0.4, 0.46, [-0.85, 0.7], { n: "Ôm ném", p: "om", p2: "dNem", grab: 1, cd: 80 }),
    ] },
  bua: { name: "Thầy Bùa", stat: [3, 3, 4, 2], pow: 0.88, run: 0.295, jump: 0.58, heavy: 1.02, good: "Ném bùa, đặt bẫy từ xa", bad: "Nhẹ cân, đánh gần yếu",
    ult: { n: "THIÊN LÔI GIÁNG THẾ", say: "Ba tia sét đánh xuống, thấy dấu là phải chạy", len: 34, k: 1.3 },
    moves: [
      hit(2, 2, 6, [0.1, 1.75, 0.4, 1.4], 7, 0.24, 0.31, [1, 0.45], { n: "Chém kiếm gỗ", p: "bChem" }),
      hit(3, 1, 6, null, 7, 0.23, 0.29, [1, 0.45], { n: "Phóng bùa", p: "bNem", shoot: "bua" }),
      hit(3, 4, 6, [0.1, 1.7, 0, 2.9], 10, 0.3, 0.38, [0.3, 1], { n: "Gọi sét nhỏ", p: "bGoi", rise: 0.46 }),
      hit(3, 5, 6, [-0.3, 1.0, -0.6, 1.0], 9, 0.27, 0.36, [0.7, 0.65], { n: "Cắm kiếm", p: "bDap", dive: 0.62 }),
      hit(4, 1, 7, null, 12, 0.36, 0.4, [0.2, 1], { n: "Dán bùa bẫy", p: "bBay", shoot: "bay", cd: 90 }),
    ] },
  bep: { name: "Đầu Bếp", stat: [3, 2, 3, 4], pow: 1.03, run: 0.255, jump: 0.56, heavy: 1.05, good: "Chảo vừa đánh vừa đỡ đòn", bad: "Chạy chậm, đánh xong bị khựng",
    ult: { n: "BÃO LỬA CHẢO GANG", say: "Sáu chảo lửa xoay quanh, ai lại gần là văng", len: 70, k: 0.8 },
    moves: [
      hit(3, 2, 8, [0.1, 1.65, 0.4, 1.6], 9, 0.26, 0.34, [1, 0.45], { n: "Vụt chảo", p: "cDap" }),
      hit(4, 6, 8, [-0.5, 1.4, 0.2, 1.6], 8, 0.26, 0.34, [1, 0.4], { n: "Dựng chảo xông tới", p: "cDay", dash: [2, 9, 0.34], guard: 1 }),
      hit(3, 3, 8, [-0.2, 1.6, 0.6, 2.6], 9, 0.31, 0.38, [0.25, 1], { n: "Hất chảo", p: "cHat", rise: 0.44 }),
      hit(3, 5, 7, [-0.2, 1.4, -0.5, 1.1], 10, 0.28, 0.38, [0.75, 0.6], { n: "Úp chảo", p: "cUp", dive: 0.62 }),
      hit(4, 1, 10, null, 5, 0.17, 0.18, [0.8, 0.6], { n: "Hắt lửa", p: "cNuoc", shoot: "lua", cd: 80 }),
    ] },
  dep: { name: "Ninja Dép Lào", stat: [2, 4, 4, 2], pow: 0.975, run: 0.32, jump: 0.6, heavy: 1.01, good: "Dép bay đi rồi tự bay về", bad: "Đánh yếu hẳn khi dép chưa về",
    ult: { n: "MƯA DÉP TỔ ONG", say: "Dép rơi kín một nửa võ đài, nhớ tìm chỗ núp", len: 60, k: 1.25 },
    moves: [
      hit(2, 2, 5, [0.1, 1.55, 0.4, 1.3], 6, 0.2, 0.26, [1, 0.42], { n: "Vụt dép", p: "nVut" }),
      hit(3, 5, 6, [-0.3, 1.2, 0.1, 1.2], 7, 0.25, 0.33, [0.9, 0.55], { n: "Lướt chém", p: "nLuot", dash: [2, 8, 0.48] }),
      hit(2, 3, 7, [-0.5, 1.2, 0.5, 2.4], 7, 0.28, 0.34, [0.25, 1], { n: "Lộn đá", p: "nMoc", rise: 0.5 }),
      hit(2, 6, 5, [-0.4, 0.8, -0.5, 0.9], 8, 0.25, 0.33, [0.7, 0.6], { n: "Đạp dép", p: "nDap", dive: 0.66 }),
      hit(3, 1, 6, null, 8, 0.24, 0.32, [0.8, 0.6], { n: "Phóng dép quay về", p: "nPhong", shoot: "dep", cd: 40 }),
    ] },
  lan: { name: "Múa Lân", stat: [3, 4, 2, 3], pow: 1.12, run: 0.31, jump: 0.68, heavy: 1.02, good: "Nhảy cao nhất, giỏi đánh trên không", bad: "Với ngắn, sợ bị giữ xa",
    ult: { n: "LÂN VỜN MÂY", say: "Nhảy lên đầu từng người, giậm xuống ba lần", len: 45, k: 0.95 },
    moves: [
      hit(2, 2, 6, [0.1, 1.45, 0.4, 1.4], 8, 0.23, 0.31, [1, 0.42], { n: "Vuốt lân", p: "lCao" }),
      hit(4, 5, 7, [0, 1.35, 0.2, 1.5], 9, 0.28, 0.37, [1, 0.5], { n: "Húc đầu", p: "lHuc", dash: [3, 9, 0.42] }),
      hit(2, 5, 6, [-0.5, 1.0, 0.7, 2.5], 8, 0.29, 0.35, [0.25, 1], { n: "Bật nhảy húc", p: "lBat", rise: 0.62 }),
      hit(3, 6, 6, [-0.9, 1.0, -0.5, 0.9], 10, 0.29, 0.38, [0.65, 0.7], { n: "Giậm hai chân", p: "lDam", dive: 0.7 }),
      hit(4, 8, 7, [0.4, 2.2, 0.4, 1.5], 3, 0.1, 0.1, [1, 0.35], { n: "Phun lửa", p: "lLua", multi: 3, last: [0.26, 0.32], cd: 80 }),
    ] },
  quat: { name: "Quạt Lụa", stat: [2, 3, 4, 3], pow: 1.03, run: 0.29, jump: 0.6, heavy: 1, good: "Thổi văng, gạt trả đồ ném", bad: "Đòn nhẹ, khó hạ nhanh",
    ult: { n: "BÃO SEN HỒNG", say: "Cánh sen xoáy lên, thổi mọi người ra mép sàn", len: 42, k: 0.8 },
    moves: [
      hit(2, 2, 5, [0.1, 1.75, 0.4, 1.4], 6, 0.2, 0.27, [1, 0.42], { n: "Chém quạt", p: "qChem" }),
      hit(4, 1, 7, null, 5, 0.32, 0.24, [1, 0.3], { n: "Gió đẩy", p: "qDay", shoot: "gio" }),
      hit(2, 6, 7, [-1.1, 1.1, 0.4, 2.2], 7, 0.28, 0.34, [0.25, 1], { n: "Xoáy quạt", p: "qXoay", rise: 0.54, out: 1 }),
      hit(2, 6, 5, [-1.0, 1.1, -0.5, 0.9], 8, 0.25, 0.33, [0.8, 0.55], { n: "Lượn quạt", p: "qRoi", dive: 0.5, out: 1 }),
      hit(2, 5, 6, [0, 1.6, 0.1, 1.7], 8, 0.28, 0.36, [1, 0.5], { n: "Gạt trả đồ ném", p: "qGat", turn: 1, cd: 50 }),
    ] },
};
const KEYS_VO = Object.keys(SCHOOLS);

/* Vũ khí nhặt: use là số lần dùng. Đòn cầm vũ khí thay cho ĐÁNH. */
const WEAPONS = {
  dep: { name: "Dép tổ ong", use: 3, m: hit(3, 1, 5, null, 8, 0.26, 0.34, [0.9, 0.55], { p: "dDam", shoot: "dep2" }) },
  chao: { name: "Chảo gang", use: 5, guard: 1, m: hit(3, 2, 6, [0.1, 1.7, 0.4, 1.6], 10, 0.28, 0.36, [1, 0.45], { p: "cDap" }) },
  dieu: { name: "Điếu cày", use: 3, m: hit(4, 1, 7, null, 4, 0.12, 0.1, [1, 0.3], { p: "cNuoc", shoot: "khoi" }) },
  sau: { name: "Sầu riêng", use: 2, m: hit(4, 1, 7, null, 13, 0.34, 0.42, [0.7, 0.8], { p: "dDam", shoot: "sau" }) },
  ghe: { name: "Ghế nhựa", use: 4, m: hit(4, 3, 7, [0, 1.7, 0.3, 2.4], 11, 0.34, 0.42, [0.3, 1], { p: "cHat" }) },
  non: { name: "Nón lá", use: 4, float: 0.2, m: hit(2, 3, 5, [-0.2, 1.5, 0.5, 1.7], 7, 0.24, 0.3, [1, 0.5], { p: "qChem" }) },
  choi: { name: "Chổi rơm", use: 4, m: hit(4, 4, 7, [-2.0, 2.2, 0.2, 1.4], 8, 0.32, 0.36, [1, 0.4], { p: "gQuay", out: 1 }) },
};
const WKEYS = Object.keys(WEAPONS);
const ITEM = { first: 100, every: 170, max: 3, life: 340 };

/** Thứ bay: v vận tốc, up bay lên, g rơi, r bán kính trúng, life số nhịp, back: bay rồi quay về. */
const SHOTS = {
  bua: { v: 0.52, r: 0.42, life: 13, y: 0.95 },
  dep: { v: 0.6, r: 0.45, life: 11, y: 0.9, back: 1 },
  dep2: { v: 0.62, r: 0.5, life: 12, y: 0.9, back: 1 },
  lua: { v: 0.3, up: 0.2, g: 0.035, r: 0.38, life: 12, y: 0.9, n: 3, spread: 0.08 },
  gio: { v: 0.46, r: 0.62, life: 8, y: 0.85, pass: 1 },
  sau: { v: 0.42, up: 0.34, g: 0.05, r: 0.5, life: 60, y: 1.0, boom: 1.5 },
  gai: { v: 0.55, r: 0.35, life: 8, y: 0, d: 5, b: 0.18, k: 0.2 },
  mua: { v: 0, up: -0.42, g: 0, r: 0.42, life: 40, y: 0, d: 5, b: 0.2, k: 0.22 },
  khoi: { v: 0.18, r: 0, life: 6, y: 1.0, cloud: 1 },
};
const TRAP = { max: 2, r: 0.75, life: 500, arm: 12 };
const SMOKE = { r: 1.5, life: 70, d: 2, every: 12 };
const RAGE = { give: 0.62, take: 0.42, full: 100 };

/* Hạng riêng của võ đài */
const RANKS_VO = [["Phàm Nhân", 0], ["Tu Nhân", 200], ["Á Thần", 500], ["Thượng Thần", 900], ["Thần Vương", 1400]];
const rankOf = (pts) => { let i = 0; RANKS_VO.forEach(([, at], k) => { if ((pts || 0) >= at) i = k; }); return i; };
/** Điểm hạng theo thứ hạng trong trận. */
const PRIZE = { 2: [20, -10], 3: [25, 0, -12], 4: [30, 10, -8, -15] };
const PRIZE_TEAM = [22, -11];

export { ALONE, ARENAS, BACK, BODY, COUNT, DODGE, DROP, EDGE, FALL, G, HANG, HOLD, ITEM, KEYS_VO, LIVES, MAX_VO, MINUTES_VO, MIN_VO, MODES_VO, PICK, PRIZE, PRIZE_TEAM, RAGE, RANDOM_ARENA, RANKS_VO, SCHOOLS, SHOTS, SMOKE, TICK, TRAP, VO_DEFAULTS, WEAPONS, WKEYS, rankOf };
