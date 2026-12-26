/*
 * Hình đồ trang trí: mũ, kính, khung, và cảnh khi vào phòng. Tên và giá ở DECOR trong ../game/trang-tri.js.
 * Face trong chung.jsx ghép các món này lên nhân vật hoặc ảnh. Thêm món mới: vẽ vào HAT, GLASS, FRAME hoặc ENTER với đúng tên bên DECOR.
 *
 * Mũ và kính vẽ theo hệ toạ độ của khuôn mặt trong Bust: mặt nằm từ x 28 tới 73, y 22 tới 80; hai mắt ở (38, 50) và (56, 49).
 */
import React from "react";

const INK = { stroke: "#0B0B0F", strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" };
/** Viền trắng phía sau, cùng kiểu nhãn dán với nhân vật. */
const White = ({ d }) => <path d={d} fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round" />;
const star = (x, y, r, turn = -90) => `M${Array.from({ length: 10 }, (_, i) => { const a = ((turn + i * 36) * Math.PI) / 180; const k = i % 2 ? r * 0.48 : r; return `${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`; }).join(" L")} Z`;

/* ───────── Mũ. cover: mũ trùm hết tóc nên phần đầu phía trên vành được cắt đi. ───────── */
const CONE = "M31 27 L53 -13 L72 25 Q52 33 31 27 Z";
const LEAF = "M0 35 Q26 14 49 -9 Q74 13 101 32 Q50 49 0 35 Z";
const EARS = "M22 30 Q17 8 21 -6 Q35 0 44 12 Q51 10 58 12 Q66 -1 80 -7 Q84 8 80 30 Q51 7 22 30 Z";
const BRIM = "M2 25 Q12 34 28 29 Q50 23 74 28 Q90 32 99 22 Q98 42 74 41 Q50 36 27 42 Q4 43 2 25 Z";
const COW = "M26 32 Q24 -4 40 -5 Q46 -5 51 1 Q56 -6 63 -5 Q77 -3 76 31 Q50 25 26 32 Z";
const WITCH = "M28 30 Q36 8 42 -4 Q48 -13 68 -9 L62 -2 Q70 14 76 28 Q52 38 28 30 Z";
const WBRIM = "M-1 32 Q20 24 50 27 Q82 24 101 29 Q84 46 50 44 Q14 46 -1 32 Z";
const CROWN = "M25 29 L18 2 L35 13 L49 -9 L63 12 L82 0 L77 28 Q51 37 25 29 Z";
const HAT = {
  "mu-sinh-nhat": { art: (<>
    <White d={CONE} /><circle cx="53" cy="-11" r="10" fill="#fff" />
    <path d={CONE} fill="#4A90E2" /><path d="M41 9 L61 4 L65 12 L36 19 Z M57 -4 L48 -4 L45 2 L60 -1 Z" fill="#FFD84D" /><path d="M33 24 L68 17 L72 25 Q52 33 31 27 Z" fill="#EF4444" /><path d={CONE} fill="none" {...INK} />
    <circle cx="53" cy="-11" r="6.500" fill="#EF4444" {...INK} /></>) },
  "non-la": { cover: true, art: (<>
    <White d={LEAF} /><path d={LEAF} fill="#F3DFA8" /><path d="M49 -9 Q74 13 101 32 Q84 39 66 41 Q66 14 49 -9 Z" fill="#D9BC74" />
    <path d="M36 4 Q50 9 63 3 M24 14 Q50 22 76 13 M12 24 Q50 36 89 23" fill="none" stroke="#B08B45" strokeWidth="2" strokeLinecap="round" /><path d={LEAF} fill="none" {...INK} /></>) },
  "tai-meo": { art: (<>
    <White d={EARS} /><path d={EARS} fill="#2A3346" {...INK} /><path d="M26 8 Q25 1 26 0 Q32 3 36 9 Q30 13 27 18 Z M65 8 Q70 2 75 0 Q77 8 75 17 Q71 12 65 8 Z" fill="#F7A1B5" {...INK} strokeWidth="1.8" /></>) },
  "mu-cao-boi": { cover: true, art: (<>
    <White d={COW} /><White d={BRIM} /><path d={COW} fill="#B9713F" {...INK} /><path d="M66 -4 Q77 0 76 31 L62 28 Q70 12 66 -4 Z" fill="#955629" /><path d="M26 21 Q50 14 76 20 L76 29 Q50 23 26 30 Z" fill="#EF4444" {...INK} strokeWidth="2" /><path d={COW} fill="none" {...INK} />
    <path d={BRIM} fill="#B9713F" {...INK} /><path d={star(51, 20, 6)} fill="#FFD84D" {...INK} strokeWidth="1.8" /></>) },
  "mu-phu-thuy": { cover: true, art: (<>
    <White d={WITCH} /><White d={WBRIM} /><path d={WITCH} fill="#6D3FB5" /><path d="M60 -9 L68 -9 L62 -2 Q70 14 76 28 L62 32 Q62 10 52 -8 Z" fill="#4C2A86" /><path d="M31 23 Q50 30 73 21 L76 29 Q52 38 28 31 Z" fill="#F59E0B" {...INK} strokeWidth="2" /><path d={WITCH} fill="none" {...INK} />
    <path d={WBRIM} fill="#6D3FB5" {...INK} /><rect x="44" y="21" width="13" height="11" rx="2" fill="#FFD84D" {...INK} strokeWidth="2.2" /><path d="M36 40 Q50 42 70 40" fill="none" stroke="#A97BEA" strokeWidth="2.4" strokeLinecap="round" /></>) },
  "vuong-mien": { art: (<>
    <White d={CROWN} /><path d={CROWN} fill="#F2C230" /><path d="M63 12 L82 0 L77 28 Q71 31 64 32 Z" fill="#C98A12" /><path d={CROWN} fill="none" {...INK} /><path d="M26 22 Q51 30 78 21" fill="none" {...INK} strokeWidth="2" />
    <circle cx="50" cy="15" r="5" fill="#EF4444" {...INK} strokeWidth="2" /><circle cx="33" cy="18" r="3" fill="#4A90E2" {...INK} strokeWidth="1.8" /><circle cx="67" cy="17" r="3" fill="#4A90E2" {...INK} strokeWidth="1.8" />
    {[[18, 2], [49, -9], [82, 0]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.600" fill="#fff" {...INK} strokeWidth="2" />)}</>) },
};

/* ───────── Kính. Gọng bên phải chạy tới tai. ───────── */
const heart = (x, y, s) => `M${x} ${y + 9 * s} Q${x - 13 * s} ${y + 1 * s} ${x - 10 * s} ${y - 6 * s} Q${x - 5 * s} ${y - 11 * s} ${x} ${y - 4 * s} Q${x + 5 * s} ${y - 11 * s} ${x + 10 * s} ${y - 6 * s} Q${x + 13 * s} ${y + 1 * s} ${x} ${y + 9 * s} Z`;
const ARM = <path d="M64 47 L73 50" fill="none" {...INK} strokeWidth="3.4" />;
const GLASS = {
  "kinh-ram": <>{ARM}<path d="M26.500 44 L47 43 Q48 57 38 58.500 Q28 58 26.500 44 Z M49 43 L68 42 Q68 56 59 57.500 Q49 57 49 43 Z" fill="#151A26" {...INK} /><path d="M46 45 H50" {...INK} strokeWidth="3" /><path d="M31 47 L36 47 M53 46 L58 46" stroke="#8FC1F5" strokeWidth="2.6" strokeLinecap="round" /></>,
  "kinh-3d": <>{ARM}<path d="M25 41 L69 39.500 L69 58 L52 58 L48 53 L44 59 L26 59 Z" fill="#fff" {...INK} /><path d="M29.500 45.500 H43 V54.500 H29.500 Z" fill="#EF4444" {...INK} strokeWidth="1.8" /><path d="M52 44.500 H65 V53.500 H52 Z" fill="#22B8F0" {...INK} strokeWidth="1.8" /></>,
  "kinh-tim": <>{ARM}<path d={heart(37.500, 50, 1.08)} fill="#FF5C8A" {...INK} /><path d={heart(57.500, 49, 1.02)} fill="#FF5C8A" {...INK} /><path d="M32 46 L35 46 M52.500 45 L55 45" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></>,
  "kinh-sao": <>{ARM}<path d={star(37, 51, 13.500, -94)} fill="#FFC93C" {...INK} /><path d={star(58, 50, 12.500, -86)} fill="#FFC93C" {...INK} /><path d={star(37, 51, 6, -94)} fill="#0B0B0F" /><path d={star(58, 50, 5.600, -86)} fill="#0B0B0F" /></>,
  "mat-na": <path fillRule="evenodd" d="M22 40 Q34 36 47 42 Q58 35 74 37 Q77 50 66 59 Q55 62 48 55 Q40 63 30 60 Q22 54 22 40 Z M30 50 Q38 40 46 50 Q38 58 30 50 Z M49 49 Q57 40 65 48 Q57 57 49 49 Z" fill="#7A2E8E" {...INK} />,
  "kinh-pixel": <path d="M23 43 H74 V47 H70 V51 H66 V55 H54 V51 H50 V47 H47 V51 H43 V55 H31 V51 H27 V47 H23 Z" fill="#0B0B0F" stroke="#fff" strokeWidth="1.6" />,
};
const Pixels = <path d="M31 47 h4 v4 h-4 Z M35 51 h4 v3 h-4 Z M54 47 h4 v4 h-4 Z M58 51 h4 v3 h-4 Z" fill="#fff" />;
const Glasses = ({ k }) => <g data-worn={k}>{GLASS[k]}{k === "kinh-pixel" && Pixels}</g>;

/* ───────── Khung: viền quanh ô vuông bo tròn từ (9, 7) tới (91, 89). bg: màu nền phía sau nhân vật vẽ sẵn. ───────── */
const Ring = ({ c, w = 7, inner }) => (<g fill="none"><rect x="9" y="7" width="82" height="82" rx="24" stroke="#fff" strokeWidth={w + 9} /><rect x="9" y="7" width="82" height="82" rx="24" stroke="#0B0B0F" strokeWidth={w + 4.600} /><rect x="9" y="7" width="82" height="82" rx="24" stroke={c} strokeWidth={w} />{inner && <rect x="9" y="7" width="82" height="82" rx="24" stroke={inner} strokeWidth="1.800" />}</g>);
const Flower = ({ x, y, s = 1, c }) => <g transform={`translate(${x} ${y}) scale(${s})`}>{[0, 72, 144, 216, 288].map((r) => <circle key={r} cx="0" cy="-6" r="4.800" transform={`rotate(${r})`} fill={c} {...INK} strokeWidth="1.8" />)}<circle r="3.600" fill="#FFD84D" {...INK} strokeWidth="1.6" /></g>;
const FLAME = "M4 60 Q-3 48 5 36 Q6 44 11 46 Q8 30 17 20 Q18 40 15 58 Q14 76 28 81 Q50 86 72 81 Q86 76 85 58 Q82 40 83 18 Q92 29 89 46 Q94 43 95 34 Q103 48 96 61 Q100 62 100 56 Q104 78 88 90 Q70 101 50 99 Q28 101 11 90 Q-4 78 0 55 Q0 60 4 60 Z";
const FRAME = {
  "khung-go": { bg: "#F7E3C0", art: <><Ring c="#B9713F" w={8} inner="#7C4A2D" />{[[17, 15], [83, 15], [17, 81], [83, 81]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.400" fill="#FFD84D" {...INK} strokeWidth="1.8" />)}</> },
  "khung-hoa": { bg: "#DFF5E6", art: <><Ring c="#10B981" w={5} /><Flower x={13} y={74} c="#FF8FB1" s={1.15} /><Flower x={26} y={87} c="#fff" s={0.85} /><Flower x={88} y={24} c="#FF8FB1" s={1.05} /><Flower x={77} y={11} c="#fff" s={0.8} /><Flower x={87} y={79} c="#8FC1F5" s={0.95} /></> },
  "khung-sao": { bg: "#2B3A8C", art: <><Ring c="#141C4A" w={8} />{[[14, 78, 9], [86, 18, 9], [84, 80, 6], [27, 88, 5], [90, 48, 4.500], [10, 42, 4.500], [68, 7, 5]].map(([x, y, r]) => <path key={x} d={star(x, y, r)} fill="#FFD84D" {...INK} strokeWidth="1.8" />)}</> },
  "khung-bang": { bg: "#E4F6FF", art: <><Ring c="#7FD4F7" w={8} inner="#DDF5FF" /><g fill="#BDEBFF" {...INK} strokeWidth="2.2"><path d="M12 82 Q30 92 88 82 L84 91 L79 88 L73 101 L66 90 L58 97 L51 91 L42 103 L35 91 L27 98 L21 89 L15 92 Z" /><path d="M2 26 L11 6 L30 3 L17 14 Z M98 26 L90 6 L71 3 L84 14 Z" /></g></> },
  "khung-lua": { bg: "#FFE2B0", art: <><Ring c="#F59E0B" w={5} /><path d={FLAME} fill="#EF4444" {...INK} /><path d="M9 66 Q14 86 32 89 Q50 92 68 89 Q86 86 91 66 Q93 80 80 90 Q50 100 21 90 Q7 80 9 66 Z" fill="#FFC93C" /></> },
  "khung-vang": { bg: "#143B82", art: <><Ring c="#F2C230" w={9} inner="#FFF1B8" /><g {...INK} strokeWidth="2.2"><path d="M34 88 Q50 80 66 88 L60 98 Q50 92 40 98 Z" fill="#F2C230" /><path d="M50 82 L58 89 L50 99 L42 89 Z" fill="#EF4444" /><circle cx="16" cy="14" r="5" fill="#F2C230" /><circle cx="84" cy="14" r="5" fill="#F2C230" /><circle cx="16" cy="82" r="5" fill="#F2C230" /><circle cx="84" cy="82" r="5" fill="#F2C230" /></g></> },
};

/* ───────── Vào phòng: cảnh diễn 2,6 giây quanh mặt người vừa vào. Chỉ đổi transform và opacity. ───────── */
const VAO_CSS = `
.kgl .vao{animation:vaoout .35s 2.3s both}@keyframes vaoout{to{opacity:0}}.kgl .vao.stay,.kgl .vao.still *{animation:none}
.kgl .vao .v-in{animation:vin .5s var(--w,.1s) both cubic-bezier(.3,1.6,.5,1)}@keyframes vin{0%{opacity:0;transform:scale(.2)}40%{opacity:1}}
.kgl .vao .v-bit{animation:vbit 1.5s .3s both cubic-bezier(.15,.7,.4,1)}@keyframes vbit{0%{opacity:0;transform:translate(var(--fx),var(--fy)) rotate(0) scale(.3)}10%{opacity:1}}
.kgl .vao .v-puff{animation:vpuff 1.1s var(--w) both ease-out;transform-box:fill-box;transform-origin:center}@keyframes vpuff{0%{opacity:0;transform:translate(var(--fx),var(--fy)) scale(.2)}25%{opacity:1;transform:translate(var(--fx),var(--fy)) scale(1.5)}}
.kgl .vao .v-bolt{animation:vbolt .9s var(--w) both}@keyframes vbolt{0%{opacity:0;transform:translateY(-60px)}12%{opacity:1;transform:none}24%{opacity:.1}36%{opacity:1}48%{opacity:.2}60%{opacity:1}}
.kgl .vao .v-shake{animation:vshake .35s .35s both}@keyframes vshake{20%{transform:translate(-5px,3px)}40%{transform:translate(5px,-3px)}60%{transform:translate(-3px,-2px)}80%{transform:translate(2px,2px)}}
.kgl .vao .v-roll{animation:vroll .6s both cubic-bezier(.3,0,.3,1);transform-box:fill-box;transform-origin:50% 0}@keyframes vroll{0%{transform:scaleY(0)}}
.kgl .vao .v-beam{animation:vbeam 1.6s .4s both ease-in-out;transform-box:fill-box;transform-origin:50% 0}@keyframes vbeam{0%{opacity:0;transform:rotate(var(--r))}30%{opacity:.8}}
`;
/** Máy bật "giảm chuyển động": đứng yên ở hình cuối. */
const VAO_STILL = ".kgl .vao.vao,.kgl .vao.vao *{animation:none!important}";
const COLORS = ["#EF4444", "#FFD84D", "#10B981", "#4A90E2", "#FF8FB1", "#fff"];
const Layer = ({ children }) => <svg viewBox="0 0 300 260" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">{children}</svg>;
const Puff = ({ x, y, r, w }) => <g className="v-puff" style={{ "--w": w, "--fx": `${150 - x}px`, "--fy": `${120 - y}px` }}><path d={`M${x - r} ${y + r * 0.5} Q${x - r * 1.5} ${y - r * 0.3} ${x - r * 0.7} ${y - r * 0.5} Q${x - r * 0.4} ${y - r * 1.3} ${x + r * 0.3} ${y - r * 0.8} Q${x + r * 1.2} ${y - r * 1} ${x + r} ${y - r * 0.1} Q${x + r * 1.6} ${y + r * 0.6} ${x + r * 0.7} ${y + r * 0.7} Q${x} ${y + r * 1.2} ${x - r} ${y + r * 0.5} Z`} fill="#DDE6F2" {...INK} strokeWidth="4" /></g>;
const BOLT = "M36 0 L4 66 L28 62 L10 128 L66 46 L40 50 L62 0 Z";
/** back: phía sau khuôn mặt, front: phía trước. */
const ENTER = {
  "vao-phao-giay": {
    back: <Layer><g className="v-in"><path d={star(150, 118, 120, -80)} fill="#FFD84D" {...INK} strokeWidth="4" /></g></Layer>,
    front: <Layer>{Array.from({ length: 26 }, (_, i) => { const a = i * 2.4; const r = 96 + ((i * 37) % 58); const x = 150 + r * Math.cos(a); const y = 112 + r * 0.8 * Math.sin(a); return <g key={i} className="v-bit" style={{ "--fx": `${150 - x}px`, "--fy": `${140 - y}px` }}>{i % 3 ? <rect x={x - 7} y={y - 4} width="14" height="8" rx="1.500" transform={`rotate(${i * 47} ${x} ${y})`} fill={COLORS[i % 6]} {...INK} strokeWidth="2.4" /> : <circle cx={x} cy={y} r="5.500" fill={COLORS[i % 6]} {...INK} strokeWidth="2.4" />}</g>; })}</Layer>,
  },
  "vao-khoi": {
    back: <Layer><Puff x={78} y={70} r={36} w="0s" /><Puff x={224} y={66} r={38} w=".06s" /><Puff x={150} y={34} r={34} w=".1s" /></Layer>,
    front: <Layer><Puff x={56} y={150} r={34} w=".04s" /><Puff x={246} y={148} r={34} w="0s" /><Puff x={98} y={194} r={28} w=".1s" /><Puff x={204} y={194} r={28} w=".08s" />
      <g className="v-in" style={{ "--w": ".5s" }}><path d="M256 64 L266 82 L286 90 L267 99 L258 118 L249 99 L230 90 L248 82 Z" fill="#94A3B8" {...INK} strokeWidth="3.4" /><circle cx="258" cy="90" r="5" fill="#0B0B0F" /></g></Layer>,
  },
  "vao-set": {
    back: <Layer><g className="v-in"><path d={star(150, 116, 112, -72)} fill="#4A90E2" {...INK} strokeWidth="4" /><path d={star(150, 116, 88, -54)} fill="#DCEBFC" /></g></Layer>,
    front: <Layer>{[[8, 8, -10, 0.05], [218, 2, 12, 0.18]].map(([x, y, r, w]) => <g key={x} className="v-bolt" style={{ "--w": `${w}s` }}><g transform={`translate(${x} ${y}) rotate(${r} 36 64) scale(1.12)`}><path d={BOLT} fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round" /><path d={BOLT} fill="#FFD84D" {...INK} strokeWidth="4" /></g></g>)}</Layer>,
    shake: true,
  },
  "vao-tham-do": {
    back: <Layer>
      <path className="v-beam" style={{ "--r": "-24deg" }} d="M40 -20 L64 -20 L176 190 L86 190 Z" fill="#FFF1B8" opacity=".55" /><path className="v-beam" style={{ "--r": "24deg" }} d="M236 -20 L260 -20 L214 190 L124 190 Z" fill="#FFF1B8" opacity=".55" />
      <g className="v-roll"><path d="M112 60 L188 60 L262 232 L38 232 Z" fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round" /><path d="M112 60 L188 60 L262 232 L38 232 Z" fill="#C81E2C" {...INK} strokeWidth="4" /><path d="M122 62 L58 230 M178 62 L242 230" fill="none" stroke="#F2C230" strokeWidth="6" /></g></Layer>,
    front: <Layer>{[[34, 176], [266, 176]].map(([x, y]) => <g key={x} className="v-in" style={{ "--w": ".45s" }}><path d={`M${x - 5} ${y} V${y + 54} M${x + 5} ${y} V${y + 54}`} {...INK} strokeWidth="3" /><rect x={x - 5} y={y} width="10" height="54" fill="#F2C230" {...INK} strokeWidth="3.4" /><rect x={x - 15} y={y + 50} width="30" height="10" rx="4" fill="#F2C230" {...INK} strokeWidth="3.4" /><circle cx={x} cy={y - 4} r="10" fill="#F2C230" {...INK} strokeWidth="3.4" /></g>)}{[[62, 44, 13], [240, 36, 15], [262, 100, 9], [36, 104, 9]].map(([x, y, r]) => <g key={x} className="v-in" style={{ "--w": ".6s" }}><path d={star(x, y, r)} fill="#FFD84D" {...INK} strokeWidth="3" /></g>)}</Layer>,
  },
};
/** Cảnh vào phòng, tỉ lệ khung 300 x 260. children: khuôn mặt. stay: đứng lại ở hình cuối, dùng trong cửa hàng. */
const EnterScene = ({ k, stay, className = "", children }) => {
  const { back, front, shake } = ENTER[k];
  return <div className={`vao ${stay ? "stay" : ""} relative ${className}`} style={{ aspectRatio: "300 / 260" }} data-enter={k}>{back}<div className={`absolute left-[27%] top-[16%] w-[46%] ${shake ? "v-shake" : ""}`}><div className="v-in">{children}</div></div>{front}</div>;
};

export { ENTER, EnterScene, FRAME, Glasses, HAT, VAO_CSS, VAO_STILL };
