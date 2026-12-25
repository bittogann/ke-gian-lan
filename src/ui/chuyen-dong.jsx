/*
 * Mọi chuyển động của Ma Sói, chỉ dùng CSS. Hình tĩnh nằm ở vai.jsx, ở đây chỉ có cách chúng cử động.
 *
 * Ba điều phải giữ khi thêm chuyển động:
 *  - Ban đêm, màn hình chọn người của mọi vai đứng yên như nhau. Không cho hình, nhịp hay tiếng nào chỉ một vai mới có.
 *  - Không giữ chân người chơi: cảnh nào che màn hình thì chạm một cái là tắt.
 *  - Chỉ đổi transform và opacity, và không cho gì chạy lặp phía sau khung mờ (backdrop-blur), để máy yếu vẫn mượt.
 * Máy bật "giảm chuyển động" thì mọi thứ nhảy thẳng tới khung cuối (luật chung ở cuối CSS trong chung.jsx), nên khung cuối phải là hình đúng.
 */
import React from "react";

/** Các lớp m-* gắn trên từng bộ phận trong vai.jsx, chỉ chạy khi nằm trong .live. Gốc xoay tính theo tọa độ của hình. */
const MOTION = `
.kgl .live .m-breath{animation:mbreath 3.4s ease-in-out infinite;transform-origin:55px 152px}@keyframes mbreath{50%{transform:scale(1.008,1.02)}}
.kgl .live .eye{animation:mblink 4.4s infinite;transform-box:fill-box;transform-origin:center}@keyframes mblink{0%,93%,100%{transform:none}96%{transform:scaleY(.08)}}
.kgl .live .pupil{animation:mlook 6s ease-in-out infinite}@keyframes mlook{0%,22%,80%,100%{transform:none}30%,46%{transform:translate(-2.4px,.4px)}56%,72%{transform:translate(2.2px,0)}}
.kgl .live .m-head{animation:mhead 5s ease-in-out infinite;transform-origin:54px 86px}@keyframes mhead{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(2deg)}}
.kgl .live .m-wolfhead{animation:mwolf 3.6s ease-in-out infinite;transform-origin:54px 88px}@keyframes mwolf{0%,100%{transform:none}30%{transform:rotate(-4deg)}42%{transform:rotate(-2.500deg)}48%{transform:rotate(-4.500deg)}54%{transform:rotate(-2.500deg)}75%{transform:rotate(3deg)}}
.kgl .live .m-paw{animation:mpaw 3.6s ease-in-out infinite;transform-origin:100px 122px}@keyframes mpaw{0%,46%,100%{transform:none}58%{transform:rotate(15deg)}66%{transform:rotate(-20deg)}76%{transform:rotate(5deg)}}
.kgl .howl.live .m-wolfhead{animation:mhowl 2.2s ease-in-out both}@keyframes mhowl{0%{transform:none}14%{transform:rotate(-9deg)}34%{transform:rotate(29deg)}46%{transform:rotate(26deg)}58%{transform:rotate(29deg)}72%{transform:rotate(27deg)}100%{transform:none}}
.kgl .live .m-lamp{animation:mlamp 2.6s ease-in-out infinite;transform-origin:109px 104px}@keyframes mlamp{0%,100%{transform:rotate(9deg)}50%{transform:rotate(-9deg)}}
.kgl .live .m-flame{animation:mflame .7s ease-in-out infinite;transform-origin:109px 139px}@keyframes mflame{25%{transform:scale(.86,1.12)}50%{transform:scale(1.08,.9)}75%{transform:scale(.94,1.08)}}
.kgl .cheer.live .m-hat{animation:mcheer 1.5s ease-in-out .3s 3;transform-origin:50px 34px}@keyframes mcheer{0%,70%,100%{transform:none}28%{transform:translate(4px,-26px) rotate(14deg)}52%{transform:translate(0,2px) rotate(-3deg)}}
.kgl .live .m-star{animation:mstar 4s ease-in-out infinite;transform-origin:53px 122px}@keyframes mstar{0%,100%{transform:rotate(-14deg) scale(.88)}50%{transform:rotate(16deg) scale(1.1)}}
.kgl .m-shine{opacity:0}.kgl .live .m-shine{animation:mshine 2s ease-in-out infinite}@keyframes mshine{50%{opacity:.5}}
.kgl .m-spark{opacity:0;transform-box:fill-box;transform-origin:center}.kgl .live .m-spark{animation:mspark 2.4s ease-in-out infinite}@keyframes mspark{0%,100%{opacity:0;transform:scale(.2)}45%{opacity:1;transform:scale(1) rotate(45deg)}}
.kgl .live .m-shield{animation:mshield 4s ease-in-out infinite;transform-origin:92px 126px}@keyframes mshield{0%,44%,100%{transform:none}56%{transform:translate(-8px,-13px) rotate(-7deg)}76%{transform:translate(-8px,-13px) rotate(-7deg)}84%{transform:translateY(3px)}}
.kgl .m-glint{opacity:0}.kgl .live .m-glint{animation:mglint 4s ease-in infinite}@keyframes mglint{0%,56%{opacity:0;transform:none}58%{opacity:.6}72%{opacity:.6;transform:translateX(100px)}73%,100%{opacity:0;transform:translateX(100px)}}
.kgl .live .m-plume{animation:mplume 2.4s ease-in-out infinite;transform-origin:58px 10px}@keyframes mplume{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(6deg)}}
.kgl .live .m-pota,.kgl .live .m-potb{animation:mpot 2.4s ease-in-out infinite;transform-origin:6px 118px}.kgl .live .m-potb{animation-delay:-1.2s;transform-origin:106px 116px}@keyframes mpot{0%,100%{transform:rotate(-6deg)}50%{transform:translateY(-3px) rotate(7deg)}}
.kgl .m-bub{opacity:0}.kgl .live .m-bub{animation:mbub 2.1s ease-out infinite}@keyframes mbub{0%{opacity:0;transform:translateY(10px)}20%{opacity:1}80%{opacity:1}100%{opacity:0;transform:translate(3px,-34px)}}
.kgl .live .m-feather{animation:mplume 2s ease-in-out infinite;transform-origin:78px 22px}
.kgl .live .m-gun{animation:mgun 4s ease-in-out infinite;transform-origin:22px 132px}@keyframes mgun{0%,100%{transform:none}35%,65%{transform:rotate(-5deg)}}
.kgl .m-flash{opacity:0;transform-origin:121px 81px}
.kgl .shoot.live .m-gun{animation:mshoot 1.1s ease-out both}@keyframes mshoot{0%{transform:none}28%,40%{transform:rotate(-4deg)}46%{transform:translate(-9px,4px) rotate(-15deg)}100%{transform:none}}
.kgl .shoot.live .m-flash{animation:mflash .3s .45s both ease-out}@keyframes mflash{0%{opacity:0;transform:scale(.2)}20%{opacity:1;transform:scale(1.25)}60%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.3)}}
.kgl .artin{animation:martin .42s both cubic-bezier(.3,1.5,.5,1);transform-origin:50% 100%}@keyframes martin{0%{opacity:0;transform:translateY(26px) scale(.7)}40%{opacity:1}}

.kgl .deal{animation:mdeal .55s both cubic-bezier(.25,1.2,.5,1)}@keyframes mdeal{0%{opacity:0;transform:translateY(70vh) rotate(16deg) scale(.7)}30%{opacity:1}}
.kgl .pop{animation:mpop .28s ease-out}@keyframes mpop{40%{transform:scale(1.35)}}
.kgl .sunup .sun{animation:msun 1.5s both cubic-bezier(.3,1.2,.5,1)}@keyframes msun{0%{transform:translateY(150px)}}
.kgl .sunup .dark{animation:mfade 1.5s both ease-out}@keyframes mfade{0%{opacity:1}100%{opacity:0}}

.kgl .fall{animation:mfall .5s both cubic-bezier(.3,1.4,.5,1);animation-delay:var(--d,0s)}@keyframes mfall{0%{opacity:0;transform:translateY(-46px) scale(.8)}50%{opacity:1}}
.kgl .dying{animation:mdying .45s both;animation-delay:calc(var(--d,0s) + .75s)}@keyframes mdying{20%{transform:translateX(-7px) rotate(-3deg)}40%{transform:translateX(7px) rotate(3deg)}60%{transform:translateX(-5px)}80%{transform:translateX(4px)}}
.kgl .was{animation:mwas .12s both;animation-delay:calc(var(--d,0s) + .95s)}@keyframes mwas{to{opacity:0}}
.kgl .now{animation:mnow .12s both;animation-delay:calc(var(--d,0s) + .95s)}@keyframes mnow{0%{opacity:0}}
.kgl .soul{animation:msoul 2.2s both ease-out;animation-delay:calc(var(--d,0s) + 1s)}@keyframes msoul{0%{opacity:0;transform:translateY(20px) scale(.3)}20%{opacity:1;transform:translate(-5px,-14px) scale(1)}50%{opacity:1;transform:translate(6px,-34px)}70%{opacity:.9;transform:translate(-5px,-46px)}100%{opacity:0;transform:translate(0,-62px)}}
.kgl .told{animation:mtold .3s both cubic-bezier(.3,1.6,.5,1);animation-delay:calc(var(--d,0s) + 1.35s)}@keyframes mtold{0%{opacity:0;transform:scale(.4)}}

.kgl .hangs{transform-origin:50% -260px;animation:mhangs 2.6s both}@keyframes mhangs{0%{transform:translateY(-110%) rotate(5deg);animation-timing-function:ease-in}14%{transform:translateY(12px) rotate(4deg);animation-timing-function:ease-out}20%{transform:translateY(0) rotate(3deg);animation-timing-function:ease-in-out}40%{transform:rotate(-2.600deg);animation-timing-function:ease-in-out}60%{transform:rotate(1.700deg);animation-timing-function:ease-in-out}80%{transform:rotate(-.8deg);animation-timing-function:ease-in-out}}

.kgl .bits i{position:absolute;top:-16px;opacity:0;border:1.5px solid #0B0B0F;animation:mbits var(--t) var(--w) both linear}@keyframes mbits{0%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--r))}}
.kgl .claw{animation:mclaw 1.2s both;transform-origin:0 0}@keyframes mclaw{0%{transform:scaleY(0);opacity:1}14%,55%{transform:none;opacity:1}100%{transform:none;opacity:0}}
.kgl .quake{animation:mquake .4s .35s both}@keyframes mquake{20%{transform:translate(-6px,3px)}40%{transform:translate(6px,-3px)}60%{transform:translate(-4px,-2px)}80%{transform:translate(3px,2px)}}

.kgl .dusk{animation:mdusk 3.5s both}@keyframes mdusk{0%{opacity:0}5%,92%{opacity:1}100%{opacity:0}}
.kgl .dusk .day{animation:mfade .9s .1s both ease-in}
.kgl .dusk .sun{animation:mset .8s .1s both ease-in}@keyframes mset{100%{transform:translateY(330px)}}
.kgl .dusk .moon{animation:mmoon 1s .35s both cubic-bezier(.3,1.2,.5,1)}@keyframes mmoon{0%{transform:translateY(420px)}}
.kgl .dusk .stars{animation:mnow .5s .7s both}
.kgl .dusk .lit{animation:mnow .2s .8s both}
.kgl .dusk .beast{animation:mbeast .45s .4s both cubic-bezier(.3,1.4,.5,1)}@keyframes mbeast{0%{transform:translateY(190px)}}
.kgl .dusk .howl.live .m-wolfhead{animation-duration:2.6s;animation-delay:.4s}
.kgl .dusk .name{animation:mtold .35s .45s both cubic-bezier(.3,1.6,.5,1)}
`;

/** Hồn ma nhỏ bay lên từ người vừa chết. */
const Soul = ({ className = "" }) => (
  <svg viewBox="-4 -4 68 78" className={`soul pointer-events-none ${className}`} aria-hidden="true">
    <path d="M6 66 V30 Q6 4 30 4 Q54 4 54 30 V66 L46 58 L38 67 L30 58 L22 67 L14 58 Z" fill="#fff" stroke="#0B0B0F" strokeWidth="3.4" strokeLinejoin="round" />
    <path d="M44 9 Q54 14 54 30 V66 L46 58 Q50 30 44 9 Z" fill="#B9CDE8" />
    <ellipse cx="22" cy="30" rx="4" ry="5.500" fill="#0B0B0F" /><ellipse cx="38" cy="30" rx="4" ry="5.500" fill="#0B0B0F" /><path d="M25 43 Q30 39 35 43" fill="none" stroke="#0B0B0F" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const COLORS = ["#F59E0B", "#4A90E2", "#10B981", "#EF4444", "#FFD84D", "#fff"];
/** Pháo giấy rơi một lượt khi thắng. Số liệu cố định theo thứ tự, không cần ngẫu nhiên. */
const Confetti = () => (
  <div className="bits absolute inset-0 z-20 pointer-events-none overflow-hidden" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37 + 5) % 100}%`, width: i % 3 ? 9 : 13, height: i % 3 ? 14 : 9, borderRadius: i % 4 ? 2 : 99, background: COLORS[i % 6], "--t": `${2.2 + (i % 5) * 0.32}s`, "--w": `${(i % 7) * 0.13}s`, "--x": `${((i * 29) % 90) - 45}px`, "--y": `${62 + ((i * 17) % 34)}vh`, "--r": `${(i % 2 ? 1 : -1) * (360 + i * 25)}deg` }} />
    ))}
  </div>
);

/** Ba vết cào xé ngang, dùng khi phe Sói thắng. */
const Claws = () => (
  <svg viewBox="0 0 300 200" preserveAspectRatio="none" className="absolute inset-0 w-full h-full z-20 pointer-events-none" aria-hidden="true">
    {[96, 168, 240].map((x, i) => <path key={x} className="claw" d={`M${x} ${6 - (i % 2) * 5} Q${x + 14} 96 ${x - 48} ${188 + (i % 2) * 8} Q${x - 16} 92 ${x - 13} ${12 - (i % 2) * 5} Z`} fill="#7A1620" stroke="#0B0B0F" strokeWidth="3" strokeLinejoin="round" style={{ animationDelay: `${0.3 + i * 0.07}s` }} />)}
  </svg>
);

export { MOTION, Soul, Confetti, Claws };
