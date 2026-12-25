/*
 * Những thứ thả được vào một người: đồ ném, thả tim, hun, vỗ tay, nghi ngờ. Ở đây chỉ có hình và cách chúng cử động (CSS).
 * Nút chọn (TossRow) và lớp phát hoạt hình (TossLayer) nằm ở chung.jsx, luật ai được thả ở tossable() trong ../game/config.js.
 * Thêm một thứ mới: thêm tên vào TOSSES (config.js), hình vào ICON và cảnh vào SCENE ở đây, tiếng vào Sound.toss (chung.jsx).
 *
 * Chỉ đổi transform và opacity. Khung hình tĩnh (khi máy bật "giảm chuyển động") phải là hình đúng, nên cảnh không có animation vẫn đọc được.
 */
import React from "react";

const TOSS_CSS = `
.kgl .toss{animation:tout .35s 2.15s both}@keyframes tout{to{opacity:0}}
.kgl .toss .t-x{animation:tx .55s linear both}@keyframes tx{0%{transform:translate(var(--dx),var(--dy))}100%{transform:none}}
.kgl .toss .t-y{animation:ty .55s both}@keyframes ty{0%{transform:none;animation-timing-function:cubic-bezier(.2,.6,.4,1)}50%{transform:translateY(-70px);animation-timing-function:cubic-bezier(.6,0,.8,.4)}100%{transform:none}}
.kgl .toss .t-spin{animation:tspin .55s linear both}@keyframes tspin{0%{transform:rotate(-400deg) scale(1.5)}99%{opacity:1}100%{transform:none;opacity:0}}
.kgl .toss .t-splat{animation:tsplat .3s .53s both cubic-bezier(.3,1.7,.5,1);transform-origin:50% 48%}@keyframes tsplat{0%{opacity:0;transform:scale(.15) rotate(-20deg)}30%{opacity:1}}
.kgl .toss .t-drip{animation:tdrip 1.3s .85s both ease-in;transform-box:fill-box;transform-origin:50% 0}@keyframes tdrip{0%{transform:scaleY(.2)}}
.kgl .toss .t-bit{animation:tbit .5s .55s both ease-out}@keyframes tbit{0%{opacity:0;transform:translate(var(--bx),var(--by)) scale(.3)}25%{opacity:1}}
.kgl .toss .t-pop{animation:tpop .32s both cubic-bezier(.3,1.6,.5,1);transform-origin:50% 60%}@keyframes tpop{0%{opacity:0;transform:scale(.2)}40%{opacity:1}}
.kgl .toss .t-left,.kgl .toss .t-right{animation:tleft .34s .28s 5 ease-in-out;transform-origin:50px 104px}.kgl .toss .t-right{animation-name:tright}
@keyframes tleft{0%,100%{transform:none}45%{transform:rotate(-20deg) translateX(-7px)}}@keyframes tright{0%,100%{transform:none}45%{transform:rotate(20deg) translateX(7px)}}
.kgl .toss .t-ray{animation:tray .34s .28s 5 ease-out;transform-origin:50px 46px}@keyframes tray{0%{opacity:1;transform:scale(.8)}45%{opacity:0;transform:scale(1.25)}46%,90%{opacity:0;transform:scale(.7)}100%{opacity:1}}
.kgl .toss .t-lens{animation:tlens 1.9s .2s both ease-in-out;transform-origin:50% 50%}@keyframes tlens{0%{transform:translate(-14px,6px) rotate(-8deg)}30%{transform:translate(12px,-4px) rotate(7deg)}60%{transform:translate(-9px,-4px) rotate(-5deg)}100%{transform:none}}
.kgl .toss .t-eye{animation:teye 1.9s .2s both}@keyframes teye{0%{transform:translateX(-5px)}30%{transform:translateX(5px)}60%{transform:translateX(-5px)}100%{transform:none}}
.kgl .toss .t-ask{animation:task .35s var(--w) both cubic-bezier(.3,1.7,.5,1);transform-box:fill-box;transform-origin:50% 100%}@keyframes task{0%{opacity:0;transform:translateY(12px) scale(.2) rotate(-25deg)}}
.kgl .toss .t-hit{animation:thit .3s .53s both cubic-bezier(.3,1.7,.5,1);transform-origin:50% 50%}@keyframes thit{0%{opacity:0;transform:scale(.1) rotate(-40deg)}30%{opacity:1}}
.kgl .toss .t-slide{animation:tslide 1.5s .55s both cubic-bezier(.5,0,.8,.6)}@keyframes tslide{0%{transform:translateY(-14px) rotate(-14deg) scale(1.1)}12%,40%{transform:translateY(-14px) rotate(-14deg)}}
.kgl .toss .t-float{animation:tfloat 1.9s var(--w,0s) both ease-out;transform-box:fill-box;transform-origin:center}@keyframes tfloat{0%{opacity:0;transform:translateY(46px) scale(.2)}25%{opacity:1;transform:translateY(20px) scale(1.15)}}
.kgl .toss .t-beat{animation:tbeat .5s .3s 3 ease-in-out;transform-box:fill-box;transform-origin:center}@keyframes tbeat{40%{transform:scale(1.16)}}
.kgl .toss .t-smack{animation:tsmack .6s both;transform-origin:50% 50%}@keyframes tsmack{0%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.5)}15%{opacity:1}70%{transform:scale(1.25)}85%{opacity:1;transform:scale(.8)}100%{opacity:0;transform:scale(1.1)}}
.kgl .toss .t-name{animation:tname .25s var(--nw,.6s) both ease-out}@keyframes tname{0%{opacity:0;transform:translateY(6px)}}
`;
/** Máy bật "giảm chuyển động": đứng yên ở hình cuối, quả cà chua đang bay thì bỏ. */
const TOSS_STILL = ".kgl .toss.toss,.kgl .toss.toss *{animation:none!important}.kgl .toss .t-x,.kgl .toss .t-smack{display:none}";

const INK = { stroke: "#0B0B0F", strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" };
const Svg = ({ className = "", style, children }) => <svg viewBox="0 0 100 100" className={`overflow-visible ${className}`} style={style} aria-hidden="true">{children}</svg>;

const FRUIT = "M50 27 Q66 18 80 29 Q92 40 88 60 Q82 86 50 87 Q18 86 12 60 Q8 40 20 29 Q34 18 50 27 Z";
const Tomato = () => (<>
  <path d={FRUIT} fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round" />
  <path d={FRUIT} fill="#EF4444" />
  <path d="M80 29 Q92 40 88 60 Q82 86 50 87 Q74 76 78 54 Q80 40 73 26 Q77 26 80 29 Z" fill="#B91C1C" />
  <path d="M22 50 Q22 40 30 36" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
  <path d={FRUIT} fill="none" {...INK} />
  <path d="M50 27 Q38 20 25 28 Q33 33 38 32 Q35 38 37 46 Q45 40 49 34 Q56 42 66 44 Q65 36 60 32 Q68 32 75 25 Q62 19 54 25 L58 10 L49 11 Z" fill="#10B981" {...INK} strokeWidth="3.4" />
</>);

/** Bàn tay phải của hình, ngón chụm hướng lên; tay trái là hình lật ngược. */
const PALM = "M52 78 L51 32 Q51 25 56 25 Q61 25 61 31 L62 26 Q63 20 68 21 Q72 22 72 28 L73 27 Q75 23 79 24.500 Q83 26 82 32 L82 36 Q86 33 89 36 Q91 38 90 43 L86 68 Q84 78 76 84 L58 86 Z";
const Hand = ({ flip, sleeve }) => (
  <g transform={flip ? "translate(100 0) scale(-1 1)" : undefined}>
    <path d="M55 82 L79 78 L88 100 L60 106 Z" fill={sleeve} {...INK} />
    <path d={PALM} fill="#F7C9A3" />
    <path d="M82 36 Q86 33 89 36 Q91 38 90 43 L86 68 Q84 78 76 84 L66 85 Q78 74 80 58 Z" fill="#E3A67C" />
    <path d={PALM} fill="none" {...INK} />
    <path d="M61 31 V46 M72 28 V46 M82 34 L80 48" fill="none" {...INK} strokeWidth="3" />
  </g>
);
const Rays = ({ className }) => <g className={className} fill="none"><path d="M50 16 V2 M34 19 L25 7 M66 19 L75 7" stroke="#0B0B0F" strokeWidth="10" strokeLinecap="round" /><path d="M50 16 V2 M34 19 L25 7 M66 19 L75 7" stroke="#FFD84D" strokeWidth="5" strokeLinecap="round" /></g>;
const Clap = () => (<>
  <Rays className="t-ray" />
  <g className="t-left"><Hand flip sleeve="#0A56C2" /></g>
  <g className="t-right"><Hand sleeve="#4A90E2" /></g>
</>);

const Lens = () => (
  <g className="t-lens">
    <path d="M69 71 L87 90" stroke="#fff" strokeWidth="25" strokeLinecap="round" /><circle cx="46" cy="47" r="38" fill="#fff" />
    <path d="M69 71 L87 90" stroke="#0B0B0F" strokeWidth="17" strokeLinecap="round" /><path d="M72 74 L87 90" stroke="#0A56C2" strokeWidth="9" strokeLinecap="round" />
    <circle cx="46" cy="47" r="32" fill="#4A90E2" {...INK} /><circle cx="46" cy="47" r="24" fill="#DCEBFC" {...INK} strokeWidth="3.4" />
    <path d="M27 52 Q46 32 65 49 Q48 66 27 52 Z" fill="#fff" {...INK} strokeWidth="3.4" />
    <g className="t-eye"><circle cx="47" cy="50" r="7.500" fill="#0B0B0F" /><circle cx="49.500" cy="47.500" r="2.300" fill="#fff" /></g>
    <path d="M27 43 Q46 27 66 42" fill="none" {...INK} strokeWidth="6" />
  </g>
);
const Ask = ({ x, y, s, w }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><g className="t-ask" style={{ "--w": w }}>
    {[["#0B0B0F", 13], ["#FFD84D", 6.5]].map(([c, k]) => <path key={c} d="M-8 -20 Q-7 -30 2 -30 Q12 -29 11 -20 Q10 -14 2 -10 V-5 M2 5 V5.500" fill="none" stroke={c} strokeWidth={k} strokeLinecap="round" strokeLinejoin="round" />)}
  </g></g>
);

const SPLAT = "M50 14 Q57 13 60 22 Q66 12 74 16 Q80 20 74 29 Q88 24 92 33 Q94 42 82 45 Q95 50 91 60 Q86 68 76 62 Q80 76 70 79 Q62 80 59 71 Q55 84 46 82 Q38 79 40 69 Q30 80 21 74 Q15 67 25 60 Q9 62 7 52 Q7 43 20 44 Q8 36 14 27 Q21 20 31 28 Q29 15 38 13 Q46 13 45 22 Q46 15 50 14 Z";
const BITS = [[-4, 12, 5, 54, 38], [104, 20, 6, -54, 30], [106, 72, 4, -56, -22], [-6, 82, 6, 56, -32], [50, -6, 4, 0, 56]];
const Splat = () => (
  <Svg className="absolute inset-0 w-full h-full">
    {BITS.map(([x, y, r, bx, by]) => <g key={y} className="t-bit" style={{ "--bx": `${bx}px`, "--by": `${by}px` }}><circle cx={x} cy={y} r={r} fill="#EF4444" {...INK} strokeWidth="3" /></g>)}
    <g className="t-splat">
      <g fill="#EF4444" {...INK}><path className="t-drip" d="M27 62 H39 V92 Q33 101 27 92 Z" /><path className="t-drip" d="M62 64 H73 V102 Q67.500 110 62 102 Z" /></g>
      <path d={SPLAT} fill="#EF4444" {...INK} />
      <path d="M33 43 Q35 32 47 31 M57 60 Q68 58 69 49" fill="none" stroke="#FF9A9A" strokeWidth="5" strokeLinecap="round" />
      <g fill="#FFD84D" stroke="#0B0B0F" strokeWidth="2"><ellipse cx="49" cy="46" rx="3" ry="4.500" transform="rotate(20 49 46)" /><ellipse cx="38" cy="56" rx="3" ry="4.500" transform="rotate(-30 38 56)" /><ellipse cx="61" cy="38" rx="3" ry="4.500" transform="rotate(-15 61 38)" /></g>
    </g>
  </Svg>
);


/** Viền trắng phía sau một hình, cùng kiểu nhãn dán với nhân vật. */
const Back = ({ d }) => <path d={d} fill="#fff" stroke="#fff" strokeWidth="13" strokeLinejoin="round" />;
const EGG = "M50 10 Q74 14 82 54 Q86 88 50 90 Q14 88 18 54 Q26 14 50 10 Z";
const Egg = () => (<>
  <Back d={EGG} /><path d={EGG} fill="#FFF3DC" /><path d="M64 18 Q78 28 82 54 Q86 88 50 90 Q40 90 33 86 Q68 82 70 52 Q70 32 64 18 Z" fill="#E8CFA2" />
  <g fill="#D9A877"><circle cx="38" cy="42" r="3.500" /><circle cx="52" cy="58" r="3" /><circle cx="34" cy="64" r="2.500" /><circle cx="56" cy="34" r="2.500" /></g><path d={EGG} fill="none" {...INK} />
</>);
const DROP = "M48 20 Q86 28 88 58 Q86 90 50 91 Q14 90 12 58 Q14 28 48 20 Z";
const Balloon = () => (<>
  <Back d={`${DROP} M42 8 L58 8 L54 22 L46 22 Z`} /><path d={DROP} fill="#4A90E2" /><path d="M66 27 Q86 36 88 58 Q86 90 50 91 Q74 78 76 56 Q76 38 66 27 Z" fill="#0A56C2" />
  <path d="M26 54 Q28 40 40 35" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d={DROP} fill="none" {...INK} /><path d="M42 8 L58 8 L54 22 L46 22 Z" fill="#4A90E2" {...INK} />
</>);
const SOLE = "M36 8 Q58 4 64 26 Q67 40 63 54 Q62 66 66 76 Q66 94 48 94 Q30 94 29 76 Q30 64 26 50 Q20 16 36 8 Z";
const Slipper = () => (
  <g transform="rotate(24 50 50) translate(4 0)">
    <Back d={SOLE} /><path d={SOLE} transform="translate(5 3)" fill="#083F90" {...INK} /><path d={SOLE} fill="#DCEBFC" {...INK} />
    <path d="M46 24 Q26 32 27 56 M46 24 Q64 34 63 58" fill="none" stroke="#0B0B0F" strokeWidth="13" strokeLinecap="round" /><path d="M46 24 Q26 32 27 56 M46 24 Q64 34 63 58" fill="none" stroke="#4A90E2" strokeWidth="6.500" strokeLinecap="round" />
  </g>
);
const CAKE = "M12 50 Q12 34 28 36 Q34 24 48 30 Q62 22 70 35 Q88 34 88 50 L82 84 Q50 94 18 84 Z";
const CREAM = "M12 50 Q12 34 28 36 Q34 24 48 30 Q62 22 70 35 Q88 34 88 50 Q86 62 76 58 Q70 70 60 60 Q50 72 40 60 Q30 70 24 58 Q13 61 12 50 Z";
const Cake = () => (<>
  <Back d={CAKE} /><path d={CAKE} fill="#C98A4B" {...INK} /><path d="M34 68 L36 86 M50 71 V89 M66 68 L64 86" fill="none" stroke="#0B0B0F" strokeWidth="3" strokeLinecap="round" />
  <path d={CREAM} fill="#FFE3EC" {...INK} /><path d="M52 14 Q60 4 70 8" fill="none" {...INK} strokeWidth="3.4" /><circle cx="50" cy="22" r="10" fill="#EF4444" {...INK} /><path d="M45 20 Q46 16 50 16" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
</>);
const HEART = "M50 88 Q8 60 10 36 Q14 14 34 16 Q46 18 50 30 Q54 18 66 16 Q86 14 90 36 Q92 60 50 88 Z";
const Heart = () => (<><Back d={HEART} /><path d={HEART} fill="#EF4444" /><path d="M76 18 Q90 22 90 38 Q91 60 50 88 Q78 60 79 38 Q80 26 76 18 Z" fill="#B91C1C" /><path d="M22 42 Q22 28 34 28" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><path d={HEART} fill="none" {...INK} /></>);
const LIPS = "M6 50 Q22 26 38 26 Q46 26 50 32 Q54 26 62 26 Q78 26 94 50 Q78 78 50 78 Q22 78 6 50 Z";
const Lips = ({ flat }) => (<>
  {!flat && <Back d={LIPS} />}<path d={LIPS} fill={flat ? "#EF4444" : "#E11D48"} {...INK} /><path d="M22 50 Q38 42 50 47 Q62 42 78 50 Q62 60 50 58 Q38 60 22 50 Z" fill={flat ? "#FFD3DC" : "#7A1620"} {...INK} strokeWidth="3.4" />
  <path d="M30 68 Q40 72 50 72" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
</>);
const At = ({ x, y, s, w, cls = "t-float", children }) => <g transform={`translate(${x} ${y}) scale(${s}) translate(-50 -50)`}><g className={cls} style={{ "--w": w }}>{children}</g></g>;

/** Vết vỡ sau khi trúng, đổi màu theo từng món. mid: thứ nằm giữa vết. */
const Mess = ({ fill, shine, mid }) => (
  <Svg className="absolute inset-0 w-full h-full">
    {BITS.map(([x, y, r, bx, by]) => <g key={y} className="t-bit" style={{ "--bx": `${bx}px`, "--by": `${by}px` }}><circle cx={x} cy={y} r={r} fill={fill} {...INK} strokeWidth="3" /></g>)}
    <g className="t-splat">
      <g fill={fill} {...INK}><path className="t-drip" d="M27 62 H39 V92 Q33 101 27 92 Z" /><path className="t-drip" d="M62 64 H73 V102 Q67.500 110 62 102 Z" /></g>
      <path d={SPLAT} fill={fill} {...INK} /><path d="M33 43 Q35 32 47 31 M57 60 Q68 58 69 49" fill="none" stroke={shine} strokeWidth="5" strokeLinecap="round" />{mid}
    </g>
  </Svg>
);
/** Một món bay từ người ném tới rồi biến mất lúc chạm mặt. */
const Fly = ({ dx, dy, children }) => <div className="t-x absolute inset-[18%]" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` }}><div className="t-y"><Svg className="t-spin block w-full">{children}</Svg></div></div>;
const STAR = "M50 -2 L60 24 L84 8 L76 34 L104 38 L80 54 L98 78 L70 72 L66 100 L50 78 L34 100 L30 72 L2 78 L20 54 L-4 38 L24 34 L16 8 L40 24 Z";

const ICON = {
  egg: <Egg />, water: <Balloon />, slipper: <Slipper />, cake: <Cake />, heart: <Heart />, kiss: <Lips />,  tomato: <Tomato />, clap: <g transform="translate(6 8) scale(.88)"><Clap /></g>, doubt: <Lens /> };
/** Hình trên nút chọn: đứng yên. */
const TossIcon = ({ k, className }) => <Svg className={className}>{ICON[k]}</Svg>;

/** Cảnh diễn ra ngay trên mặt người bị thả. dx, dy: món đó bay tới từ đâu. Mọi món ném chạm mặt ở 0,55 giây. */
const SCENE = {
  tomato: ({ dx, dy }) => (<>
    <Splat />
    <div className="t-x absolute inset-[22%]" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` }}><div className="t-y"><Svg className="t-spin block w-full"><Tomato /></Svg></div></div>
  </>),
  egg: (p) => (<><Mess fill="#fff" shine="#DCEBFC" mid={<><circle cx="51" cy="46" r="15" fill="#FFC93C" {...INK} /><path d="M43 43 Q45 37 51 37" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>} /><Fly {...p}><Egg /></Fly></>),
  water: (p) => (<><Mess fill="#4A90E2" shine="#DCEBFC" /><Fly {...p}><Balloon /></Fly></>),
  cake: (p) => (<><Mess fill="#FFE3EC" shine="#fff" mid={<><circle cx="51" cy="45" r="9" fill="#EF4444" {...INK} /><path d="M52 36 Q56 24 66 24" fill="none" {...INK} strokeWidth="3.4" /></>} /><Fly {...p}><Cake /></Fly></>),
  slipper: (p) => (<>
    <Svg className="absolute inset-0 w-full h-full"><g className="t-hit"><path d={STAR} fill="#FFD84D" {...INK} /></g><g className="t-hit"><g className="t-slide"><g transform="translate(14 14) scale(.72)"><Slipper /></g></g></g></Svg>
    <Fly {...p}><Slipper /></Fly>
  </>),
  heart: () => (
    <Svg className="absolute inset-0 w-full h-full">
      <At x={50} y={50} s={0.72} w="0s"><g className="t-beat"><Heart /></g></At>
      <At x={8} y={18} s={0.34} w=".25s"><Heart /></At><At x={94} y={26} s={0.4} w=".4s"><Heart /></At><At x={62} y={-10} s={0.28} w=".6s"><Heart /></At>
    </Svg>
  ),
  kiss: ({ dx, dy }) => (<>
    <Svg className="absolute inset-0 w-full h-full"><g className="t-splat"><g transform="rotate(-14 50 50) translate(15 18) scale(.7)"><Lips flat /></g></g><At x={92} y={12} s={0.32} w=".7s"><Heart /></At><At x={8} y={20} s={0.26} w=".9s"><Heart /></At></Svg>
    <div className="t-smack absolute inset-0" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` }}><Svg className="w-full h-full"><Lips /></Svg></div>
  </>),
  clap: () => <Svg className="t-pop absolute inset-0 w-full h-full"><Clap /></Svg>,
  doubt: () => <Svg className="t-pop absolute inset-0 w-full h-full"><Lens /><Ask x={90} y={22} s={0.95} w=".45s" /><Ask x={6} y={24} s={0.7} w=".75s" /></Svg>,
};

/** Đồng xu, vẽ cùng nét. size và className giống các biểu tượng khác. */
const Coin = ({ size = 20, className = "" }) => (
  <svg viewBox="0 0 48 48" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden="true">
    <circle cx="24" cy="24" r="23" fill="#fff" /><circle cx="24" cy="24" r="18.500" fill="#F2C230" stroke="#0B0B0F" strokeWidth="3.400" /><path d="M31 9 A17 17 0 0 1 31 39 Q38 24 31 9 Z" fill="#C98A12" />
    <path d="M24 13.500 L27 20.500 L34.500 21 L29 26 L30.500 33.500 L24 29.500 L17.500 33.500 L19 26 L13.500 21 L21 20.500 Z" fill="#fff" stroke="#0B0B0F" strokeWidth="2.200" strokeLinejoin="round" />
  </svg>
);

export { Coin, TOSS_CSS, TOSS_STILL, TossIcon, SCENE };
