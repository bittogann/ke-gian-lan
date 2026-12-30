/*
 * Màn hình Võ Đài Loạn Đả. Luật ở ../game/vo-luat.js, phòng ở ../game/vo.js, đường mạng nhanh ở vo-may.js, khung cảnh 2.5D ở vo-canh.js (chung tệp tải riêng với Đặt Boom).
 * React chỉ lo bảng thông tin. Người và hiệu ứng được vẽ thẳng mỗi khung hình, không qua React.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Loader2, Shuffle, Trophy } from "lucide-react";
import { ARENAS, KEYS_VO, LIVES, MAX_VO, MINUTES_VO, MIN_VO, MODES_VO, RANDOM_ARENA, RANKS_VO, SCHOOLS, TICK, WEAPONS, WKEYS, rankOf } from "../game/vo-config.js";
import { BUTTON, IDLE } from "../game/vo-luat.js";
import { TEAMS } from "../game/boom-config.js";
import { Alert, BotTag, Btn, GLASS, Gear, Music, PersonSheet, Ranking, Segment, Sheet, Sound, Stepper, Switch, TierUp, TitleList, buzz, useCountdown } from "./chung.jsx";
import { Confetti } from "./chuyen-dong.jsx";
import { Vo } from "./vo-may.js";
import { Clip } from "./tieng.js";
import { BoomSetup, STYLE, useLie } from "./DatBoom.jsx";
import { Doll, Mug, dressed, loadBoom } from "./boom-anh.jsx";
import { NAME, rank } from "./vo-huy.js";

const HUE = ["#1d7bff", "#ef4444", "#ffb400", "#12b886"];
const duo = (view) => view.settings.mode === "doi";
const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
/** Màu của ghế i trong trận. */
const tint = (i) => (Vo.s?.teams ? TEAMS[Vo.s.team[i]]?.color : HUE[i]) || "#64748b";
/** Màu của một người, dùng được cả ngoài trận. */
const hue = (view, p) => { const i = Vo.s ? Vo.s.ids.indexOf(p.id) : -1; return i >= 0 ? tint(i) : duo(view) ? TEAMS[p.team]?.color || HUE[0] : HUE[view.players.indexOf(p) % HUE.length] || HUE[0]; };
const heat = (n) => (n < 40 ? "#ffffff" : n < 80 ? "#ffe14d" : n < 120 ? "#ff9a2b" : "#ff4d3d");
/** Màu của từng phái: [sáng, chính, tối] cho thẻ chọn phái, và [chính, tối] cho màn chiêu cuối. */
const COL = { gay: ["#8ff0b4", "#1a9a55", "#0a4a2c"], vovi: ["#9ad4ff", "#1c6fe0", "#0c2a7a"], vat: ["#ffc79a", "#e8542a", "#7a1420"], bua: ["#dcb4ff", "#8a3fe0", "#33106e"], bep: ["#ffe28a", "#d9920f", "#6a3a08"], dep: ["#9ff5ea", "#149c92", "#0a3c4a"], lan: ["#ffa0a8", "#d41f3c", "#5e0820"], quat: ["#ffc4de", "#e0508f", "#7a1a5e"] };
const ULT = { gay: ["#12a35a", "#0b4a35"], vovi: ["#1d8bff", "#0d2f86"], vat: ["#ff6a2b", "#8a1420"], bua: ["#a24bff", "#3a1480"], bep: ["#f0940f", "#7a2a08"], dep: ["#12a89c", "#0a2f52"], lan: ["#f02840", "#7a0a2a"], quat: ["#f04a90", "#6a1a7a"] };
/** Thế đứng và khung ảnh khi hiện chiêu cuối: [thế, x, tầm nhìn cao mấy, lề trái, khung cao mấy]. */
const HERO = { gay: ["gThu", 0.05, 0.92, -10], vovi: ["vDa", 0.2, 0.92, -10], vat: ["dDam", 0.05, 0.92, -62], bua: ["bGoi", 0.05, 1.02, -10, 1.95], bep: ["cDap", 0.24, 1.12, -14, 2.15], dep: ["nPhong", 0.05, 0.92, -34], lan: ["lCao", 0.05, 1.02, -10, 1.95], quat: ["qChem", 0.12, 0.92, -34] };
const TOP = { bua: 2.18, bep: 2.42, lan: 2.25 }; // bảng tên cao hơn cho phái đội mũ
const STATS = ["Sức đánh", "Tốc độ", "Tầm xa", "Trụ vững"];

const CSS = `${STYLE}
.vo{font-family:'Be Vietnam Pro',system-ui,sans-serif}.vo [hidden]{display:none!important}
.vo .b{font-family:Bangers,'Be Vietnam Pro',Impact,sans-serif;letter-spacing:.03em;font-weight:400}.vo .o{paint-order:stroke;-webkit-text-stroke:5px #0a0d18}
.vo canvas{transition:filter .25s}
.vo .hud{position:absolute;left:50%;top:0;display:flex;gap:6px;transform-origin:50% 0;pointer-events:none}
.vo .pc{position:relative;width:150px;height:46px;background:#0c1226e8;border:2.5px solid #0a0d18;border-radius:12px;box-shadow:inset 0 0 0 2px var(--c);pointer-events:auto;text-align:left}
.vo .pc.dead{opacity:.5;filter:grayscale(1)}.vo .pc .im{position:absolute;left:-5px;top:-7px;width:50px;height:52px;object-fit:contain}
.vo .pc u{position:absolute;left:47px;top:4px;max-width:56px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;line-height:1.25;font-weight:800;text-decoration:none}
.vo .pc b{position:absolute;right:8px;top:0;font-size:24px;line-height:1.3;-webkit-text-stroke:4px #0a0d18;paint-order:stroke}.vo .pc b::after{content:"%";font-size:15px}
.vo .pc i{position:absolute;top:19px;width:8px;height:8px;border-radius:50%;border:1.5px solid #0a0d18;background:#ff4d5e}.vo .pc i.x{background:#3a4260}
.vo .pc s{position:absolute;left:47px;right:8px;bottom:6px;height:6px;border-radius:4px;background:#2a3252;overflow:hidden}.vo .pc em{display:block;height:100%;transform-origin:0 50%;background:linear-gradient(#fff3a0,#ffb81f)}.vo .pc .f em{background:linear-gradient(#fff,#ffe14d)}.vo .pc .f{box-shadow:0 0 8px #ffe14d}
.vo .pc.ouch b{animation:voouch .3s}@keyframes voouch{0%{transform:scale(1.55)}}
.vo .ck{width:62px;height:46px;background:#0a56c2;border:3px solid #0a0d18;border-radius:12px;display:grid;place-items:center;font-size:25px;line-height:1;box-shadow:inset 0 0 0 2px #fff;font-variant-numeric:tabular-nums}.vo .ck.hot{background:#d9263a}
.vo .tag{position:absolute;left:0;top:0;will-change:transform;font-size:10px;line-height:1.35;font-weight:800;padding:1px 7px;border-radius:9px;border:2px solid #0a0d18;white-space:nowrap;text-shadow:0 1px 0 #0006}.vo .tag.far{outline:2px solid #fff}
.vo .word{position:absolute;left:0;top:0;font-size:30px;line-height:1;-webkit-text-stroke:6px #0a0d18;paint-order:stroke;white-space:nowrap;pointer-events:none}.vo .word>span{display:block;animation:voword .7s cubic-bezier(.2,1.6,.4,1) both}@keyframes voword{0%{opacity:0;transform:translate(-50%,-50%) rotate(-8deg) scale(.4)}22%{opacity:1;transform:translate(-50%,-50%) rotate(-8deg) scale(1.12)}70%{opacity:1;transform:translate(-50%,-62%) rotate(-8deg)}100%{opacity:0;transform:translate(-50%,-110%) rotate(-8deg)}}
.vo .bt{position:absolute;border-radius:50%;border:3px solid #0a0d18;box-shadow:0 0 0 2.5px #fff;display:grid;place-items:center;line-height:1;text-align:center;-webkit-text-stroke:3px #0a0d18;paint-order:stroke;touch-action:none;transition:transform .06s}.vo .bt::after{content:"";position:absolute;inset:-7px;border-radius:50%}.vo .bt.on{transform:scale(.88)}
.vo .bt.wait{filter:saturate(.35) brightness(.8)}.vo .bt.full{background:radial-gradient(#fff6b0,#ffb400)!important;animation:vofull .7s infinite alternate}@keyframes vofull{from{box-shadow:0 0 0 3px #fff,0 0 10px 2px #ffe14d}to{box-shadow:0 0 0 3px #fff,0 0 24px 8px #ffe14d}}
.vo .dim{position:absolute;inset:0;background:radial-gradient(#0a0d1899,#0a0d18dd);animation:vodim .12s both}@keyframes vodim{from{opacity:0}}
.vo .cut{position:absolute;left:-600px;right:-600px;top:112px;height:176px;border-top:6px solid #0a0d18;border-bottom:6px solid #0a0d18;box-shadow:0 -5px 0 #fff,0 5px 0 #fff,0 0 40px var(--c);overflow:hidden;background:linear-gradient(90deg,var(--d),var(--c) 45%,var(--d));transform:rotate(-5deg);animation:vocut .16s cubic-bezier(.2,1.3,.4,1) both}@keyframes vocut{from{transform:rotate(-5deg) scaleY(0)}}
.vo .cut::before{content:"";position:absolute;inset:0;right:-200px;background:repeating-linear-gradient(97deg,#fff0 0 26px,#ffffff2e 27px 30px,#fff0 33px 60px,#0003 61px 66px,#fff0 70px);animation:vorun .5s linear infinite}@keyframes vorun{to{transform:translateX(-141px)}}
.vo .cut::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 40% 50%,#ffffffc0,#fff0 24%)}
.vo .cutimg{position:absolute;height:330px;max-width:none;clip-path:polygon(0 0,100% 0,100% 77%,0 88%);animation:vohero .28s cubic-bezier(.2,1.3,.4,1) both}@keyframes vohero{from{transform:translateX(-260px);opacity:0}}
.vo .cutt{position:absolute;left:372px;top:122px;transform:rotate(-5deg);white-space:nowrap;animation:vocutt .28s .05s cubic-bezier(.2,1.3,.4,1) both}@keyframes vocutt{from{transform:rotate(-5deg) translateX(240px);opacity:0}}
.vo .cutt u{display:inline-block;margin-bottom:15px;text-decoration:none;font-size:14px;line-height:1;font-weight:800;background:#0a0d18;border-radius:20px;padding:6px 13px}.vo .cutt b{display:block;line-height:1.24;letter-spacing:.02em;-webkit-text-stroke:11px #0a0d18;paint-order:stroke;color:#fff}.vo .cutt em{font-size:13px;line-height:1.5;font-weight:800;font-style:normal;text-shadow:0 2px 0 #0009}
.vo .mini{position:absolute;left:50%;display:flex;align-items:center;gap:8px;background:linear-gradient(90deg,var(--d),var(--c));border:3px solid #0a0d18;box-shadow:0 0 0 2px #fff;border-radius:24px;padding:1px 16px 1px 6px;height:36px;white-space:nowrap;transform:translateX(-50%);font-size:22px;pointer-events:none}.vo .mini img{height:46px;margin:-12px 0 -2px}.vo .mini b{-webkit-text-stroke:4px #0a0d18;paint-order:stroke}
.vo .sc{position:absolute;border:4px solid #0a0d18;overflow:hidden;background:radial-gradient(circle at 50% 42%,var(--l),var(--c) 45%,var(--d));box-shadow:inset 0 0 0 3px #ffffff55}.vo .sc::before{content:"";position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 42%,#ffffff1f 0 8deg,#fff0 8deg 20deg)}.vo .sc>*{position:absolute}.vo .sc.pick{box-shadow:0 0 0 4px #ffe14d,0 0 22px 6px #ffe14d88}
.vo .bar{display:flex;align-items:center;gap:4px;margin:5px 0;font-size:11.5px;line-height:1;font-weight:800}.vo .bar span{width:62px;flex:none;white-space:nowrap}.vo .bar i{width:11px;height:9px;border-radius:4px;border:2px solid #0a0d18;background:#0a0d1866}.vo .bar i.v{background:linear-gradient(#fff3a0,#ffb81f)}
.vo .big{background:#ef4444;border:4px solid #0a0d18;box-shadow:0 0 0 3px #fff;border-radius:30px;font-size:27px;line-height:1.3;padding:2px 0 4px;-webkit-text-stroke:4px #0a0d18;paint-order:stroke;text-align:center}.vo .big:active{transform:scale(.97)}.vo .big:disabled{background:#475069}
.vo .head{position:absolute;left:0;right:0;text-align:center;color:#ffe14d;-webkit-text-stroke:8px #0a0d18;paint-order:stroke}
.vo .shake{animation:voshake .26s linear}@keyframes voshake{0%,100%{transform:none}20%{transform:translate(-7px,4px) scale(1.012)}45%{transform:translate(6px,-5px) scale(1.012)}70%{transform:translate(-4px,-2px) scale(1.008)}}
@media (prefers-reduced-motion:reduce){.vo .shake,.vo .cut::before,.vo .bt.full{animation:none}}`;

/* ── Ảnh chân dung: chụp một lần cho mỗi vẻ ngoài và mỗi phái ── */
const shots = new Map(); let line = Promise.resolve(); let stage = null;
const keyOf = (who, o) => JSON.stringify([who, o]);
function shoot(who, o, wanted = () => true) {
  const key = keyOf(who, o); if (shots.has(key)) return Promise.resolve(shots.get(key));
  line = line.catch(() => {}).then(loadBoom).then((B) => new Promise((ok) => { setTimeout(() => ok(B), 30); })).then((B) => { if (shots.has(key) || !wanted()) return; if (shots.size > 60) shots.delete(shots.keys().next().value); shots.set(key, B.portrait(who, o, stage)); });
  return line.then(() => shots.get(key));
}
function useShot(who, o) {
  const key = keyOf(who, o); const [url, setUrl] = useState(() => shots.get(key) || "");
  useEffect(() => { let on = true; setUrl(shots.get(key) || ""); if (!shots.has(key)) shoot(who, o, () => on).then((u) => { if (on && u) setUrl(u); }, () => {}); return () => { on = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}
const lookOf = (avatar, color, school) => { const { look, nv, ao } = dressed(avatar); return { look, nv, ao, color, school }; };
const FACE = { y: 1.0, tall: 1.55, w: 100, h: 104 };
const heroShot = (k) => ({ pose: HERO[k][0], turn: 0.75, w: 520, h: 420, y: HERO[k][2], tall: HERO[k][4] || 1.75, x: HERO[k][1], sharp: 1.5 });
const FaceOf = ({ p, color, school }) => { const url = useShot(lookOf(p.avatar, color, school), FACE); return url ? <img className="im" src={url} alt="" draggable="false" /> : <Mug i={p.avatar} color={color} className="im" />; };

/** Huy hiệu hạng i. */
export const Badge = ({ i, size, className = "" }) => { const html = useMemo(() => rank(i, size), [i, size]); return <span className={`inline-block ${className}`} style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />; };

/** Khung vẽ theo cỡ 844x390 của bản thiết kế, tự co cho vừa mọi màn hình ngang. */
const Fit = ({ size, children, ...rest }) => { const k = Math.min(size.w / 844, size.h / 390, 1.35) || 1; return <div {...rest} className={`absolute left-1/2 top-1/2 ${rest.className || ""}`} style={{ width: 844, height: 390, transform: `translate(-50%,-50%) scale(${k})` }}>{children}</div>; };

/* ── Điều khiển ── */
const code = (x, y) => (x + 1) + (y + 1) * 3; // 4 là đứng yên
const RIM = "pointer-events-none w-[104px] h-[104px] rounded-full grid place-items-center bg-[#0B1020]/35 border-[3px] border-white/50";
const REST = `absolute left-4 bottom-4 opacity-80 ${RIM}`; const HELD = `absolute left-0 top-0 ${RIM}`;
/** Cần điều khiển nổi, 8 hướng: đặt ngón cái ở đâu trong vùng này thì cần hiện ở đó. */
function Stick({ lie }) {
  const box = useRef(null); const base = useRef(null); const knob = useRef(null); const hold = useRef(null);
  const show = (x, y, dx, dy) => { base.current.style.transform = x === null ? "" : `translate(${x}px,${y}px) translate(-50%,-50%)`; base.current.className = x === null ? REST : HELD; knob.current.style.transform = `translate(${dx}px,${dy}px)`; };
  const at = (e) => (lie ? [e.clientY, window.innerWidth - e.clientX] : [e.clientX, e.clientY]); // khung nằm ngang thì trục của ngón tay cũng xoay theo
  const move = (e) => {
    const h = hold.current; if (!h || e.pointerId !== h.id) return;
    const [x, y] = at(e); let dx = x - h.x; let dy = y - h.y; const far = Math.hypot(dx, dy);
    if (far > 48) { h.x += dx * (1 - 48 / far); h.y += dy * (1 - 48 / far); dx *= 48 / far; dy *= 48 / far; } // kéo quá xa thì cả cần đi theo ngón tay
    if (far < 11) { h.X = h.Y = 0; } else {
      const u = dx / (far > 48 ? 48 : far); const v = -dy / (far > 48 ? 48 : far); // phải lệch hẳn mới đổi hướng, để ngón tay run không làm đổi đòn
      h.X = Math.abs(u) > (h.X ? 0.32 : 0.42) ? Math.sign(u) : 0; h.Y = Math.abs(v) > (h.Y ? 0.5 : 0.6) ? Math.sign(v) : 0;
    }
    Vo.steer(code(h.X, h.Y)); show(h.x - h.left, h.y - h.top, dx, dy);
  };
  const down = (e) => {
    if (hold.current) return; e.preventDefault();
    const [x, y] = at(e); const { offsetLeft: left, offsetTop: top } = box.current; hold.current = { id: e.pointerId, x, y, left, top, X: 0, Y: 0 };
    try { box.current.setPointerCapture(e.pointerId); } catch { /* máy cũ */ }
    show(x - left, y - top, 0, 0);
  };
  const up = (e) => { if (hold.current?.id !== e.pointerId) return; hold.current = null; Vo.steer(IDLE); show(null, 0, 0, 0); };
  useEffect(() => () => Vo.steer(IDLE), []);
  return (
    <div ref={box} data-testid="stick" className="absolute left-0 bottom-0 w-[44%] h-[76%]" style={{ touchAction: "none" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={base} className={REST}><div ref={knob} className="w-[46px] h-[46px] rounded-full bg-[#E8F1FF] border-[3px] border-[#0a0d18]" /></div>
    </div>
  );
}
const WAY = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowRight: [1, 0], KeyD: [1, 0], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0] };
const DOES = { KeyJ: BUTTON.hit, KeyZ: BUTTON.hit, Enter: BUTTON.hit, KeyK: BUTTON.jump, Space: BUTTON.jump, KeyX: BUTTON.jump, KeyL: BUTTON.dodge, ShiftLeft: BUTTON.dodge, ShiftRight: BUTTON.dodge, KeyC: BUTTON.dodge, KeyI: BUTTON.skill, KeyU: BUTTON.skill, KeyV: BUTTON.skill };
function useKeys(press) {
  useEffect(() => {
    const held = new Set();
    const go = () => { let x = 0; let y = 0; held.forEach((k) => { x += WAY[k][0]; y += WAY[k][1]; }); Vo.steer(code(Math.sign(x), Math.sign(y))); };
    const down = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Enter" && e.target?.tagName === "BUTTON") return;
      if (!WAY[e.code] && !DOES[e.code]) return;
      e.preventDefault(); if (e.repeat) return;
      if (DOES[e.code]) press(DOES[e.code]); else { held.add(e.code); go(); }
    };
    const up = (e) => { if (held.delete(e.code)) go(); };
    const halt = () => { held.clear(); Vo.halt(); }; const hide = () => { if (document.hidden) halt(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", halt); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", halt); document.removeEventListener("visibilitychange", hide); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ── Bảng thông tin trong trận ── */
/** Thứ tự các thẻ: đấu đội thì đội mình đứng cùng một bên. */
const order = () => { const n = Vo.s.ids.map((_, i) => i); return Vo.s.teams ? n.sort((a, b) => Vo.s.team[a] - Vo.s.team[b]) : n; };
function Hud({ view, me, size, cards, time, onWho }) {
  if (!Vo.s) return null; const list = order(); const half = Math.ceil(list.length / 2); const k = Math.min(1, (size.w - 112) / (list.length * 156 + 62));
  const card = (i) => { const p = view.players.find((q) => q.id === Vo.s.ids[i]); return (
    <button key={i} type="button" ref={(el) => { cards.current[i] = el; }} data-who={Vo.s.ids[i]} onClick={() => p && onWho(p.id)} className="pc" style={{ "--c": tint(i) }} aria-label={p?.id === me ? "Bạn" : p?.name || "Đã rời"}>
      {p && <FaceOf p={p} color={tint(i)} school={KEYS_VO[Vo.s.sk[i]]} />}<u>{p?.id === me ? "Bạn" : p?.name || "Đã rời"}</u>{Array.from({ length: LIVES }, (_, n) => <i key={n} style={{ left: 47 + n * 10 }} />)}<b className="b">0</b><s><em /></s>
    </button>); };
  return <div className="hud" style={{ transform: `translateX(-50%) scale(${k})` }} data-testid="hud">{list.slice(0, half).map(card)}<div ref={time} className="ck b" role="timer" data-testid="clock">{clock(Math.ceil((Vo.s.left * TICK) / 1000))}</div>{list.slice(half).map(card)}</div>;
}
/** Chiêu cuối vừa ra: dải chữ lớn cho cả phòng cùng xem, rồi thu lại thành thẻ nhỏ. */
function Climax({ cut, view, size, top }) {
  const p = view.players.find((q) => q.id === Vo.s?.ids[cut.i]); const S = SCHOOLS[cut.k]; const [c, d] = ULT[cut.k]; const color = tint(cut.i); const who = p && lookOf(p.avatar, color, cut.k); const hero = useShot(who || lookOf(0, color, cut.k), heroShot(cut.k)); const small = useShot(who || lookOf(0, color, cut.k), FACE);
  const [big, setBig] = useState(true); useEffect(() => { const t = setTimeout(() => setBig(false), 860); return () => clearTimeout(t); }, []);
  if (!big) return <div className="mini b" style={{ "--c": c, "--d": d, top }} data-testid="mini">{small && <img src={small} alt="" />}<b>{S.ult.n}</b></div>;
  return (
    <div className="absolute inset-0 z-[15] overflow-hidden pointer-events-none" data-testid="cut" role="status"><div className="dim" /><Fit size={size}>
      <div className="cut" style={{ "--c": c, "--d": d }} />{hero && <img className="cutimg" src={hero} alt="" style={{ left: HERO[cut.k][3], top: 36 }} />}
      <div className="cutt"><u>{p?.id === Vo.me ? "Bạn" : p?.name} · {S.name}</u><b className="b" style={{ fontSize: S.ult.n.length > 16 ? 47 : 56 }}>{S.ult.n}</b><em>{S.ult.say}</em></div>
    </Fit></div>
  );
}

/* ── Chọn phái ── */
const colors = (k) => ({ "--l": COL[k][0], "--c": COL[k][1], "--d": COL[k][2] });
const Bars = ({ k }) => SCHOOLS[k].stat.map((n, i) => <div key={i} className="bar"><span>{STATS[i]}</span>{[1, 2, 3, 4, 5].map((q) => <i key={q} className={q <= n ? "v" : ""} />)}</div>);
const Card8 = ({ k, on, who, view, me, onPick, x, y, locked }) => (
  <button type="button" data-school={k} aria-pressed={on} disabled={locked && !on} onClick={onPick} className={`sc ${on ? "pick" : ""} disabled:opacity-60`} style={{ ...colors(k), left: x, top: y, width: 113, height: 122, borderRadius: 15 }}>
    <img src={`vo-${k}.webp`} alt="" draggable="false" style={{ left: -1, top: 14, width: 108, maxWidth: "none" }} /><b className="b o" style={{ left: 0, right: 0, top: 1, fontSize: SCHOOLS[k].name.length > 10 ? 16 : 19, lineHeight: 1.45, whiteSpace: "nowrap" }}>{SCHOOLS[k].name}</b>
    <span className="flex gap-0.5" style={{ right: 3, bottom: 3 }}>{who.map((p) => <span key={p.id} className="rounded-full border-[3px] bg-[#0c1226]" style={{ borderColor: hue(view, p) }} aria-label={`${p.id === me ? "Bạn" : p.name} chọn`}><Mug i={p.avatar} color={hue(view, p)} className="w-6 h-6" /></span>)}</span>
  </button>
);
function Pick({ view, me, ctl, size }) {
  const mine = view.players.find((p) => p.id === me); const [want, setWant] = useState(""); const left = Math.max(0, Math.ceil(useCountdown(view) || 0)); const on = !!mine?.inGame && !mine.lock; const k = (on && want) || mine?.school || KEYS_VO[0]; const S = SCHOOLS[k]; const color = mine ? hue(view, mine) : HUE[0];
  const pic = useShot(lookOf(mine?.avatar ?? 0, color, k), { w: 220, h: 220, y: 0.86, tall: 2.25, x: 0.08 }); const wait = view.players.filter((p) => p.inGame && !p.lock && p.connected).length;
  useEffect(() => { if (left < 4 && left > 0 && on) Sound.tick(left < 2); }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (q) => { if (!on) return; Sound.tap(); setWant(q); ctl.act("PICK", { k: q }); }; const lock = () => { if (!on) return; Sound.turn(); buzz(40); ctl.act("PICK", { k, lock: true }); };
  return (
    <Fit size={size} data-testid="pick">
      <h1 className="b head" style={{ top: 4, fontSize: 29, lineHeight: 1.3 }}>{mine?.inGame ? "CHỌN MÔN PHÁI" : "ĐANG CHỌN MÔN PHÁI"}</h1>
      <div className={`ck b absolute ${left < 4 ? "hot" : ""}`} style={{ right: 62, top: 7, width: 46, height: 38 }} role="timer">{left}</div>
      {KEYS_VO.map((q, i) => <Card8 key={q} k={q} on={q === k && !!mine?.inGame} locked={!on} who={view.players.filter((p) => p.inGame && p.id !== me && p.school === q && (p.lock || !p.bot))} view={view} me={me} onPick={() => choose(q)} x={16 + (i % 4) * 121} y={54 + (i >> 2) * 130} />)}
      <div className="sc" style={{ ...colors(k), left: 512, top: 54, width: 316, height: 252, borderRadius: 18 }} data-testid="detail">
        <img src={pic || `vo-${k}.webp`} alt="" draggable="false" style={{ left: -32, top: 20, width: 200, maxWidth: "none" }} /><b className="b o" style={{ left: 16, top: 3, fontSize: 28, lineHeight: 1.35 }}>{S.name}</b>
        <div style={{ right: 8, top: 12, width: 164, background: "#0a0d18c4", borderRadius: 12, padding: "7px 9px 8px", fontSize: 11, lineHeight: 1.35, fontWeight: 800 }}><Bars k={k} /><p style={{ color: "#c9ffd9", marginTop: 5 }}>{S.good}</p><p style={{ color: "#ffd0c9", marginTop: 3 }}>{S.bad}</p></div>
        <div className="b text-center" style={{ left: 8, right: 8, bottom: 8, background: `linear-gradient(90deg,${ULT[k][1]},${ULT[k][0]})`, border: "2px solid #0a0d18", borderRadius: 12, fontSize: 20, lineHeight: 1.55 }}>{S.ult.n}</div>
      </div>
      <button type="button" className="big b absolute" style={{ right: 16, bottom: 16, width: 316 }} disabled={!on} onClick={lock} data-testid="lock">{!mine?.inGame ? "BẠN XEM TRẬN NÀY" : mine.lock ? wait ? `ĐỢI ${wait} NGƯỜI NỮA` : "SẴN SÀNG!" : "CHỐT PHÁI"}</button>
    </Fit>
  );
}
const HOW = [["", "ĐÁNH"], ["Tới + ", "ĐÁNH"], ["Lên + ", "ĐÁNH"], ["Xuống + ", "ĐÁNH"], ["", "TUYỆT CHIÊU"]];
/** Đếm ngược, kèm nhắc các đòn của phái mình. */
function Count({ view, lie }) {
  const left = Math.ceil(useCountdown(view) || 0); useEffect(() => { if (left > 0 && left < 4) Sound.tick(left < 2); }, [left]); const k = Vo.s && Vo.seat >= 0 ? KEYS_VO[Vo.s.sk[Vo.seat]] : null;
  return (
    <div className="absolute inset-0 z-10 pointer-events-none text-center" data-testid="count">
      <p key={left} className="b head count" style={{ top: "26%", fontSize: 92, lineHeight: 1.1 }} role="status">{left > 0 && left < 4 ? left : ""}</p>
      {k && <div className="absolute left-1/2 -translate-x-1/2 bottom-2 rounded-2xl bg-[#0a0d18]/85 px-3 py-1.5" style={{ width: "min(46%,380px)" }}><b className="b text-[19px]" style={{ color: COL[k][0] }}>Đòn của {SCHOOLS[k].name}</b><ul className="grid grid-cols-[auto_1fr] gap-x-2 text-left text-[12px] leading-[1.45] font-bold">{SCHOOLS[k].moves.map((m, i) => <React.Fragment key={i}><li className="text-[#ffe14d] whitespace-nowrap">{HOW[i].join("")}</li><li className="truncate">{m.n}</li></React.Fragment>)}</ul></div>}
      {lie && <p className="absolute left-1/2 -translate-x-1/2 top-[62px] rounded-full bg-[#0a0d18]/80 px-3 py-0.5 text-[13px] font-bold whitespace-nowrap">Cầm ngang điện thoại để chơi</p>}
    </div>
  );
}

/* ── Kết trận ── */
const VO_TITLES = {
  fist: { name: "Vô Địch Hạ Gục", say: (n) => `Hạ ${n} mạng` }, storm: { name: "Cuồng Phong", say: (n) => `Gây ${n}% sát thương` }, wall: { name: "Tường Đồng", say: (n) => `Đỡ và gạt ${n} đòn` }, looter: { name: "Tay Nhặt Đồ", say: (n) => `Nhặt ${n} vũ khí` }, slip: { name: "Trượt Vỏ Chuối", say: (n) => `Tự rớt đài ${n} lần` },
};
/** Hạng hiện tại và thanh điểm. was: điểm trước trận. */
function RankBar({ pts, was, size = 176 }) {
  const i = rankOf(pts); const next = RANKS_VO[i + 1]; const at = RANKS_VO[i][1]; const k = (v) => (next ? Math.max(0, Math.min(1, (v - at) / (next[1] - at))) : 1) * 100; const old = was === undefined ? pts : was; const up = was !== undefined && rankOf(was) < i;
  return (<div className="text-center"><Badge i={i} size={size} className="-my-1.5" /><p className="b o" style={{ fontSize: 30, lineHeight: 1.3, color: NAME[i][2] }} data-testid="rank">{up ? `LÊN ${NAME[i][0].toUpperCase()}!` : NAME[i][0]}</p>
    <div className="relative" style={{ height: 18, border: "3px solid #0a0d18", borderRadius: 12, background: "#0c1226", overflow: "hidden", boxShadow: "0 0 0 2px #fff" }}><div className="absolute inset-0" style={{ width: `${k(Math.max(pts, old))}%`, background: pts >= old ? "#ffe14d" : "#ff6a5a" }} /><div className="absolute inset-0" style={{ width: `${k(Math.min(pts, old))}%`, background: "linear-gradient(#7ff0b0,#22b866)" }} /></div>
    <p className="mt-[7px]" style={{ fontSize: 13, lineHeight: 1.4, fontWeight: 800, textShadow: "0 2px 0 #0009" }}>{next ? `${pts} điểm, còn ${next[1] - pts} nữa lên ${next[0]}` : `${pts} điểm, hạng cao nhất`}</p></div>);
}
function End({ view, me, isHost, ctl, size, onLeave, onMore }) {
  const { end } = view; const rows = end?.rows || []; const mine = rows.find((r) => r.id === me); const p = view.players.find((q) => q.id === me); const best = rows.filter((r) => r.place === 1); const won = mine?.place === 1; const star = won || !mine ? (mine || best[0]) : mine; const starP = view.players.find((q) => q.id === star?.id);
  const color = (r) => (end.teams ? TEAMS[r.team]?.color : HUE[rows.indexOf(r)] || HUE[0]) || HUE[0]; const seen = useRef({}); rows.forEach((r) => { seen.current[r.id] = seen.current[r.id] || (Vo.s?.ids.includes(r.id) ? tint(Vo.s.ids.indexOf(r.id)) : color(r)); }); const cOf = (r) => seen.current[r.id] || color(r);
  const pic = useShot(lookOf(starP?.avatar ?? 0, star ? cOf(star) : HUE[0], star?.school || "gay"), { pose: won || !mine ? "mung" : "trung", w: 340, h: 340, y: 0.95, tall: 2.75, x: won || !mine ? -0.1 : 0 });
  const title = !rows.length ? "TRẬN DỪNG GIỮA CHỪNG" : won ? "THẮNG RỒI!" : mine ? `HẠNG ${mine.place}` : end.teams ? `${TEAMS[best[0].team].name.toUpperCase()} THẮNG!` : `${best[0]?.name.toUpperCase()} THẮNG!`; const pts = p?.vo; const delta = mine?.delta;
  return (
    <Fit size={size} data-testid="end">
      <h1 className="b head" style={{ top: 12, fontSize: 40, lineHeight: 1.3 }} data-testid="winner">{mine && end.teams && !won ? "THUA MẤT RỒI!" : title}</h1>
      {pic && <img src={pic} alt="" draggable="false" className="absolute" style={{ left: 14, top: 62, width: 300, maxWidth: "none" }} />}
      <div className="absolute" style={{ left: 312, top: 78, width: 236 }}>
        {typeof pts === "number" ? <RankBar pts={pts} was={typeof delta === "number" && mine.pts !== null && (mine.pts || delta > 0) ? Math.max(0, mine.pts - delta) : undefined} /> : <div className="text-center pt-3"><Badge i={0} size={150} /><p className="mt-2 text-[13px] leading-snug font-extrabold" style={{ textShadow: "0 2px 0 #0009" }}>Đăng nhập tài khoản để có hạng võ đài của riêng bạn</p></div>}
        {typeof pts === "number" && mine && !end.ranked && rows.length > 0 && <p className="mt-1.5 text-center text-[12px] font-bold text-slate-200" style={{ textShadow: "0 1px 0 #000" }} data-testid="unranked">Trận có bot hoặc quá ngắn nên không tính điểm hạng</p>}
      </div>
      <ol className="absolute grid gap-2" style={{ right: 18, top: 84, width: 250 }}>{rows.map((r) => { const q = view.players.find((x) => x.id === r.id); return (
        <li key={r.id} data-who={r.id} className="relative flex items-center gap-2" style={{ height: 48, background: "#0c1226ee", border: "3px solid #0a0d18", boxShadow: `inset 0 0 0 2px ${cOf(r)}`, borderRadius: 14, padding: "0 14px 0 8px" }}>
          <b className="b" style={{ fontSize: 25, width: 20, color: r.place === 1 ? "#ffe14d" : "#fff" }}>{r.place}</b><span className="relative shrink-0" style={{ width: 46, height: 48, marginTop: -8 }}>{q && <FaceOf p={q} color={cOf(r)} school={r.school} />}</span>
          <span className="flex-1 min-w-0 font-extrabold leading-tight"><span className="block truncate text-[14px]">{r.id === me ? "Bạn" : r.name}{q?.bot && <BotTag className="ml-1 align-[1px]" />}</span><span className="block text-[11px] text-slate-300 truncate">{SCHOOLS[r.school].name}, hạ {r.ko}</span></span>
          {typeof r.delta === "number" && <b className="b" style={{ fontSize: 23, color: r.delta >= 0 ? "#7ff0a0" : "#ff8a7a" }}>{r.delta >= 0 ? `+${r.delta}` : `−${-r.delta}`}</b>}
        </li>); })}</ol>
      {view.error && <div className="absolute" style={{ left: 312, bottom: 14, width: 236 }}><Alert onClose={isHost ? () => ctl.clearError() : undefined}>{view.error}</Alert></div>}
      <button type="button" onClick={onMore} className="absolute flex items-center gap-1.5 rounded-full bg-[#0a0d18]/75 px-4 min-h-[44px] text-[14px] font-extrabold" style={{ left: 18, bottom: 14 }}><Trophy size={18} />Bảng điểm</button>
      <button type="button" onClick={() => (isHost ? ctl.toLobby() : onLeave())} className="absolute rounded-full bg-[#0a0d18]/75 px-4 min-h-[44px] text-[14px] font-extrabold" style={{ left: 158, bottom: 14 }}>{isHost ? "Phòng chờ" : "Rời phòng"}</button>
      {isHost ? <button type="button" className="big b absolute" style={{ right: 18, bottom: 14, width: 250 }} onClick={() => ctl.start()} data-testid="again">ĐÁNH TIẾP</button> : <p className="absolute rounded-2xl bg-[#0a0d18]/75 py-2.5 text-center text-[13px] font-bold" style={{ right: 18, bottom: 14, width: 250 }}>Chờ chủ phòng mở trận mới…</p>}
    </Fit>
  );
}

/* ── Trong trận ── */
const WHACK = ["BỐP!", "BỤP!", "CHÁT!", "HỰ!"]; const SLAM = ["RẦM!", "ẦM!", "BÙM!"]; const one = (l) => l[Math.floor(Math.random() * l.length)];
/** Việc nào hiện ngay, không đợi hình của người khác chạy tới. */
const NOW = new Set(["ult", "bien"]);
/** Một sự kiện từ máy chủ: tiếng, hiệu ứng, chữ. */
function react([, what, a, b, c, d, k, kind], g, ui) {
  const me = ui.seat; const X = (v) => v / 100;
  switch (what) {
    case "hit": { const x = X(c); const y = X(d); const q = X(k); const mine = a === me || b === me; g.hit(x, y, q, kind, a); const vol = mine ? 1 : 0.5;
      Sound.hiss(0, 0.06 + q * 0.08, (0.25 + q * 0.4) * vol, 900 - q * 400); Sound.tone(210 - q * 80, 0, 0.1 + q * 0.12, "square", (0.08 + q * 0.14) * vol, 60);
      if (q > 0.62) { ui.word(q > 0.95 ? one(SLAM) : one(WHACK), x, y + 0.7, q > 0.95 ? "#ffb36a" : "#ffe14d", 24 + q * 12); } if (q > 0.95 && mine) ui.shake(); if (b === me) { buzz(q > 0.6 ? [70, 30, 70] : 35); } ui.ouch(b); break; }
    case "block": { const x = X(c); const y = X(d); g.pop(ui.fx("no"), x, y, { w: 0.9, life: 0.2 }); g.ring(x, y - 0.4, "#ffffff", 1.6); Sound.tone(1150, 0, 0.12, "triangle", 0.14, 1500); if (a === me || b === me) ui.word("ĐỠ!", x, y + 0.7, "#bfe6ff", 24); break; }
    case "gat": g.bang(X(b), X(c), 0.6, "#ff9cc8"); Sound.tone(900, 0, 0.16, "triangle", 0.16, 1700); ui.word("GẠT!", X(b), X(c) + 0.7, "#ffb0d4", 24); break;
    case "nem": Sound.hiss(0, 0.16, 0.4, 600); break;
    case "no": g.blast(X(a), X(b)); Sound.boom(0.8); ui.word("BÙM!", X(a), X(b) + 0.9, "#ffb36a", 34); ui.shake(); break;
    case "set": g.zap(X(a), X(b)); Sound.hiss(0, 0.2, 0.5, 2600); Sound.tone(1600, 0, 0.2, "sawtooth", 0.1, 200); break;
    case "dam": g.stomp(X(a), X(b)); Sound.boom(0.6); ui.shake(); break;
    case "ult": ui.cut(a, KEYS_VO[b]); Sound.tone(220, 0, 0.5, "sawtooth", 0.16, 880); Sound.hiss(0, 0.5, 0.45, 1800); Sound.boom(0.5); buzz([60, 40, 160]); break;
    case "ko": { const x = X(c); const y = X(d); g.gone(x, y, tint(a)); ui.shake(); if (!Clip.play("bi-loai", a === me ? 1 : 0.6)) Sound.down(); Sound.boom(0.5); if (a === me) buzz([140, 60, 220]); ui.tell(b >= 0 ? `${ui.name(b)} đánh văng ${b === me ? ui.name(a) : a === me ? "bạn" : ui.name(a)}` : `${ui.name(a)} rớt đài`); break; }
    case "bien": ui.warn(); Sound.alarm(); buzz([80, 40, 80]); break;
    case "nhat": if (a === me) { Clip.play("nhat-do") || Sound.pick(); const p = Vo.last?.p[a]; if (p) ui.word(WEAPONS[WKEYS[b]].name, p.x, p.y + 2.4, "#ffe14d", 20); } break;
    default:
  }
}
function Arena({ view, me, isHost, ctl, tierUp, onRetry, onLeave }) {
  const { phase } = view; const over = phase === "END_GAME"; const pick = phase === "PICK"; const fight = phase === "FIGHT" || phase === "COUNT"; const still = over || pick;
  const root = useRef(null); const canvas = useRef(null); const tags = useRef(null); const words = useRef(null); const cards = useRef([]); const time = useRef(null); const ult = useRef(null); const dodge = useRef(null); const special = useRef(null); const sizer = useRef(null); const scene = useRef(null);
  const now = useRef(view); now.current = view; const [state, setState] = useState("load"); // load | ok | fail (chưa tải được) | no3d
  const [, redraw] = useState(0); const [news, setNews] = useState([]); const [cut, setCut] = useState(null); const [warn, setWarn] = useState(0); const [who, setWho] = useState(null); const [more, setMore] = useState(false); const lie = useLie(); const [size, setSize] = useState({ w: 844, h: 390 });
  const press = (b) => {
    const p = Vo.mine?.p; const free = p && !p.stun && !p.hold; if (!Vo.press(b)) return; buzz(10);
    if (!free) return; if (b === BUTTON.jump) Sound.tone(300, 0, 0.12, "triangle", 0.12, 620); else if (b === BUTTON.dodge) Sound.hiss(0, 0.12, 0.25, 1500); else if (!p.act) Sound.hiss(0, 0.09, 0.22, 800);
  };
  useKeys(press);
  useLayoutEffect(() => { Vo.use(me, phase === "FIGHT"); }, [me, phase, view.no]);
  useEffect(() => { Vo.onChange = () => {}; return () => { Vo.onChange = () => {}; }; }, []);
  useEffect(() => { if (phase === "FIGHT") { Sound.turn(); buzz(60); } if (!fight) { setCut(null); setNews([]); setWarn(0); } }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const fit = sizer.current = () => { if (!root.current) return; const { offsetWidth: w, offsetHeight: h } = root.current; setSize((s) => (s.w === w && s.h === h ? s : { w, h })); scene.current?.resize(w, h); };
    fit(); const see = new ResizeObserver(fit); see.observe(root.current); return () => see.disconnect();
  }, [state, lie]);

  useEffect(() => {
    let raf = 0; let gone = false; let last = 0; let key = ""; let quiet = 0; let shown = -1; let area = ""; let wait = []; let rush = false; const el = canvas.current; const S = {};
    const lost = (e) => { e.preventDefault(); onRetry(); }; // máy thu hồi bộ nhớ đồ họa, thường là sau khi chuyển ứng dụng: dựng lại từ đầu
    const find = (id) => now.current.players.find((p) => p.id === id); const name = (i) => (i === Vo.seat ? "Bạn" : find(Vo.s.ids[i])?.name || "Một người");
    const later = (f, ms) => setTimeout(() => { if (!gone) f(); }, ms);
    const ui = {
      get seat() { return Vo.seat; }, name, fx: (k) => scene.current.look[k],
      word(text, x, y, color, px) { if (!words.current || words.current.childElementCount > 6) return; const [u, v] = scene.current.at(x, y); const box = document.createElement("div"); box.className = "word b"; box.style.cssText = `transform:translate(${u}px,${v}px);color:${color};font-size:${px}px`; const t = document.createElement("span"); t.textContent = text; t.onanimationend = () => box.remove(); box.append(t); words.current.append(box); },
      tell(text) { const at = Math.random(); setNews((l) => [...l.slice(-1), { at, text }]); later(() => setNews((l) => l.filter((x) => x.at !== at)), 2400); },
      shake() { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); },
      ouch(i) { const c = cards.current[i]; if (!c) return; c.classList.remove("ouch"); void c.offsetWidth; c.classList.add("ouch"); },
      cut(i, k) { const at = Math.random(); setCut({ i, k, at }); later(() => setCut((c) => (c?.at === at ? null : c)), 860 + SCHOOLS[k].ult.len * TICK); },
      warn() { const at = Math.random(); setWarn(at); later(() => setWarn((w) => (w === at ? 0 : w)), 2300); },
    };
    const set = (el2, prop, v) => { const k = `${prop}|${v}`; if (el2 && S[prop + el2.dataset.k] !== k) { S[prop + el2.dataset.k] = k; return true; } return false; };
    const board = (f) => {
      f.ps.forEach((p, i) => {
        const c = cards.current[i]; const w = f.b.i[i]; if (!c || !w) return; c.dataset.k = `c${i}`; const [pct, lives] = w; const b = c.querySelector("b"); b.dataset.k = `b${i}`; const s = c.querySelector("s"); s.dataset.k = `s${i}`;
        if (set(b, "t", pct)) { b.textContent = pct; b.style.color = heat(pct); } if (set(c, "lives", `${lives}${p.alive}`)) { [...c.querySelectorAll("i")].forEach((d, n) => d.classList.toggle("x", n >= lives)); c.classList.toggle("dead", !p.alive); }
        const r = Math.floor(p.rage); if (set(s, "rage", r)) { s.firstChild.style.transform = `scaleX(${r / 100})`; s.classList.toggle("f", r >= 100); }
      });
      const left = Math.max(0, Math.ceil((f.left * TICK) / 1000)); if (left !== shown && time.current) { shown = left; time.current.textContent = clock(left); time.current.classList.toggle("hot", left <= 10); if (left <= 5 && left > 0 && Vo.on) Sound.tick(left < 4); const hot = left <= 30 && Vo.on; if (hot !== rush) { rush = hot; Music.rush(hot); } }
      const p = f.ps[Vo.seat]; if (p && ult.current) { const full = p.rage >= 100; ult.current.dataset.k = "u"; if (set(ult.current, "full", full)) { ult.current.classList.toggle("full", full); special.current.innerHTML = full ? "CHIÊU<br>CUỐI" : "TUYỆT<br>CHIÊU"; if (full && Vo.on) { Sound.tone(660, 0, 0.14, "triangle", 0.16, 990); Sound.tone(990, 0.12, 0.2, "triangle", 0.16, 1320); buzz([40, 40, 80]); } } const off = !full && (p.cd > 0 || (p.away > 0 && KEYS_VO[Vo.s.sk[Vo.seat]] === "dep")); if (set(ult.current, "cd", off)) ult.current.classList.toggle("wait", off); if (dodge.current) { dodge.current.dataset.k = "d"; if (set(dodge.current, "dcd", p.dcd > 0)) dodge.current.classList.toggle("wait", p.dcd > 0); } }
    };
    const label = (g, f) => { const { offsetWidth: W, offsetHeight: H } = root.current; f.ps.forEach((p, i) => { const t = tags.current.children[i]; if (!t) return; const on = p.alive && !p.out; t.style.display = on ? "" : "none"; if (!on) return; const [u, v] = g.at(p.x, p.y + (TOP[KEYS_VO[Vo.s.sk[i]]] || 1.95) * 1.02 + 0.1); const x = Math.max(34, Math.min(W - 34, u)); const y = Math.max(64, Math.min(H - 16, v)); const far = x !== u || y !== v; if (t.far !== far) { t.far = far; t.classList.toggle("far", far); } t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }); };
    const loop = (t) => {
      if (!tags.current) return; raf = requestAnimationFrame(loop);
      const dt = Math.min(1000, t - (last || t)); last = t; const g = scene.current; const v = now.current; const sec = Math.min(100, dt) / 1000; const land = Vo.s?.arena && ["COUNT", "FIGHT"].includes(v.phase) ? Vo.s.arena : v.arena || v.end?.arena;
      if (!land) return; if (land !== area) { if (area && quiet++ < 2) return; area = land; quiet = 0; key = ""; g.stage(land); sizer.current(); }
      if (!["COUNT", "FIGHT"].includes(v.phase)) { if (rush) { rush = false; Music.rush(false); } const { offsetWidth: w, offsetHeight: h } = root.current; const k = `${v.phase}|${w}|${h}|${area}`; if (S.still !== k) { S.still = k; quiet = 0; } if (quiet++ < 3) { tags.current.replaceChildren(); g.scenery(sec); } key = ""; return; } // nền đứng yên sau bảng chọn phái: vẽ vài khung rồi nghỉ
      S.still = ""; const at = performance.now(); const f = Vo.frame(at, dt); if (!f) return; const { s } = Vo;
      if (s.stamp !== key) {
        const same = key && S.cast === s.ids.join() + s.sk.join() + v.no; key = s.stamp; wait = []; Vo.fx = [];
        if (!same) { S.cast = s.ids.join() + s.sk.join() + v.no; g.cast(s.ids.map((id, i) => lookOf(find(id)?.avatar ?? 0, tint(i), KEYS_VO[s.sk[i]]))); tags.current.replaceChildren(...s.ids.map((id, i) => { const e = document.createElement("span"); e.className = "tag"; e.textContent = id === Vo.me ? "Bạn" : (find(id)?.name || "").slice(0, 10); e.style.background = tint(i); if (id === Vo.me) e.style.zIndex = 1; return e; }));
          s.ids.forEach((id, i) => { const p = find(id); if (p) { const w = lookOf(p.avatar, tint(i), KEYS_VO[s.sk[i]]); shoot(w, FACE); shoot(w, heroShot(KEYS_VO[s.sk[i]])); } }); }
        redraw((n) => n + 1);
      }
      wait.push(...Vo.fx.splice(0)); wait = wait.filter((e) => { const mine = e[2] === Vo.seat || (e[1] === "hit" && e[3] === Vo.seat); if (!mine && !NOW.has(e[1]) && e[0] > f.T + 0.6) return true; react(e, g, ui); return false; });
      g.draw(f, sec); label(g, f); board(f);
    };
    loadBoom().then((x) => new Promise((r) => { setTimeout(() => r(x), 60); })).then(({ VoScene }) => {
      if (gone) return;
      try { scene.current = stage = new VoScene(el); } catch { setState("no3d"); return; }
      sizer.current(); el.addEventListener("webglcontextlost", lost); setState("ok"); raf = requestAnimationFrame(loop);
    }, () => { if (!gone) setState("fail"); });
    return () => { gone = true; Music.rush(false); cancelAnimationFrame(raf); el.removeEventListener("webglcontextlost", lost); scene.current?.dispose(); scene.current = stage = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const seat = Vo.s ? Vo.s.ids.indexOf(me) : -1; const alive = seat >= 0 && Vo.last?.p[seat]?.alive; const mine = view.players.find((p) => p.id === me); const person = view.players.find((p) => p.id === who);
  // Tai thỏ và thanh vuốt của máy: khung nằm ngang thì mép trên của máy là mép trái của game.
  const [top, right, bottom, left] = (lie ? ["right", "bottom", "left", "top"] : ["top", "right", "bottom", "left"]).map((x) => `env(safe-area-inset-${x})`);
  const hold = (b) => ({ onPointerDown: (e) => { e.preventDefault(); const t = e.currentTarget; t.classList.add("on"); setTimeout(() => t.classList.remove("on"), 90); press(b); }, onContextMenu: (e) => e.preventDefault() });
  return createPortal(
    <div ref={root} className="boom vo fixed inset-0 z-20 overflow-hidden bg-[#1b2a52] text-white" data-testid="vo" data-state={state} data-lie={lie} data-phase={phase}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" style={still ? { filter: "blur(5px) brightness(.58)", transform: "scale(1.03)" } : undefined} role="img" aria-label="Võ đài" onAnimationEnd={(e) => e.currentTarget.classList.remove("shake")} />
      <div ref={tags} className="absolute inset-0 pointer-events-none" aria-hidden="true" /><div ref={words} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
      {fight && <>
        <Stick lie={lie} />
        <div className="absolute inset-x-0" style={{ top: `max(7px,${top})` }}><Hud view={view} me={me} size={size} cards={cards} time={time} onWho={(id) => { if (id !== me && !view.players.find((p) => p.id === id)?.bot) setWho(id); }} /></div>
        <div className="absolute" style={{ right: `max(16px,${right})`, bottom: `max(12px,${bottom})`, opacity: seat < 0 ? 0 : alive ? 1 : 0.35, pointerEvents: seat < 0 ? "none" : undefined }} data-testid="pad">
          <button type="button" aria-label="Đánh" data-testid="hit" {...hold(BUTTON.hit)} className="bt b" style={{ right: 4, bottom: 4, width: 80, height: 80, background: "#ef4444", fontSize: 25 }}>ĐÁNH</button>
          <button type="button" aria-label="Né" data-testid="dodge" ref={dodge} {...hold(BUTTON.dodge)} className="bt b" style={{ right: 96, bottom: 0, width: 58, height: 58, background: "#1d7bff", fontSize: 17 }}>NÉ</button>
          <button type="button" aria-label="Nhảy" data-testid="jump" {...hold(BUTTON.jump)} className="bt b" style={{ right: 80, bottom: 68, width: 62, height: 62, background: "#12a35a", fontSize: 17 }}>NHẢY</button>
          <button type="button" aria-label="Tuyệt chiêu" data-testid="skill" ref={ult} {...hold(BUTTON.skill)} className="bt b" style={{ right: 2, bottom: 97, width: 66, height: 66, background: "#6a3fd0", fontSize: 15 }}><span ref={special} /></button>
        </div>
        {warn > 0 && <p className="b absolute left-1/2 -translate-x-1/2 z-10 whitespace-nowrap pointer-events-none" style={{ top: 66, fontSize: 20, background: "#ef4444", border: "3px solid #0a0d18", borderRadius: 20, padding: "2px 14px 4px", boxShadow: "0 0 0 2px #fff" }} role="status" data-testid="warn">CÚI ĐẦU! BIỂN BÁO</p>}
        <ul className="absolute z-10 left-1/2 -translate-x-1/2 flex flex-col gap-1 items-center pointer-events-none" style={{ top: cut || warn ? 106 : 64 }} aria-live="polite" data-testid="news">{news.map((x) => <li key={x.at} className="rise rounded-full bg-[#0a0d18]/80 px-3 py-0.5 text-[13px] leading-snug font-extrabold whitespace-nowrap">{x.text}</li>)}</ul>
        {phase === "COUNT" && <Count view={view} lie={lie} />}
        {cut && Vo.s && <Climax key={cut.at} cut={cut} view={view} size={size} top={62} />}
        {phase === "FIGHT" && seat >= 0 && !alive && <p className="absolute left-1/2 -translate-x-1/2 bottom-3 z-10 rounded-full bg-[#0a0d18]/80 px-4 py-1 text-[14px] font-bold whitespace-nowrap pointer-events-none" role="status" data-testid="outside">Bạn hết mạng, đang xem tiếp</p>}
        {seat < 0 && Vo.s && <p className="absolute left-1/2 -translate-x-1/2 bottom-3 z-10 rounded-full bg-[#0a0d18]/80 px-4 py-1 text-[14px] font-bold whitespace-nowrap pointer-events-none" role="status" data-testid="watching">{mine?.inGame ? "Đang chờ" : "Bạn sẽ vào từ trận sau"}</p>}
      </>}
      {pick && <Pick key={view.no} view={view} me={me} ctl={ctl} size={size} />}
      {over && <>{view.end?.rows.some((r) => r.id === me && r.place === 1) && <Confetti />}<End view={view} me={me} isHost={isHost} ctl={ctl} size={size} onLeave={onLeave} onMore={() => setMore(true)} /></>}
      <div className="absolute z-10" style={{ top: `max(6px,${top})`, right: `max(6px,${right})` }}><Gear className="!bg-[#0a0d18]/55 rounded-xl" /></div>
      {person && <PersonSheet p={person} onClose={() => setWho(null)} />}
      {more && <Sheet title="Bảng điểm" onClose={() => setMore(false)}>{tierUp && <TierUp name={tierUp} />}<TitleList view={view} me={me} titles={view.end?.titles} names={VO_TITLES} /><RankList view={view} me={me} /><h3 className="font-bold mt-4 mb-2">Bảng xếp hạng phòng <span className="font-medium text-slate-300">sau {view.games} trận</span></h3><Ranking tap view={view} me={me} /></Sheet>}
      {state !== "ok" && (state === "load" ? (fight && <p className="absolute left-1/2 -translate-x-1/2 bottom-4 z-10 flex items-center gap-2 text-[14px] font-bold" role="status"><Loader2 size={18} className="animate-spin" />Đang dựng võ đài…</p>) : (
        <div className="absolute inset-0 z-30 bg-[#090D16]/80 grid place-items-center text-center p-6" role="status"><div className="max-w-xs"><p className="comic text-3xl">{state === "fail" ? "Chưa tải được võ đài" : "Máy này không vẽ được cảnh 3D"}</p><p className="mt-1 mb-4 text-slate-200">{state === "fail" ? "Mạng đang yếu. Thử lại nhé." : "Hãy mở game bằng Chrome hoặc Safari bản mới, hoặc bật tăng tốc phần cứng trong trình duyệt."}</p><Btn onClick={onRetry}>Thử lại</Btn></div></div>
      ))}
    </div>, document.querySelector(".kgl"));
}
/** Hạng võ đài của những người trong phòng có tài khoản. */
const RankList = ({ view, me }) => { const list = view.players.filter((p) => typeof p.vo === "number").sort((a, b) => b.vo - a.vo); return list.length ? (<><h3 className="font-bold mt-3 mb-2">Hạng võ đài</h3><ul className="space-y-1.5">{list.map((p) => <li key={p.id} className={`rounded-xl bg-slate-800 border-2 px-2 py-1 flex items-center gap-2 ${p.id === me ? "border-[#F59E0B]" : "border-transparent"}`}><Badge i={rankOf(p.vo)} size={40} /><b className="flex-1 min-w-0 truncate text-[15px]">{p.id === me ? `${p.name} (bạn)` : p.name}</b><span className="text-[14px] font-bold" style={{ color: NAME[rankOf(p.vo)][2] }}>{NAME[rankOf(p.vo)][0]}</span><b className="tabular-nums">{p.vo}</b></li>)}</ul></>) : null; };

export function VoGame(props) {
  const [n, setN] = useState(0); // tăng lên thì dựng lại cả cảnh
  return <Arena key={`${props.view.rid}|${n}`} {...props} onRetry={() => setN((x) => x + 1)} />;
}

/* Phần của Võ Đài Loạn Đả trong phòng chờ */
export const VoSetup = {
  min: MIN_VO, max: MAX_VO, nice: MAX_VO, minFor: (s) => (s.mode === "doi" ? 4 : MIN_VO),
  summary: ({ s }) => ({ main: `${MODES_VO[s.mode].name}, trận ${s.minutes} phút, ${LIVES} mạng`, more: [`Võ đài: ${s.arena === RANDOM_ARENA ? "mỗi trận một nơi" : ARENAS[s.arena].name}`, "Vào trận mới chọn môn phái", s.items ? "Có vũ khí rơi xuống" : "Không có vũ khí rơi", `Tối đa ${MAX_VO} người`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] }),
  Mode: ({ s, set }) => <Segment label="Cách chơi" value={s.mode} options={Object.entries(MODES_VO).map(([k, m]) => [k, m.name])} onChange={(mode) => set({ mode })} />,
  Teams: BoomSetup.Teams,
  pic: (view, p) => <span className="relative block mx-auto w-[68px] h-[68px]"><Doll i={p.avatar} color={duo(view) ? TEAMS[p.team]?.color : HUE[view.players.indexOf(p) % HUE.length]} className={`w-[68px] h-[68px] ${p.connected ? "" : "grayscale opacity-60"}`} />{typeof p.vo === "number" && <Badge i={rankOf(p.vo)} size={30} className="absolute -right-2 -bottom-1" />}</span>,
  /** Hạng võ đài của mình và lối vào tủ đồ, dùng chung với Đặt Boom. */
  Style({ mine, onOpen }) {
    const has = typeof mine.vo === "number"; const i = rankOf(mine.vo); const next = RANKS_VO[i + 1]; const [open, setOpen] = useState(false);
    return (<>
      <button type="button" onClick={() => { Sound.tap(); setOpen(true); }} data-testid="vo-rank" className={`${GLASS} shrink-0 px-3 min-h-[76px] py-1.5 flex items-center gap-3 text-left`}>
        <Badge i={i} size={64} className="shrink-0" /><span className="flex-1 min-w-0"><b className="block" style={{ color: NAME[i][2] }}>{has ? NAME[i][0] : "Hạng võ đài"}</b><span className="block text-[14px] text-slate-300">{has ? next ? `${mine.vo} điểm, còn ${next[1] - mine.vo} nữa lên ${next[0]}` : `${mine.vo} điểm, hạng cao nhất` : "Đăng nhập để có hạng riêng"}</span></span><ChevronRight className="shrink-0 text-slate-400" />
      </button>
      <button type="button" onClick={onOpen} data-testid="style" className={`${GLASS} shrink-0 px-3 min-h-[76px] py-1.5 flex items-center gap-3 text-left`}>
        <Doll i={mine.avatar} color={HUE[0]} className="w-16 h-16 shrink-0" /><span className="flex-1 min-w-0"><b className="block">Nhân vật và áo</b><span className="block text-[14px] text-slate-300">Dùng chung với Đặt Boom và BitParty</span></span><ChevronRight className="shrink-0 text-slate-400" />
      </button>
      {open && <Sheet title="Năm hạng võ đài" onClose={() => setOpen(false)}><Ladder at={has ? i : -1} /></Sheet>}
    </>);
  },
  Form({ s, set }) {
    const i = MINUTES_VO.indexOf(s.minutes);
    return (<>
      <div className="shrink-0"><p className="font-semibold mb-2">Võ đài</p><div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn võ đài">{[[RANDOM_ARENA, { name: "Mỗi trận một nơi" }], ...Object.entries(ARENAS)].map(([k, a]) => <button key={k} type="button" aria-pressed={s.arena === k} onClick={() => { Sound.tap(); set({ arena: k }); }} className={`min-h-[44px] px-3.5 rounded-full text-[15px] font-bold flex items-center gap-1.5 ${s.arena === k ? "bg-[#DCEBFC] text-[#0B0B0F]" : "bg-slate-800 text-slate-200"}`}>{k === RANDOM_ARENA && <Shuffle size={16} />}{a.name}</button>)}</div>{s.arena !== RANDOM_ARENA && <p className="mt-1.5 text-[14px] text-slate-300">{ARENAS[s.arena].about}.</p>}</div>
      <Stepper label="Mỗi trận" value={`${s.minutes} phút`} canDown={i > 0} canUp={i < MINUTES_VO.length - 1} onDown={() => set({ minutes: MINUTES_VO[i - 1] })} onUp={() => set({ minutes: MINUTES_VO[i + 1] })} />
      <Switch id="vo-items" label="Vũ khí rơi xuống" note="Dép, chảo, điếu cày, sầu riêng, ghế, nón, chổi" on={s.items} onChange={(items) => { Sound.tap(); set({ items }); }} />
    </>);
  },
};
const Ladder = ({ at }) => <ul className="space-y-2">{RANKS_VO.map(([n, pts], i) => <li key={n} className={`rounded-2xl bg-slate-800 border-2 px-2 py-1 flex items-center gap-3 ${i === at ? "border-[#F59E0B]" : "border-transparent"}`}><Badge i={i} size={72} /><span className="flex-1"><b className="block comic text-[22px] leading-tight" style={{ color: NAME[i][2] }}>{n}</b><span className="text-[14px] text-slate-300">từ {pts.toLocaleString("vi-VN")} điểm{i === at ? ", hạng của bạn" : ""}</span></span></li>)}</ul>;

export const VoRules = () => (
  <>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Từ 2 đến 4 người, mạnh ai nấy đánh hoặc 2 đấu 2. Mỗi người {LIVES} mạng, văng khỏi đài là mất một mạng. Còn lại cuối cùng thì thắng; hết giờ thì ai còn nhiều mạng hơn, rồi ít bị đánh hơn, đứng trên.</li>
      <li>Số phần trăm trên thẻ của bạn càng cao thì trúng đòn càng văng xa.</li>
      <li>Điện thoại luôn cầm ngang: ngón trái kéo để chạy, ngón phải có bốn nút. ĐÁNH một mình, hoặc giữ hướng tới, lên, xuống rồi ĐÁNH, là bốn đòn khác nhau. NHẢY bấm hai lần để nhảy đôi. NÉ thì không trúng đòn trong chốc lát.</li>
      <li>Đứng trên sàn cao, kéo xuống giữ một chút để tụt xuống. Rơi sát mép thì tự bám vào mép đài, kéo lên hoặc bấm NHẢY để leo.</li>
      <li>TUYỆT CHIÊU là đòn riêng của phái, chờ hồi rồi dùng tiếp. Thanh vàng đầy thì nút đó thành CHIÊU CUỐI: cả võ đài dừng lại trong chốc lát cho mọi người cùng xem tên chiêu, rồi chiêu bung ra.</li>
      <li>Trên máy tính: mũi tên hoặc WASD để chạy, J đánh, K hoặc phím cách nhảy, L né, I tuyệt chiêu.</li>
      <li>Trận toàn người thật có tài khoản thì tính điểm hạng. Bốn người: nhất +30, nhì +10, ba −8, bốn −15. Trận có bot không tính.</li>
    </ol>
    <h3 className="comic text-[24px] mt-5 mb-2">Tám môn phái</h3>
    <ul className="space-y-3">{KEYS_VO.map((k) => <li key={k} className="flex gap-3 rounded-2xl bg-slate-800 p-2"><span className="shrink-0 w-20 h-20 rounded-xl overflow-hidden" style={{ background: `radial-gradient(${COL[k][0]},${COL[k][1]} 60%,${COL[k][2]})` }}><img src={`vo-${k}.webp`} alt="" className="w-full" loading="lazy" /></span><span className="text-[14px] leading-snug"><b className="block text-[17px]" style={{ color: COL[k][0] }}>{SCHOOLS[k].name}</b>{SCHOOLS[k].good}. {SCHOOLS[k].bad}.<span className="block text-slate-300">Đánh: {SCHOOLS[k].moves.slice(0, 4).map((m) => m.n.toLowerCase()).join(", ")}. Tuyệt chiêu: {SCHOOLS[k].moves[4].n.toLowerCase()}.</span><span className="block text-[#FFE14D]">{SCHOOLS[k].ult.n}: {SCHOOLS[k].ult.say.toLowerCase()}.</span></span></li>)}</ul>
    <h3 className="comic text-[24px] mt-5 mb-2">Năm hạng</h3><Ladder at={-1} />
  </>
);

/** Hình trên thẻ chọn game, chụp từ chính trận đấu ở Chợ Nổi. Thay hình: ghi đè icon/the-vodai.webp, cỡ 1280x569. */
export const VoArt = ({ className = "" }) => <img src="the-vodai.webp" alt="" draggable="false" data-testid="vo-art" className={`${className} object-cover object-[50%_45%]`} />;
