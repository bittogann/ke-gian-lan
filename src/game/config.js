/* Hằng số và hàm nhỏ của luật chơi. Giao diện và máy chủ dùng chung, nên không được đụng tới window hay mạng. */

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
/** Game nào ít chỗ hơn thì ghi ở đây. */
const SEATS = { boom: 4, bit: 6, vo: 4 };
const seatsOf = (kind) => SEATS[kind] || MAX_PLAYERS;
const MAX_WORDS = 3; // từ khóa và tên chủ đề dài tối đa 3 từ, đếm theo dấu cách
const T = { reveal: 10, turn: 60, vote: 30, resolve: 8, comeback: 15 };
const GRACE_MS = 60000; // mất kết nối quá chừng này trong ván thì bị loại, ở phòng chờ thì nhường ghế
const HOST_GRACE_MS = 20000; // chủ phòng vắng quá chừng này thì người vào kế tiếp lên thay
const BUSY_MS = 150000; // chờ AI của chủ phòng tối đa chừng này
const WHITE = "Mũ Trắng"; // hiện thay cho từ khóa trên thẻ của người giữ vai Mũ Trắng
const MIN_WHITE = 5; // ít người hơn thì Mũ Trắng làm ván kết thúc quá nhanh
const CLOWN = "Kẻ Hề"; // cầm từ của Người Trung Thực, thắng khi bị bầu loại
const MIN_CLOWN = 7;
const MINUTES = [1, 2, 3, 5, 8];
const MAX_WAVES = 3; // số đợt gợi ý trước mỗi lần bỏ phiếu
const VOTE_SECONDS = [15, 30, 45, 60, 90];
const EMOTES = { laugh: "Cười", agree: "Đồng ý", doubt: "Nghi ngờ", shock: "Sốc", sleepy: "Buồn ngủ" };
const TALK_GAP = 1000; // chat phòng chờ: mỗi người cách nhau chừng này giữa hai tin
const ENTER_GAP = 60e3; // một người ra vào liên tục thì hiệu ứng vào phòng chỉ hiện một lần trong chừng này
const EMOTE_GAP = 1500; // mỗi người cách nhau ít nhất 1,5 giây giữa hai lần thả cảm xúc
/**
 * Những thứ thả được vào một người. did: câu "An ném Bình". Có price là phải mua bằng xu: một gói pack cái giá price xu. Không có price là miễn phí.
 * Đổi giá thì chỉ sửa ở đây.
 */
const TOSSES = {
  clap: { name: "Vỗ tay", did: "khen" },
  doubt: { name: "Nghi ngờ", did: "nghi" },
  tomato: { name: "Cà chua", did: "ném", pack: 5, price: 15 },
  egg: { name: "Trứng", did: "ném", pack: 5, price: 20 },
  water: { name: "Bóng nước", did: "ném", pack: 5, price: 20 },
  slipper: { name: "Dép", did: "ném", pack: 3, price: 18 },
  cake: { name: "Bánh kem", did: "úp bánh", pack: 2, price: 20 },
  heart: { name: "Thả tim", did: "thả tim", pack: 5, price: 20 },
  kiss: { name: "Hun", did: "hun", pack: 3, price: 18 },
};
const START_COINS = 30; // chỉ để hiện chữ; con số thật là mặc định của cột coins trong migrations/0007_xu.sql
const GIFT = { tomato: 5 }; // quà cho tài khoản mới
const HAVE_MAX = 99; // mỗi món giữ tối đa chừng này
/**
 * Xu nhận được sau mỗi ván: chơi trọn ván được play, thắng thêm win, mỗi ngày tối đa day.
 * Ván ngắn hơn minMs, hoặc cuối ván còn dưới people người, thì không có xu, để không ai mở ván giả kiếm xu.
 */
const COINS = { play: 10, win: 5, day: 150, minMs: 90e3, people: 3 };
const TOSS_GAP = 3000; // mỗi người cách nhau ít nhất 3 giây giữa hai lần thả
const TOSS_MAX = 6; // cả phòng thả tối đa chừng này trong một lượt TOSS_GAP, để đông người cũng không rối màn hình
/**
 * Lúc này người p có được thả vào người khác, hoặc bị thả, hay không. Chỉ những lúc ai cũng công khai: phòng chờ, tranh luận, tổng kết, và lúc xem đáp án của Họa Sĩ Tay Mơ (SHOW).
 * Không bao giờ thêm ban đêm của Ma Sói, vì ai đang rảnh tay sẽ lộ vai. Người đã bị loại không được thả, vì họ có thể đã biết đáp án.
 */
const tossable = (phase, p) => !!p && (phase === "LOBBY" || phase === "END_GAME" ? !!p.connected : (phase === "DISCUSSION" || phase === "SHOW") && !!p.inGame && !!p.isAlive);
const DEFAULTS = { cheats: 1, minutes: 3, voteSec: T.vote, waves: 2, open: true, white: true, clown: true };

const rnd = (n) => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
};
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const uid = (n = 16) => Array.from({ length: n }, () => "abcdefghijkmnpqrstuvwxyz23456789"[rnd(32)]).join("");
const newCode = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[rnd(32)]).join("");
const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
const NAME_WORDS = 3;
const NAME_MAX = 20;
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean);
const cleanName = (s) => words(s).slice(0, NAME_WORDS).join(" ").slice(0, NAME_MAX).trim();
const norm = (s) =>
  String(s || "").toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
const withWhite = (set, n) => !!set.white && n >= MIN_WHITE;
const withClown = (set, n) => !!set.clown && n >= MIN_CLOWN;
/** Số Kẻ Gian Lận tối đa cho n người. Trừ ghế của vai phụ; có Kẻ Hề thì chừa thêm một ghế để phe Trung Thực còn được sai một lần. */
const maxCheats = (n, set) => Math.max(1, Math.min(3, Math.floor((n - 1 - (withWhite(set, n) ? 1 : 0) - (withClown(set, n) ? 2 : 0)) / 2)));

const FACES = 12; // số nhân vật có sẵn
const faceIndex = (v) => Math.abs(parseInt(v, 10) || 0) % FACES;
/** Câu có nói thẳng từ khóa của chính người gửi không. Kẻ Gian Lận bị loại vẫn còn lượt đoán cuối nên chat riêng cũng cấm. */
const tellsWord = (text, word) => !!word && word !== WHITE && ` ${norm(text)} `.includes(` ${norm(word)} `);

function pairProblem(pair, used) {
  const a = norm(pair.civilianWord);
  const b = norm(pair.impostorWord);
  const inside = (x, y) => ` ${y} `.includes(` ${x} `);
  if (!a || !b || a === b || inside(a, b) || inside(b, a)) return "Hai từ vừa rồi trùng hoặc chứa nhau, hãy chọn cặp khác hẳn.";
  const near = (x, y) => x === y || (x.includes(" ") && inside(x, y)) || (y.includes(" ") && inside(y, x));
  const long = [pair.civilianWord, pair.impostorWord].filter((w) => w.trim().split(/\s+/).length > MAX_WORDS);
  if (a === norm(WHITE) || b === norm(WHITE)) return "Không dùng tên vai trò làm từ khóa. Hãy chọn cặp khác.";
  if (long.length) return `${JSON.stringify(long)} dài quá ${MAX_WORDS} từ. Hãy chọn cặp khác ngắn hơn.`;
  const t = norm(pair.topic);
  if (pair.topic.split(/\s+/).length > MAX_WORDS) return `Tên chủ đề "${pair.topic}" dài quá ${MAX_WORDS} từ. Hãy gọi thẳng tên loại sự vật, ngắn và cụ thể.`;
  if (inside(a, t) || inside(b, t)) return `Tên chủ đề "${pair.topic}" làm lộ từ khóa. Hãy đổi tên chủ đề hoặc đổi cặp từ.`;
  if (used.map(norm).filter(Boolean).some((u) => near(u, a) || near(u, b)))
    return `Cặp "${pair.civilianWord}" và "${pair.impostorWord}" đã chơi rồi, hãy chọn cặp khác hẳn.`;
  return "";
}


/** Tên và lời của danh hiệu cuối ván. */
const TITLES = {
  detective: { name: "Thám Tử", say: (n) => `Bầu trúng ${n} lần` },
  actor: { name: "Diễn Sâu", say: (n) => `Thoát ${n} lần bầu` },
  framed: { name: "Oan Ức", say: (n) => `Vô tội, ${n} phiếu` },
  lost: { name: "Lạc Hướng", say: (n) => `Bầu nhầm ${n} lần` },
};

export { TITLES, MIN_PLAYERS, MAX_PLAYERS, seatsOf, MAX_WORDS, T, GRACE_MS, HOST_GRACE_MS, BUSY_MS, WHITE, MIN_WHITE, CLOWN, MIN_CLOWN, MINUTES, MAX_WAVES, VOTE_SECONDS, EMOTES, EMOTE_GAP, ENTER_GAP, TALK_GAP, TOSSES, START_COINS, GIFT, HAVE_MAX, COINS, TOSS_GAP, TOSS_MAX, tossable, DEFAULTS, rnd, shuffle, uid, newCode, cleanCode, NAME_WORDS, NAME_MAX, words, cleanName, norm, withWhite, withClown, maxCheats, FACES, faceIndex, tellsWord, pairProblem };
