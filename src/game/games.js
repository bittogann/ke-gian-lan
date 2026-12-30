/* Các game của phòng. Thêm game mới: viết một lớp kế thừa Table (table.js) rồi ghi tên vào đây. */
import { GameEngine } from "./engine.js";
import { WolfEngine } from "./wolf.js";
import { DrawEngine } from "./draw.js";
import { BoomEngine } from "./boom.js";
import { BitEngine } from "./bit.js";
import { VoEngine } from "./vo.js";

const GAMES = { spy: GameEngine, wolf: WolfEngine, draw: DrawEngine, boom: BoomEngine, bit: BitEngine, vo: VoEngine };
/** Phòng mở từ trước khi có nhiều game thì không ghi tên game: đó là Gián Điệp. */
const gameOf = (name) => (typeof name === "string" && Object.hasOwn(GAMES, name) ? name : "spy");

/** Mở bàn mới (saved = null) hoặc dựng lại từ save(). */
const openGame = (name, saved, code) => new GAMES[gameOf(name)](saved, code);

/** Đổi game ngay trong phòng chờ: giữ người, chủ phòng, điểm. Cài đặt của game cũ được cất lại để lần sau dùng tiếp. */
function swapGame(old, name) {
  const { g } = old;
  const shelf = { ...g.shelf, [old.kind]: g.settings };
  return openGame(name, { schema: 0, g: { ...g, shelf, settings: { ...shelf[gameOf(name)], open: g.settings.open } } }, g.code);
}

export { gameOf, openGame, swapGame };
