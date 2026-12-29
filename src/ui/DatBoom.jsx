/*
 * Màn hình Đặt Boom. Luật ở ../game/boom.js, bàn đấu và đường mạng nhanh ở boom-may.js, khung cảnh 2.5D ở boom-canh.js (tệp riêng, chỉ tải khi chơi game này).
 * React chỉ lo bảng thông tin. Nhân vật, bom, lửa được vẽ thẳng mỗi khung hình, không qua React.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Bomb, ChevronRight, ChevronsUp, Flame, Footprints, Heart, LifeBuoy, Loader2, Shield, Skull, Sparkles, Star, Zap } from "lucide-react";
import { BOOM_TITLES, BOSSES, BOSS_SECONDS, DEATH, DROPS, ITEMS, MAPS, MAX_BOOM, MAX_ROUNDS, MIN_BOOM, MODES, RANDOM_MAP, ROUND_SECONDS, SHIRTS, TEAMS, TICK, TOP, WARN } from "../game/boom-config.js";
import { AVATARS, Alert, BotTag, Btn, Bust, GLASS, Gear, Music, PersonSheet, Ranking, Screen, Segment, Sound, Stepper, TierUp, TitleList, TopBar, buzz, useCountdown } from "./chung.jsx";
import { Confetti } from "./chuyen-dong.jsx";
import { Boom } from "./boom-may.js";
import { Clip } from "./tieng.js";
import { Doll, Foe, Mug, dressed, loadBoom } from "./boom-anh.jsx";

const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const ranked = (view) => view.players.filter((p) => p.inGame).sort((a, b) => b.pts - a.pts);
/** Màu áo của người ngồi ghế thứ i: màu đội, đấu lẻ thì mỗi người một màu. */
const tint = (i) => (Boom.s?.teams ? TEAMS[Boom.s.teams[i]]?.color : SHIRTS[i]) || "#64748b";
const shirt = (id) => tint(Boom.s ? Boom.s.ids.indexOf(id) : -1);
const duo = (view) => view.settings.mode === "doi";
const hunt = (view) => view.settings.mode === "boss";
/** Như trên nhưng dùng được cả khi không ở trong trận. */
const hue = (view, p) => (duo(view) ? TEAMS[p.team]?.color : SHIRTS[Boom.s ? Boom.s.ids.indexOf(p.id) : 0]) || SHIRTS[0];

/** Trận đấu luôn nằm ngang. Điện thoại đang đứng (thường vì khóa xoay) thì cả khung game tự nằm ngang, người chơi chỉ việc cầm ngang máy. */
const upright = () => window.innerHeight > window.innerWidth && window.matchMedia("(pointer:coarse)").matches;
export function useLie() {
  const [lie, setLie] = useState(upright);
  useLayoutEffect(() => {
    const look = () => setLie(upright());
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  useLayoutEffect(() => {
    const el = document.querySelector(".kgl");
    el.classList.toggle("lie", lie);
    return () => el.classList.remove("lie");
  }, [lie]);
  return lie;
}

export const STYLE = `
.kgl.lie{inset:auto;top:0;left:100vw;width:100vh;width:100dvh;height:100vw;transform-origin:0 0;transform:rotate(90deg)}
.boom{touch-action:none;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.boom .boom-tag{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;font-size:11px;line-height:15px;font-weight:800;padding:0 6px;border-radius:9px;color:#fff;border:2px solid #0B0B0F}
.boom .boom-pop{position:absolute;left:0;top:0;pointer-events:none;will-change:transform,opacity}
.boom .plus{animation:boomplus 1s ease-out both;font-size:15px;font-weight:900;color:#fff;-webkit-text-stroke:5px #0B0B0F;paint-order:stroke fill}
@keyframes boomplus{0%{opacity:0;transform:translate(-50%,-20%)}15%{opacity:1}75%{opacity:1}100%{opacity:0;transform:translate(-50%,-190%)}}
.boom .count{animation:boomcount .9s ease-out both}@keyframes boomcount{0%{opacity:0;transform:scale(2)}25%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0;transform:scale(.8)}}
.boom .fadeout{animation:boomfade .5s ease-in 6s forwards}@keyframes boomfade{to{opacity:0}}
.boom .storm{transition:opacity .45s}
/* Chờ xem xong vụ nổ cuối rồi mới hiện bảng kết quả. */
.boom .late{animation:boomlate .3s ease-out .9s both}@keyframes boomlate{from{opacity:0;transform:translateY(14px)}}
@media (prefers-reduced-motion:reduce){.boom .count,.boom .plus{animation-timing-function:step-end}}`;

/* ── Bảng thông tin ── */

const PANEL = "rounded-xl border-[3px] border-[#0B0B0F] bg-[#0A56C2] text-white shadow-[0_0_0_2px_#fff]";
/** Hàng người chơi: màu áo, số hiệp thắng, ai đã bị hạ. Đấu đội thì xếp theo đội. */
function Fighters({ view, me }) {
  const list = ranked(view);
  const out = (p) => !p.isAlive || (Boom.s && Boom.s.alive[Boom.s.ids.indexOf(p.id)] !== true);
  const stars = (n) => n > 0 && <span className="shrink-0 flex items-center text-[12px] font-black text-[#F59E0B]" aria-label={`Thắng ${n} hiệp`}>{n}<Star size={11} fill="currentColor" /></span>;
  const row = (p) => (
    <li key={p.id} data-who={p.id} data-out={out(p)} className={`flex items-center gap-1 rounded-lg bg-[#0B0F1A]/80 pr-1.5 border-l-[5px] ${out(p) ? "opacity-55" : ""}`} style={{ borderColor: shirt(p.id) }}>
      <Mug i={p.avatar} color={shirt(p.id)} dead={out(p)} className={`${duo(view) ? "w-[26px] h-[26px]" : "w-8 h-8"} shrink-0`} />
      <b className="flex-1 min-w-0 truncate text-[13px]">{p.id === me ? "Bạn" : p.name}</b>
      {Boom.s?.traps[Boom.s.ids.indexOf(p.id)] && <LifeBuoy size={16} color="#7DD3FC" strokeWidth={3} className="shrink-0" aria-label="Đang bị nhốt" />}
      {hunt(view) ? !out(p) && Boom.s?.lives.length > 0 && <span className="shrink-0 flex items-center text-[13px] font-black text-[#FF8A8A]" data-testid="lives" aria-label={`Còn ${Boom.s.lives[Boom.s.ids.indexOf(p.id)]} mạng`}>{Boom.s.lives[Boom.s.ids.indexOf(p.id)]}<Heart size={12} fill="currentColor" /></span> : !duo(view) && stars(p.rounds)}
    </li>
  );
  if (!duo(view)) return <ul className="flex flex-col gap-1" aria-label="Người chơi">{list.map(row)}</ul>;
  return TEAMS.map((t, k) => {
    const team = list.filter((p) => p.team === k);
    return (
      <section key={k} aria-label={t.name} data-team={k}>
        <h3 className="flex items-center justify-between rounded-lg px-2 mb-1 text-[13px] leading-5 font-black border-2 border-[#0B0B0F]" style={{ background: t.color }}>{t.name}{stars(Math.max(0, ...team.map((p) => p.rounds)))}</h3>
        <ul className="flex flex-col gap-1">{team.map(row)}</ul>
      </section>
    );
  });
}
const RINGS = { bomb: "#1f6fe0", fire: "#ff6a1f", speed: "#ffcf2e", shield: "#18b87c", kick: "#a855f7", pierce: "#ef4444" }; // giống RING ở boom-map.js
const LOOK = { bomb: [Bomb, "#8FC1F5"], fire: [Flame, "#FF8A3D"], speed: [Zap, "#FFD84D"], shield: [Shield, "#34D399"], kick: [Footprints, "#C4A0FF"], pierce: [ChevronsUp, "#FF8A8A"] };
function Stats() {
  const s = Boom.stats;
  if (!s) return null;
  return (
    <ul className="grid grid-cols-3 gap-1" aria-label="Chỉ số của bạn" data-testid="stats">
      {Object.entries(LOOK).filter(([k]) => TOP[k] > 1 || s[k]).map(([k, [Icon, color]]) => (
        <li key={k} data-stat={k} className={`flex items-center justify-center gap-0.5 rounded-lg bg-[#0B0F1A]/80 min-w-[38px] h-7 px-1 text-[14px] font-black tabular-nums ${s[k] >= TOP[k] && TOP[k] > 1 ? "text-[#F59E0B]" : ""}`} aria-label={`${ITEMS[k].name}: ${s[k]}`}>
          <Icon size={16} color={color} strokeWidth={2.8} />{TOP[k] > 1 && s[k]}
        </li>
      ))}
    </ul>
  );
}

/* ── Điều khiển ── */

/** Cần điều khiển nổi: đặt ngón cái ở đâu trong vùng này thì cần hiện ở đó. */
function Stick({ lie }) {
  const box = useRef(null);
  const base = useRef(null);
  const knob = useRef(null);
  const hold = useRef(null);
  const show = (x, y, dx, dy) => {
    base.current.style.transform = x === null ? "" : `translate(${x}px,${y}px) translate(-50%,-50%)`;
    base.current.dataset.on = x !== null;
    base.current.className = x === null ? IDLE : HELD;
    knob.current.style.transform = `translate(${dx}px,${dy}px)`;
  };
  const at = (e) => (lie ? [e.clientY, window.innerWidth - e.clientX] : [e.clientX, e.clientY]); // khung nằm ngang thì trục của ngón tay cũng xoay theo
  const move = (e) => {
    const h = hold.current;
    if (!h || e.pointerId !== h.id) return;
    const [x, y] = at(e); let dx = x - h.x; let dy = y - h.y;
    const far = Math.hypot(dx, dy);
    if (far > 60) { h.x += dx * (1 - 60 / far); h.y += dy * (1 - 60 / far); dx *= 60 / far; dy *= 60 / far; } // kéo quá xa thì cả cần đi theo ngón tay
    const ax = Math.abs(dx); const ay = Math.abs(dy);
    // Phải lệch hẳn mới đổi trục, để ngón tay run không làm nhân vật rẽ lung tung.
    if (Math.max(ax, ay) > 11) h.side = h.side === "x" ? (ay > ax * 1.25 ? "y" : "x") : h.side === "y" ? (ax > ay * 1.25 ? "x" : "y") : ax > ay ? "x" : "y";
    const X = dx > 0 ? 2 : 4; const Y = dy > 0 ? 3 : 1;
    if (Math.max(ax, ay) <= 11) { h.side = ""; Boom.steer(0); } else if (h.side === "x") Boom.steer(X, ay > far * 0.38 ? Y : 0); else Boom.steer(Y, ax > far * 0.38 ? X : 0);
    show(h.x - h.left, h.y - h.top, dx, dy);
  };
  const down = (e) => {
    if (hold.current) return;
    e.preventDefault();
    const [x, y] = at(e); const { offsetLeft: left, offsetTop: top } = box.current;
    hold.current = { id: e.pointerId, x, y, left, top, side: "" };
    try { box.current.setPointerCapture(e.pointerId); } catch { /* máy cũ */ }
    show(x - left, y - top, 0, 0);
  };
  const up = (e) => { if (hold.current?.id !== e.pointerId) return; hold.current = null; Boom.steer(0); show(null, 0, 0, 0); };
  useEffect(() => () => Boom.steer(0), []);
  return (
    <div ref={box} data-testid="stick" className="absolute left-0 bottom-0 w-[44%] h-[72%]" style={{ touchAction: "none" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={base} className={IDLE}><div ref={knob} className="w-14 h-14 rounded-full bg-[#DCEBFC] border-[3px] border-[#0B0B0F]" /></div>
    </div>
  );
}
const RIM = "pointer-events-none w-[124px] h-[124px] rounded-full grid place-items-center bg-[#0B0F1A]/45 border-[3px] border-white/70";
const IDLE = `absolute left-4 bottom-4 opacity-70 ${RIM}`;
const HELD = `absolute left-0 top-0 ${RIM}`;

const press = (f) => ({ onPointerDown: (e) => { e.preventDefault(); f(); }, onContextMenu: (e) => e.preventDefault() });
const drop = () => { if (Boom.outside ? Boom.toss() : Boom.drop()) { Clip.play("dat-bom") || Sound.drop(); buzz(15); } };
const kick = () => { Boom.kick(); };
function Buttons({ off, cool }) {
  const out = Boom.outside;
  return (
    <div className={`flex items-end justify-end gap-3 pointer-events-auto ${off ? "opacity-40" : ""}`}>
      {!!Boom.stats?.kick && !out && <button type="button" data-testid="kick" aria-label="Đá bom" {...press(kick)} className="w-[66px] h-[66px] rounded-full bg-[#8B5CF6] border-[3px] border-[#0B0B0F] shadow-[0_0_0_3px_#fff] grid place-items-center active:scale-90 transition-transform" style={{ touchAction: "none" }}><span className="grid place-items-center"><Footprints size={24} /><b className="text-[11px] leading-none">ĐÁ</b></span></button>}
      <button type="button" data-testid="drop" aria-label={out ? "Ném bom vào bàn" : "Đặt bom"} {...press(drop)} className="relative overflow-hidden w-[94px] h-[94px] rounded-full bg-[#EF4444] border-[4px] border-[#0B0B0F] shadow-[0_0_0_3px_#fff] grid place-items-center active:scale-90 transition-transform" style={{ touchAction: "none" }}><span className="grid place-items-center"><Bomb size={42} fill="#0B0B0F" /><b className="comic text-[17px] leading-none">{out ? "NÉM BOM" : "ĐẶT BOM"}</b></span>{out && <b ref={cool} className="absolute inset-0 grid place-items-center bg-[#0B0B0F]/75 comic text-[40px] tabular-nums" data-testid="cool" hidden />}</button>
    </div>
  );
}
const KEYS = { ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3, ArrowLeft: 4, KeyA: 4 };
/** Bàn phím trên máy tính: phím bấm sau được ưu tiên, phím bấm trước làm hướng phụ. */
function useKeys() {
  useEffect(() => {
    let held = [];
    const go = () => Boom.steer(held[0] || 0, held[1] || 0);
    const busy = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
    const down = (e) => {
      if (busy(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const d = KEYS[e.code];
      if (!d && !["Space", "KeyK", "ShiftLeft", "ShiftRight"].includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (d) { held = [d, ...held.filter((x) => x !== d)]; go(); } else if (e.code === "Space") drop(); else kick();
    };
    const up = (e) => { const d = KEYS[e.code]; if (d) { held = held.filter((x) => x !== d); go(); } };
    const halt = () => { held = []; Boom.halt(); };
    const hide = () => { if (document.hidden) halt(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", halt); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", halt); document.removeEventListener("visibilitychange", hide); };
  }, []);
}

/* ── Trận đấu ── */

function CountDown({ view }) {
  const left = useCountdown(view);
  const n = Math.max(1, Math.ceil(left || 0));
  useEffect(() => { Sound.tick(n < 2); }, [n]);
  return <p key={n} className="count comic title text-[110px] leading-none" role="status">{n}</p>;
}
const WHY = { time: "Hết giờ!", last: "Người sống sót cuối cùng", none: "Không ai sống sót" };
const teamSays = { time: "Hết giờ! Hơn về số người còn sống hoặc số lần hạ.", last: "Đội kia đã bị hạ hết", none: WHY.none };
/** Hết một hiệp đánh boss. */
function BossResult({ view, me }) {
  const { boss, hp, why, rows } = view.show;
  const left = useCountdown(view);
  const last = view.round >= view.settings.rounds;
  const { name } = BOSSES[view.map];
  const won = boss === "win";
  return (
    <div className="late absolute inset-0 z-20 bg-[#090D16]/65 grid place-items-center p-3" data-testid="round-result" data-boss={boss}>
      <div className="sticker rounded-3xl bg-[#0F172A] w-full max-w-[420px] max-h-full overflow-y-auto noscroll p-4">
        <div className="flex items-center gap-3">
          <Foe k={view.map} className={`w-20 h-20 shrink-0 ${won ? "grayscale" : ""}`} />
          <div className="min-w-0 flex-1"><h2 className="comic text-[28px] leading-tight text-[#F59E0B]">{won ? `Hạ được ${name}!` : `${name} thắng rồi`}</h2><p className="text-[14px] font-semibold text-slate-200">{won ? "Cả nhóm cùng thắng." : `${why === "time" ? "Hết giờ!" : "Cả nhóm đã hết mạng."} Boss còn ${hp}% máu.`}</p></div>
        </div>
        <ol className="mt-3 grid gap-1">
          {rows.map((r) => ({ ...r, p: view.players.find((p) => p.id === r.id) })).filter((r) => r.p).sort((a, b) => b.kills - a.kills).map(({ p, kills, alive }) => (
            <li key={p.id} data-who={p.id} className={`flex items-center gap-1.5 rounded-xl bg-slate-800 px-1.5 py-0.5 border-2 ${p.id === me ? "border-[#F59E0B]" : "border-transparent"}`}>
              <Mug i={p.avatar} color={hue(view, p)} dead={!alive} className="w-7 h-7 shrink-0" /><b className="flex-1 min-w-0 truncate text-[14px]">{p.id === me ? "Bạn" : p.name}</b>
              <span className="text-[13px] text-slate-300 whitespace-nowrap">trừ {kills} máu</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-center text-[14px] font-semibold text-slate-200">{last ? "Sắp tổng kết ván" : `Boss ${view.round + 1}/${view.settings.rounds} xuất hiện sau ${Math.ceil(left || 0)} giây`}</p>
      </div>
    </div>
  );
}
function RoundResult({ view, me }) {
  const { by, team, why, rows } = view.show;
  const crew = team === null || team === undefined ? null : TEAMS[team];
  const find = (id) => view.players.find((p) => p.id === id);
  const win = find(by);
  const left = useCountdown(view);
  const last = view.round >= view.settings.rounds;
  return (
    <div className="late absolute inset-0 z-20 bg-[#090D16]/65 grid place-items-center p-3" data-testid="round-result">
      <div className="sticker rounded-3xl bg-[#0F172A] w-full max-w-[420px] max-h-full overflow-y-auto noscroll p-4">
        <div className="flex items-center gap-3">
          {crew ? <div className="flex shrink-0">{view.players.filter((p) => p.inGame && p.team === team).map((p) => <Mug key={p.id} i={p.avatar} color={hue(view, p)} className="w-14 h-14 -mr-3" />)}</div> : win ? <Mug i={win.avatar} color={hue(view, win)} className="w-16 h-16 shrink-0" /> : <Skull size={46} className="shrink-0 text-slate-300" />}
          <div className={`min-w-0 flex-1 ${crew ? "pl-3" : ""}`}><h2 className="comic text-[28px] leading-tight truncate text-[#F59E0B]">{crew ? `${crew.name} thắng hiệp ${view.round}!` : win ? `${by === me ? "Bạn" : win.name} thắng hiệp ${view.round}!` : `Hiệp ${view.round} hòa`}</h2><p className="text-[14px] font-semibold text-slate-200">{crew ? teamSays[why] : why === "time" ? `${WHY.time} ${win ? "Hạ nhiều người nhất." : "Hai bên bằng nhau."}` : WHY[why]}</p></div>
        </div>
        <ol className="mt-3 grid gap-1">
          {rows.map((r) => ({ ...r, p: find(r.id) })).filter((r) => r.p).sort((a, b) => b.p.pts - a.p.pts).map(({ p, kills }) => (
            <li key={p.id} data-who={p.id} className={`flex items-center gap-1.5 rounded-xl bg-slate-800 px-1.5 py-0.5 border-2 ${p.id === me ? "border-[#F59E0B]" : "border-transparent"}`}>{duo(view) && <span className="w-2.5 h-7 rounded-full shrink-0" style={{ background: TEAMS[p.team]?.color }} aria-label={TEAMS[p.team]?.name} />}
              <Mug i={p.avatar} color={hue(view, p)} className="w-7 h-7 shrink-0" /><b className="flex-1 min-w-0 truncate text-[14px]">{p.id === me ? "Bạn" : p.name}</b>
              <span className="text-[13px] text-slate-300 whitespace-nowrap">hạ {kills}</span><b className="flex items-center text-[14px] text-[#F59E0B] tabular-nums" aria-label={`Thắng ${p.rounds} hiệp`}>{p.rounds}<Star size={13} fill="currentColor" /></b>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-center text-[14px] font-semibold text-slate-200">{last ? "Sắp tổng kết ván" : `Hiệp ${view.round + 1}/${view.settings.rounds} bắt đầu sau ${Math.ceil(left || 0)} giây`}</p>
      </div>
    </div>
  );
}

function Arena({ view, me, onRetry }) {
  const { phase } = view;
  const root = useRef(null);
  const canvas = useRef(null);
  const free = useRef(null);
  const tags = useRef(null);
  const pops = useRef(null);
  const time = useRef(null);
  const sand = useRef(null);
  const cry = useRef(null);
  const cool = useRef(null);
  const life = useRef(null);
  const now = useRef(view);
  now.current = view;
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [state, setState] = useState("load"); // load | ok | fail (chưa tải được) | no3d
  const [, redraw] = useState(0);
  const [news, setNews] = useState([]); // ai vừa hạ ai
  const lie = useLie();
  useKeys();
  useLayoutEffect(() => { Boom.use(me, phase === "FIGHT"); }, [me, phase]);
  useEffect(() => { Boom.onChange = () => redraw((n) => n + 1); redraw((n) => n + 1); return () => { Boom.onChange = () => {}; }; }, []);
  useLayoutEffect(() => {
    const look = () => { const { offsetWidth: w, offsetHeight: h } = root.current; setSize((s) => (s.w === w && s.h === h ? s : { w, h })); };
    look();
    const see = new ResizeObserver(look);
    see.observe(root.current);
    return () => see.disconnect();
  }, []);
  const scene = useRef(null);
  const fit = () => {
    // Đo bằng offset vì nó không đổi khi khung bị xoay.
    const { offsetLeft: l, offsetTop: t, offsetWidth: w, offsetHeight: h } = free.current;
    scene.current?.resize(root.current.offsetWidth, root.current.offsetHeight, [l, t, l + w, t + h]);
  };
  useLayoutEffect(() => {
    fit();
    const see = new ResizeObserver(fit); // bảng thông tin cao lên hay thấp xuống thì bàn đấu co theo
    see.observe(free.current);
    return () => see.disconnect();
  }, [size, state]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0; let gone = false; let last = 0; let key = ""; let shown = -1; let met = "";
    const lost = (e) => { e.preventDefault(); onRetry(); }; // máy thu hồi bộ nhớ đồ họa, thường là sau khi chuyển ứng dụng: dựng lại từ đầu
    const el = canvas.current;
    const pop = (kind, text, c, r, y) => {
      if (pops.current.childElementCount > 8) return;
      const [px, py] = scene.current.at(c, r, y);
      const box = document.createElement("div"); box.className = "boom-pop"; box.style.transform = `translate(${px}px,${py}px)`;
      const t = document.createElement("div"); t.className = kind; t.textContent = text;
      t.onanimationend = () => box.remove();
      box.append(t); pops.current.append(box);
    };
    const nameOf = (i) => { const id = Boom.s.ids[i]; return id === now.current.players.find((p) => p.id === id)?.id && id === Boom.me ? "Bạn" : now.current.players.find((p) => p.id === id)?.name || "Đã rời"; };
    const tell = (text) => {
      const at = Date.now() + Math.random();
      setNews((l) => [...l.slice(-2), { at, text }]);
      setTimeout(() => { if (!gone) setNews((l) => l.filter((x) => x.at !== at)); }, 3000);
    };
    const pal = (i) => { const t = Boom.s.teams; if (Boom.s.boss) return i !== Boom.seat && Boom.seat >= 0; return !!t && i !== Boom.seat && t[i] === t[Boom.seat]; };
    /** Câu báo giữa màn hình: giờ tử thần, hoặc đặc sản sắp tới. */
    let mood = { mad: 0, soft: 0, was: "" }; // boss vừa nổi điên lúc nào, đã nhắc người chơi mấy lần
    const shout = (f) => {
      const { s } = Boom; const z = f.boss;
      if (z) {
        const now = performance.now(); if (z.soft && mood.was !== z.act && Boom.on && z.act !== "chao") mood.soft++; mood.was = z.act;
        life.current.style.width = `${Math.max(0, z.hp / z.max) * 100}%`; life.current.parentElement.dataset.hp = `${z.hp}/${z.max}`; life.current.style.background = z.mad ? "#FF5A1F" : "#EF4444";
        const say = !Boom.on || z.hp <= 0 ? "" : mood.mad > now ? `${BOSSES[s.map].name} nổi điên!` : z.soft && mood.soft < 4 && mood.soft > 0 ? "Boss đang mệt, đặt bom mau!" : "";
        const text = life.current.nextSibling; const show = say || BOSSES[s.map].name;
        if (text.textContent !== show) { text.textContent = show; text.classList.toggle("text-[#FFE14D]", !!say); }
        return;
      }
      const say = !Boom.on ? "" : f.left <= DEATH + WARN && f.left > DEATH - 50 ? "Giờ tử thần! Chạy vào giữa!" : f.sp && f.beat < f.sp.at ? MAPS[s.map]?.show.warn : "";
      if (cry.current.textContent !== say) { cry.current.textContent = say; cry.current.hidden = !say; if (say && f.left <= DEATH + WARN) Sound.turn(); }
    };
    /** Bão cát: chỉ còn thấy rõ quanh mình. Người đã bị loại thì chỉ thấy cát bay thoáng qua. */
    const storm = (f) => {
      const on = Boom.on && Boom.s.map === "mui-ne" && f.sp && f.beat >= f.sp.at;
      const el = sand.current; el.style.opacity = !on ? 0 : Boom.live || Boom.stuck ? 1 : 0.35;
      if (!on) return;
      const g = scene.current; const p = f.ps[Boom.seat]; const [x, y] = p?.alive ? g.at(p.x, p.y, 0.5) : g.at((Boom.s.w - 1) / 2, (Boom.s.h - 1) / 2); const cell = g.eye.ppu;
      el.style.background = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px, rgba(238,184,106,0) ${(cell * 2.3).toFixed(0)}px, rgba(231,168,86,.8) ${(cell * 3.5).toFixed(0)}px, rgba(222,154,72,.97) ${(cell * 4.8).toFixed(0)}px)`;
    };
    const play = (f) => {
      const { s } = Boom; const g = scene.current;
      let bricks = false; let bangs = 0;
      for (const [what, a, b, how] of Boom.fx.splice(0)) {
        if (what === "f") { g.blast(a); bangs++; }
        else if (what === "b") { bricks = true; g.poof(a % s.w, Math.floor(a / s.w), 5); }
        else if (what === "q") g.poof(a % s.w, Math.floor(a / s.w), 5);
        else if (what === "w" || what === "m") Sound.tick(true);
        else if (what === "a") Clip.play("boss-danh"); // đòn vừa giáng xuống, hoặc xe bắt đầu húc
        else if (what === "y") { g.slam(a, b); Sound.boom(0.5); buzz(30); }
        else if (what === "k") g.poof(a, b, 8);
        else if (what === "z") { if (g.foe) g.foe.punch = 1; Clip.play("boss-dau") || Sound.pick(); if (f.boss) pop("plus", b > 1 ? `-${a} x2` : `-${a}`, f.boss.x, f.boss.y, 2.6); }
        else if (what === "v") { mood.mad = performance.now() + 2200; g.slam([], "rung"); Clip.play("boss-gian") || Sound.down(); buzz([60, 40, 60]); }
        else if (what === "k!") { g.slam([], "rung"); g.poof(a, b, 14); Sound.boom(1); buzz([80, 40, 160]); }
        else if (what === "h") { if (a !== Boom.seat) Sound.drop(); }
        else if (what === "t") { if (a === Boom.seat) { Clip.play("bi-nhot") || Sound.down(); buzz([80, 40, 80]); } else if (pal(a)) { Sound.tick(true); buzz(40); } }
        else if (what === "r") { g.poof(f.ps[a].x, f.ps[a].y, 8); if (b >= 0) tell(`${nameOf(b)} cứu ${nameOf(a)}`); else if (s.boss) tell(`${nameOf(a)} mất một mạng`); if (a === Boom.seat) Clip.stop("bi-nhot"); if (a === Boom.seat || b === Boom.seat) { Clip.play("vo-bong") || Sound.open(); buzz(40); } }
        else if (what === "g") { bricks = true; g.crumble(a); }
        else if (what === "s") { g.poof(f.ps[a].x, f.ps[a].y, 8); if (a === Boom.seat) { Sound.open(); buzz(60); } }
        else if (what === "n") { if (a === Boom.seat) { Clip.play("nhat-do") || Sound.pick(); pop("plus", MAPS[s.map]?.items[b] ? `${MAPS[s.map].items[b]}: ${ITEMS[b].name.toLowerCase()}` : ITEMS[b].name, f.ps[a].x, f.ps[a].y, 1.4); } }
        else if (what === "d") {
          g.poof(f.ps[a].x, f.ps[a].y, 8);
          tell(s.boss ? `${nameOf(a)} hết mạng` : how === 2 ? `${nameOf(a)} dính tường lửa` : b === a ? `${nameOf(a)} dính bom của mình` : b < 0 ? `${nameOf(a)} bị loại` : `${nameOf(b)} hạ ${nameOf(a)}`);
          if (a === Boom.seat) Clip.stop("bi-nhot");
          if (!Clip.play("bi-loai", a === Boom.seat ? 1 : 0.6) && a === Boom.seat) Sound.down(); // ai bị loại cũng nghe, người khác thì nhỏ hơn
          if (a === Boom.seat) { buzz([120, 60, 200]); }
        }
      }
      if (bangs) { Sound.boom(Math.min(1, 0.55 + bangs * 0.15)); buzz(25); }
      if (bricks) g.blocks(s.grid);
    };
    const loop = (t) => {
      if (!tags.current) return; // vừa rời trận, khung đã gỡ khỏi trang
      raf = requestAnimationFrame(loop);
      const dt = Math.min(1000, t - (last || t)); last = t;
      const f = Boom.frame(performance.now(), dt);
      if (!f) return;
      const { s } = Boom; const g = scene.current;
      if (s.key !== key) {
        key = s.key;
        const list = now.current.players;
        mood = { mad: 0, soft: 0, was: "" };
        g.load({ w: s.w, h: s.h, map: s.map, grid: s.grid, boss: !!s.boss }, s.ids.map((id, i) => { const a = list.find((x) => x.id === id)?.avatar ?? i; return { ...dressed(a), color: tint(i) }; }));
        Boom.fx = [];
        // Boss xuất hiện: mỗi con cười một lần lúc đếm ngược. Tải lại trang giữa trận thì thôi.
        if (s.boss && met !== Boom.k) { met = Boom.k; if (now.current.phase === "COUNT") Clip.load("boss-hien").then(() => { if (!gone && now.current.phase === "COUNT") Clip.play("boss-hien"); }); }
        tags.current.replaceChildren(...s.ids.map((id, i) => { const tag = document.createElement("span"); tag.className = "boom-tag"; tag.dataset.name = (list.find((x) => x.id === id)?.name || "").slice(0, 10); tag.style.background = id === Boom.me ? "#F59E0B" : `color-mix(in srgb, ${tint(i)} 72%, #0B0B0F)`; if (id === Boom.me) tag.style.color = "#0B0B0F"; return tag; }));
      }
      play(f); shout(f); storm(f);
      // 30 giây cuối đổi sang nhạc gay cấn. Hết hiệp hoặc boss đã gục thì về lại nhạc thường.
      const hot = Boom.on && f.left <= DEATH && f.left > 0 && !(f.boss && f.boss.hp <= 0);
      if (hot !== (Music.mode === "rush")) Music.rush(hot);
      if (cool.current) { const n = Math.ceil((Boom.cool * TICK) / 1000); cool.current.hidden = !n; if (n) cool.current.textContent = n; }
      g.draw(f, Math.min(100, dt) / 1000);
      const { offsetLeft: l, offsetTop: top, offsetWidth: w, offsetHeight: h } = free.current;
      f.ps.forEach((p, i) => {
        const tag = tags.current.children[i];
        if (!tag) return;
        const seen = p.alive || (p.out && g.heroes[i]?.fall > 0.9);
        tag.style.display = seen ? "" : "none";
        const name = p.me ? "Bạn" : tag.dataset.name; const text = p.trap ? `${pal(i) ? `Cứu ${name}!` : name} ${Math.ceil((p.trap.left * TICK) / 1000)}` : name;
        if (tag.textContent !== text) tag.textContent = text;
        if (seen) {
          let [x, y] = p.alive ? g.at(p.x, p.y, p.trap ? 2.1 : 1.98) : g.at(p.out.x, p.out.y, p.out.d === 3 ? 1.05 : 1.95); y = Math.max(top + 9, y);
          // Ở ngoài khung hình thì thẻ tên nằm ở mép màn hình, để biết người đó ở phía nào.
          const out = g.roam && (x < l || x > l + w || y > top + h + 24);
          if (g.roam) { x = Math.max(l + 24, Math.min(l + w - 24, x)); y = Math.min(top + h - 10, y); }
          tag.style.opacity = out ? 0.75 : 1;
          tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
        }
      });
      const sec = Math.max(0, Math.ceil((s.left * TICK) / 1000));
      if (sec !== shown && time.current) {
        shown = sec; time.current.textContent = clock(sec); time.current.dataset.hot = sec <= 10; time.current.classList.toggle("text-[#FF8A8A]", sec <= 10);
        if (sec <= 10 && sec > 0 && Boom.on) Sound.tick(sec < 4);
      }
    };
    loadBoom().then(({ BoomScene }) => {
      if (gone) return;
      try { scene.current = new BoomScene(el); } catch { setState("no3d"); return; }
      el.addEventListener("webglcontextlost", lost);
      fit();
      setState("ok");
      raf = requestAnimationFrame(loop);
    }, () => { if (!gone) setState("fail"); });
    return () => { gone = true; Music.rush(false); cancelAnimationFrame(raf); el.removeEventListener("webglcontextlost", lost); scene.current?.dispose(); scene.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = view.players.find((p) => p.id === me);
  const seated = !!Boom.s?.ids.includes(me);
  const outside = phase === "FIGHT" && Boom.outside;
  const stuck = phase === "FIGHT" && Boom.stuck;
  const out = phase === "FIGHT" && !Boom.live && !outside;
  const head = (
    <div className={`${PANEL} px-3 py-1 text-center`}>
      <b ref={time} className="comic block text-[28px] leading-none tabular-nums" role="timer" data-testid="clock">{clock(hunt(view) ? BOSS_SECONDS : view.settings.roundSec)}</b>
      <span className="block text-[12px] font-bold leading-tight whitespace-nowrap">{hunt(view) ? "Boss" : "Hiệp"} {view.round}/{view.settings.rounds}</span>
    </div>
  );
  // Tai thỏ và thanh vuốt của máy: khung nằm ngang thì mép trên của máy là mép trái của game.
  const [top, right, bottom, left] = (lie ? ["right", "bottom", "left", "top"] : ["top", "right", "bottom", "left"]).map((x) => `env(safe-area-inset-${x})`);
  const pad = { paddingTop: `max(6px,${top})`, paddingBottom: `max(8px,${bottom})`, paddingLeft: `max(6px,${left})`, paddingRight: `max(6px,${right})` };
  const side = size.w > 1000 ? 210 : Math.max(112, Math.min(150, size.w * 0.17));
  return createPortal(
    <div ref={root} className="boom fixed inset-0 z-20 overflow-hidden bg-[#143a78] text-white" data-testid="arena" data-state={state} data-lie={lie}>
      <style>{STYLE}</style>
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" role="img" aria-label="Bàn đấu" />
      <div ref={tags} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
      <div ref={pops} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
      <div ref={sand} className="storm absolute inset-0 pointer-events-none" style={{ opacity: 0 }} aria-hidden="true" data-testid="storm" />
      <Stick lie={lie} />
      <div className="absolute inset-0 flex pointer-events-none" style={pad}>
        <div className="shrink-0 flex flex-col gap-1.5" style={{ width: side }}><div className="flex pointer-events-auto"><Gear /></div><Fighters view={view} me={me} /></div>
        <div className="flex-1 min-w-0 flex flex-col">
          {hunt(view) && BOSSES[view.map] && <div className="shrink-0 mx-auto w-full max-w-[440px] h-7 mb-1 relative rounded-full overflow-hidden border-[3px] border-[#0B0B0F] bg-[#0B0F1A] shadow-[0_0_0_2px_#fff]" data-testid="boss-hp"><i ref={life} className="absolute inset-y-0 left-0 bg-[#EF4444] transition-[width] duration-200" style={{ width: "100%" }} /><b className="comic absolute inset-0 grid place-items-center text-[17px] leading-none whitespace-nowrap" role="status" data-testid="boss-says" /></div>}
          <div ref={free} className="flex-1 min-h-0" />
        </div>
        <div className="shrink-0 flex flex-col justify-between gap-2" style={{ width: side }}><div className="flex flex-col gap-2">{head}<Stats /></div><Buttons off={out || !seated} cool={cool} /></div>
      </div>
      <ul className="absolute z-10 flex flex-col gap-1 items-end text-right pointer-events-none" style={{ top: 118, right: pad.paddingRight, width: side }} aria-live="polite" data-testid="news">
        {news.map((x) => <li key={x.at} className="rise rounded-xl bg-[#0B0B0F]/80 px-2.5 py-0.5 text-[13px] leading-snug font-bold">{x.text}</li>)}
      </ul>
      <p ref={cry} className="absolute left-1/2 -translate-x-1/2 z-10 rounded-full border-[3px] border-[#0B0B0F] bg-[#EF4444] shadow-[0_0_0_2px_#fff] px-4 py-0.5 comic text-[22px] whitespace-nowrap pointer-events-none" style={{ top: 10 }} role="status" data-testid="cry" hidden />
      {stuck && <p className="absolute left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#0B0B0F]/85 px-4 py-1.5 text-[14px] font-bold whitespace-nowrap pointer-events-none" style={{ bottom: 12 }} role="status" data-testid="stuck">{hunt(view) ? (Boom.s.ids.length > 1 ? (stuck.slips ? "Bạn bị nhốt! Đồng đội không cứu kịp thì mất một mạng" : "Mạng cuối! Chờ đồng đội chạm vào để cứu") : stuck.slips ? "Bạn bị nhốt! Mất một mạng rồi thoát ra" : "Bạn hết mạng rồi!") : stuck.slips ? "Bạn bị nhốt! Sắp tự thoát nếu đối thủ không chạm vào" : duo(view) ? "Bạn bị nhốt! Chờ đồng đội chạm vào" : "Bạn bị nhốt! Hết giờ là bị loại"}</p>}
      {outside && <p className="fadeout absolute left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#0B0B0F]/85 px-4 py-1.5 text-[14px] font-bold whitespace-nowrap pointer-events-none" style={{ bottom: 12 }} role="status" data-testid="outside">Bạn bị loại rồi. {hunt(view) ? "Đi quanh bàn và ném bom vào boss nhé!" : "Đi quanh bàn và ném bom vào nhé!"}</p>}
      {(out || !seated) && !stuck && phase !== "SCORE" && Boom.s && <p className="absolute left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#0B0B0F]/85 px-4 py-1.5 text-[14px] font-bold whitespace-nowrap pointer-events-none" style={{ bottom: 12 }} role="status" data-testid="watching">{seated || mine?.inGame ? "Bạn đã bị hạ, đang xem tiếp" : "Bạn sẽ vào đấu từ hiệp sau"}</p>}
      {phase === "COUNT" && state === "ok" && <div className="absolute inset-0 z-10 grid place-items-center pointer-events-none"><div className="text-center"><CountDown view={view} />{MAPS[view.map] && <p className="comic title text-[30px] leading-tight mb-2" data-testid="map">{hunt(view) ? BOSSES[view.map].name : MAPS[view.map].name}</p>}{MAPS[view.map] && <p className="mx-auto mb-2 max-w-[380px] rounded-xl bg-[#0B0B0F]/80 px-3 py-1 text-[14px] font-bold" data-testid="special">{hunt(view) ? `${BOSSES[view.map].about} ${BOSSES[view.map].tip}` : `${MAPS[view.map].show.name}: ${MAPS[view.map].show.about}`}</p>}{mine?.inGame && duo(view) && <p className="mx-auto mb-2 w-fit rounded-full border-[3px] border-[#0B0B0F] px-4 py-1 text-[16px] font-black" style={{ background: TEAMS[mine.team]?.color }} data-testid="my-team">Bạn ở {TEAMS[mine.team]?.name}</p>}{lie && <p className="rounded-full bg-[#0B0B0F]/80 px-3 py-1 text-[14px] font-bold">Cầm ngang điện thoại để chơi</p>}</div></div>}
      {phase === "SCORE" && view.show && (view.show.boss ? <BossResult view={view} me={me} /> : <RoundResult view={view} me={me} />)}
      {state !== "ok" && (
        <div className="absolute inset-0 z-10 bg-[#090D16]/80 grid place-items-center text-center p-6" role="status">
          {state === "load" ? <div><Loader2 size={40} className="animate-spin mx-auto text-[#F59E0B]" /><p className="comic text-3xl mt-3">Đang dựng bàn đấu…</p></div>
            : <div className="max-w-xs"><p className="comic text-3xl">{state === "fail" ? "Chưa tải được bàn đấu" : "Máy này không vẽ được cảnh 3D"}</p><p className="mt-1 mb-4 text-slate-200">{state === "fail" ? "Mạng đang yếu. Thử lại nhé." : "Hãy mở game bằng Chrome hoặc Safari bản mới, hoặc bật tăng tốc phần cứng trong trình duyệt."}</p><Btn onClick={onRetry}>Thử lại</Btn></div>}
        </div>
      )}
    </div>, document.querySelector(".kgl"));
}

const Scores = ({ view, me }) => {
  const [who, setWho] = useState(null);
  const p = view.players.find((x) => x.id === who);
  return (<>
    <ol className="space-y-1.5" data-testid="scores">
      {ranked(view).map((x, _, all) => (
        <li key={x.id} data-who={x.id} className={`relative rounded-xl bg-slate-900/80 border-2 px-2 py-1 flex items-center gap-2 ${x.id === me ? "border-[#F59E0B]" : "border-white/10"} ${x.isAlive ? "" : "opacity-50"}`}>
          {duo(view) && <span className="w-2.5 h-8 rounded-full shrink-0" style={{ background: TEAMS[x.team]?.color }} aria-label={TEAMS[x.team]?.name} />}<b className="w-5 text-center">{1 + all.filter((y) => y.pts > x.pts).length}</b><Mug i={x.avatar} color={hue(view, x)} className="w-10 h-10 shrink-0" />
          <b className="flex-1 min-w-0 truncate text-[15px]">{x.id === me ? `${x.name} (bạn)` : x.name}{x.bot && <BotTag className="ml-1 align-[1px]" />}{x.left && <span className="font-medium text-slate-300"> đã rời</span>}</b>
          <span className="text-[14px] text-slate-300 whitespace-nowrap">{hunt(view) ? `trừ ${x.kills} máu` : `hạ ${x.kills}`}</span>{!hunt(view) && <b className="flex items-center text-[#F59E0B] tabular-nums whitespace-nowrap">{x.rounds} hiệp</b>}
          {x.id !== me && !x.bot && <button type="button" aria-label={`Xem ${x.name}`} onClick={() => { Sound.tap(); setWho(x.id); }} className="absolute inset-0 rounded-xl" />}
        </li>
      ))}
    </ol>
    {p && <PersonSheet p={p} onClose={() => setWho(null)} />}
  </>);
};
function BoomEnd({ view, me, isHost, tierUp, ctl, onLeave }) {
  const won = ranked(view).filter((p) => p.won);
  const [top] = won;
  const boss = hunt(view);
  const crew = duo(view) && top && won.every((p) => p.team === top.team) ? TEAMS[top.team].name : "";
  return (<>
    <Confetti />
    <Screen
      top={<TopBar title="Tổng kết" onBack={onLeave} />}
      foot={<>
        {view.error && <Alert onClose={isHost ? () => ctl.clearError() : undefined}>{view.error}</Alert>}
        {isHost ? <div className="flex gap-3"><Btn kind="ghost" onClick={() => ctl.toLobby()}>Phòng chờ</Btn><Btn className="flex-1" onClick={() => ctl.start()}><Sparkles size={22} />Ván mới</Btn></div>
          : <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold text-slate-200`}>Chờ chủ phòng mở ván mới…</div>}
      </>}
    >
      <div className="sticker rounded-3xl mx-1 mt-1 px-4 pt-3 pb-4 shrink-0 text-center bg-[#F59E0B] text-[#0B0B0F]">
        <div className="flex justify-center -mb-1">{boss && !won.length && view.map && <Foe k={view.map} className="w-24 h-24" />}{won.slice(0, 4).map((p) => <Mug key={p.id} i={p.avatar} color={hue(view, p)} className="w-20 h-20 -mx-1" />)}</div>
        <h2 className="comic text-[clamp(26px,8vw,36px)] truncate" data-testid="winner">{boss ? (view.end.downs ? `Hạ được ${view.end.downs}/${view.end.of} boss!` : "Boss thắng rồi!") : crew ? `${crew} thắng!` : won.length ? `${won.map((p) => p.name).join(", ")} thắng!` : "Không ai thắng"}</h2>
        <p className="font-semibold">{boss ? (top ? "Cả nhóm cùng thắng ván này." : view.end.downs ? "Hạ từ một nửa số boss thì mới thắng ván." : "Rủ thêm bạn hoặc thêm bot rồi thử lại nhé.") : crew ? `${won.map((p) => p.name).join(" và ")}, thắng ${top.rounds} hiệp` : top ? `Thắng ${top.rounds} hiệp, hạ ${top.kills} người` : "Ván này chưa ai thắng hiệp nào."}</p>
      </div>
      {tierUp && <TierUp name={tierUp} />}
      <TitleList view={view} me={me} titles={view.end.titles} names={BOOM_TITLES} />
      <h3 className="font-bold mt-4 mb-2 shrink-0">Kết quả ván này</h3>
      <div className="shrink-0"><Scores view={view} me={me} /></div>
      <h3 className="font-bold mt-4 mb-2 shrink-0">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3>
      <Ranking tap view={view} me={me} />
    </Screen>
  </>);
}

export function BoomGame(props) {
  const { view, me } = props;
  const [turn, setTurn] = useState(0); // tăng lên thì dựng lại cả cảnh
  const by = view.show?.by; const mate = view.players.find((p) => p.id === me);
  const lost = mate?.inGame && (view.show?.boss === "lose" || !!by || Number.isInteger(view.show?.team)); // hòa thì không tính là thua
  const ours = view.show?.boss === "win" || by === me || (Number.isInteger(view.show?.team) && mate?.inGame && mate.team === view.show.team);
  useEffect(() => { if (view.phase === "FIGHT") { Sound.turn(); buzz(60); } else if (view.phase === "SCORE") { Clip.stop("bi-nhot"); if (ours) Clip.play("thang") || Sound.win(); else if (!lost || !Clip.play("thua")) Sound.open(); } }, [view.phase, view.no]); // eslint-disable-line react-hooks/exhaustive-deps
  if (view.phase === "END_GAME") return <BoomEnd {...props} />;
  return <Arena key={`${view.gid}|${turn}`} {...props} onRetry={() => setTurn((n) => n + 1)} />;
}

/* Phần của Đặt Boom trong phòng chờ */
export const BoomSetup = {
  min: MIN_BOOM,
  max: MAX_BOOM,
  minFor: (s) => (s.mode === "doi" ? 4 : s.mode === "boss" ? 1 : MIN_BOOM),
  nice: 4,
  summary({ s }) {
    if (s.mode === "boss") return { main: `Đánh ${s.rounds} boss, mỗi con ${clock(BOSS_SECONDS)}`, more: [`${MODES.boss}, 1 đến ${MAX_BOOM} người cùng phe`, `Boss: ${s.map === RANDOM_MAP ? "mỗi hiệp một con" : BOSSES[s.map].name}`, `Vật phẩm: ${DROPS[s.drop][0].toLowerCase()}`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] };
    return { main: `${s.rounds} hiệp, mỗi hiệp ${clock(s.roundSec)}`, more: [`${MODES[s.mode]}, tối đa ${MAX_BOOM} người`, `Bản đồ: ${s.map === RANDOM_MAP ? "mỗi hiệp một nơi" : MAPS[s.map].name}`, `Vật phẩm: ${DROPS[s.drop][0].toLowerCase()}`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] };
  },
  Mode({ s, set }) {
    return (<>
      <Segment label="Cách chơi" value={s.mode} options={Object.entries(MODES)} onChange={(mode) => set({ mode })} />
      {s.mode === "boss" && (
        <div className="shrink-0" role="group" aria-label="Chọn boss" data-testid="bosses">
          <div className="grid grid-cols-4 gap-1.5">{[[RANDOM_MAP, "Ngẫu nhiên"], ...Object.entries(BOSSES).map(([k, x]) => [k, x.name])].map(([k, name]) => (
            <button key={k} type="button" aria-pressed={s.map === k} onClick={() => { Sound.tap(); set({ map: k }); }} className={`rounded-2xl border-[3px] px-0.5 pb-1 pt-0.5 min-h-[92px] flex flex-col items-center justify-end ${s.map === k ? "bg-[#DCEBFC] text-[#0B0B0F] border-[#F59E0B]" : "bg-slate-900/80 border-white/10"}`}>
              {k === RANDOM_MAP ? <span className="flex-1 grid place-items-center"><Skull size={34} /></span> : <Foe k={k} className="w-14 h-14" />}<b className="text-[12.5px] leading-tight text-center">{name}</b>
            </button>
          ))}</div>
          <p className="mt-1.5 text-center text-[14px] text-slate-300">{s.map === RANDOM_MAP ? "Chơi một mình cũng được. Càng đông người, boss càng nhiều máu." : BOSSES[s.map].about}</p>
        </div>
      )}
    </>);
  },
  /** Chia đội ở phòng chờ, ai cũng thấy. Chạm vào mình để đổi đội; chủ phòng chạm ai cũng được. */
  Teams({ view, me, isHost, act }) {
    if (!duo(view)) return null;
    const of = (k) => view.players.filter((p) => p.team === k);
    const free = (p) => isHost || (p.id === me && (of(1 - p.team).length < of(p.team).length || of(1 - p.team).some((q) => q.bot)));
    return (
      <div className="shrink-0" data-testid="teams">
        <div className="grid grid-cols-2 gap-2">
          {TEAMS.map((t, k) => (
            <section key={k} data-team={k} aria-label={t.name} className="rounded-2xl border-[3px] p-1.5 bg-slate-900/80" style={{ borderColor: t.color }}>
              <h3 className="comic text-center text-[19px] leading-tight mb-1">{t.name}</h3>
              {of(k).map((p) => (
                <button key={p.id} type="button" disabled={!free(p)} onClick={() => { Sound.tap(); act("TEAM", p.id); }} aria-label={`${p.name}, đổi sang ${TEAMS[1 - k].name}`} className="w-full min-h-[44px] flex items-center gap-1.5 rounded-xl px-1 text-left">
                  <Mug i={p.avatar} color={hue(view, p)} className="w-9 h-9 shrink-0" /><b className="flex-1 min-w-0 truncate text-[14px]">{p.id === me ? "Bạn" : p.name}</b>{free(p) && <ArrowLeftRight size={16} className="shrink-0 text-slate-300" />}
                </button>
              ))}
              {of(k).length < 2 && Array.from({ length: 2 - of(k).length }, (_, i) => <p key={i} className="min-h-[44px] grid place-items-center text-[14px] text-slate-300">Còn trống</p>)}
            </section>
          ))}
        </div>
        <p className="mt-1.5 text-center text-[14px] text-slate-300">{isHost ? "Chạm vào một người để đổi đội cho họ." : view.players.some((p) => p.id === me && free(p)) ? "Chạm vào tên bạn để đổi đội." : "Muốn đổi đội thì nhờ chủ phòng."}</p>
      </div>
    );
  },
  /** Phòng chờ hiện cả người, đúng như khi vào trận. */
  pic: (view, p) => <Doll i={p.avatar} color={duo(view) ? TEAMS[p.team]?.color : SHIRTS[view.players.indexOf(p) % SHIRTS.length]} className={`mx-auto w-[68px] h-[68px] ${p.connected ? "" : "grayscale opacity-60"}`} />,
  /** Lối vào tủ đồ của Đặt Boom ngay trong phòng chờ. */
  Style({ mine, onOpen }) {
    return (
      <button type="button" onClick={onOpen} data-testid="style" className={`${GLASS} shrink-0 px-3 min-h-[76px] py-1.5 flex items-center gap-3 text-left`}>
        <Doll i={mine.avatar} color={SHIRTS[0]} className="w-16 h-16 shrink-0" />
        <span className="flex-1 min-w-0"><b className="block">Nhân vật, áo và bom</b><span className="block text-[14px] text-slate-300">Vẻ ngoài của bạn trong trận</span></span>
        <ChevronRight className="shrink-0 text-slate-400" />
      </button>
    );
  },
  Form({ s, set }) {
    const i = ROUND_SECONDS.indexOf(s.roundSec);
    return (<>
      {s.mode !== "boss" && <div className="shrink-0"><p className="font-semibold mb-2">Bản đồ</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn bản đồ">{[[RANDOM_MAP, { name: "Mỗi hiệp một nơi" }], ...Object.entries(MAPS)].map(([k, m]) => <button key={k} type="button" aria-pressed={s.map === k} onClick={() => { Sound.tap(); set({ map: k }); }} className={`min-h-[44px] px-3.5 rounded-full text-[15px] font-bold ${s.map === k ? "bg-[#DCEBFC] text-[#0B0B0F]" : "bg-slate-800 text-slate-200"}`}>{m.name}</button>)}</div>
      </div>}
      <Stepper label={s.mode === "boss" ? "Số boss" : "Số hiệp"} value={`${s.rounds} ${s.mode === "boss" ? "con" : "hiệp"}`} canDown={s.rounds > 1} canUp={s.rounds < MAX_ROUNDS} onDown={() => set({ rounds: s.rounds - 1 })} onUp={() => set({ rounds: s.rounds + 1 })} />
      {s.mode !== "boss" && <Stepper label="Mỗi hiệp" value={clock(s.roundSec)} canDown={i > 0} canUp={i < ROUND_SECONDS.length - 1} onDown={() => set({ roundSec: ROUND_SECONDS[i - 1] })} onUp={() => set({ roundSec: ROUND_SECONDS[i + 1] })} />}
      <div className="shrink-0"><p className="font-semibold mb-2">Vật phẩm rơi ra</p><Segment label="Vật phẩm rơi ra" value={s.drop} options={Object.entries(DROPS).map(([k, [name]]) => [k, name])} onChange={(v) => set({ drop: v })} /></div>
    </>);
  },
};

export const BoomRules = () => (
  <>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Đặt bom để phá gạch và hạ đối thủ. Người sống sót cuối cùng thắng hiệp. Hết giờ mà còn nhiều người thì ai hạ được nhiều hơn trong hiệp đó thắng, bằng nhau thì hòa.</li>
      <li>Phòng tối đa 4 người. Đội 2 đấu 2: hạ hết đội kia thì cả đội thắng hiệp, kể cả người đã bị hạ. Lửa của đồng đội không gây hại, lửa của chính mình thì có. Hết giờ thì xét đội còn nhiều người hơn, rồi tới số lần hạ.</li>
      <li>Bom nổ sau 2,6 giây, lửa lan theo bốn hướng. Vật to và nặng (nhà, thuyền, xe, đá, cột) chặn lửa. Đồ nhỏ dễ vỡ (thùng, giỏ, chum, chậu hoa) nổ tung rồi chặn lửa lại.</li>
      <li>Lửa chạm quả bom khác thì quả đó nổ theo ngay. Dính lửa là bị nhốt trong bóng vài giây, kể cả bom của chính mình.</li>
      <li>Đang bị nhốt: đồng đội chạm vào thì được cứu, đối thủ chạm vào thì bị loại. Đấu đội mà không ai cứu kịp thì bị loại. Đấu lẻ thì mỗi hiệp tự thoát được một lần.</li>
      <li>Giờ tử thần: 30 giây cuối, tường lửa khép dần từ mép vào. Chạm tường lửa là bị loại ngay, và đấu lẻ không còn tự thoát được nữa.</li>
      <li>Bị loại rồi vẫn được chơi: đứng ngoài bàn, đi vòng quanh và ném bom vào, 8 giây một quả. Kéo vào trong hoặc ra ngoài để chỉnh xa gần. Bom này chỉ nhốt người ta tạm thời, không tự loại được ai.</li>
      <li>Vừa đặt bom xong thì bước ra được, nhưng đã bước ra thì không đi xuyên qua nó nữa.</li>
      <li>Trên điện thoại: luôn cầm ngang máy, ngón trái kéo để chạy, ngón phải bấm đặt bom. Trên máy tính: phím mũi tên hoặc WASD để chạy, phím cách để đặt bom, phím K hoặc Shift để đá bom.</li>
      <li>Hết số hiệp, ai thắng nhiều hiệp nhất thì thắng ván; bằng nhau thì xét số người đã hạ. Vào giữa ván thì đấu từ hiệp sau.</li>
    </ol>
    <h3 className="comic text-[24px] mt-5 mb-2">Đánh boss</h3>
    <ul className="space-y-2 text-[15px] leading-snug list-disc pl-5 marker:text-[#F59E0B]">
      <li>1 đến 4 người cùng phe, mỗi hiệp gặp một boss trong 3 phút. Lửa bom chạm vào boss là nó mất máu. Càng đông người, boss càng nhiều máu.</li>
      <li>Ô đỏ trên sàn là chỗ boss sắp giáng đòn: chạy ra ngay. Đừng chạm vào boss, trừ lúc nó mệt.</li>
      <li>Boss có sao quay trên đầu là đang mệt: trúng bom lúc này đau gấp đôi, có 1,5 đến 3 giây.</li>
      <li>Trúng đòn thì bị nhốt trong bóng. Đồng đội chạm vào là cứu được, không ai cứu thì mất một mạng. Chơi một mình có 4 mạng, hai người mỗi người 3 mạng, ba hoặc bốn người mỗi người 2 mạng.</li>
      <li>Hết mạng vẫn được đứng ngoài ném bom vào boss. Boss còn 40% máu thì nổi điên, ra đòn nhanh hơn.</li>
      <li>Hạ từ một nửa số boss là thắng ván. Đánh boss không cộng điểm xếp hạng. Xu và nhiệm vụ chỉ tính khi có từ 3 người thật, như các ván khác.</li>
    </ul>
    <ul className="mt-3 space-y-2 text-[15px] leading-snug">{Object.entries(BOSSES).map(([k, x]) => <li key={k} className="flex items-center gap-3"><Foe k={k} className="w-16 h-16 shrink-0" /><span><b className="block">{x.name} ({MAPS[k].name})</b>{x.about} {x.tip}</span></li>)}</ul>
    <h3 className="comic text-[24px] mt-5 mb-2">Vật phẩm giấu trong đồ vỡ</h3>
    <p className="mb-2 text-[15px] text-slate-200">Mỗi bản đồ có quả bom và vật phẩm mang hình riêng. Vòng màu dưới chân vật phẩm cho biết tác dụng, nơi nào cũng giống nhau.</p>
    <ul className="space-y-2">
      {Object.entries(ITEMS).map(([k, x]) => { const [Icon, color] = LOOK[k]; return <li key={k} className="flex items-center gap-3"><span className="w-10 h-10 shrink-0 rounded-full bg-slate-800 border-[3px] grid place-items-center" style={{ borderColor: RINGS[k] }}><Icon size={22} color={color} strokeWidth={2.6} /></span><span className="text-[15px] leading-snug"><b className="block">{x.name}</b>{x.about}</span></li>; })}
    </ul>
    <h3 className="comic text-[24px] mt-5 mb-2">Đặc sản từng bản đồ</h3>
    <p className="mb-2 text-[15px] text-slate-200">Cứ khoảng 15 giây xảy ra một lần, luôn báo trước 2 giây.</p>
    <ul className="space-y-2 text-[15px] leading-snug">{Object.entries(MAPS).map(([k, m]) => <li key={k}><b className="block">{m.name}: {m.show.name.toLowerCase()}</b>{m.show.about}</li>)}</ul>
    <p className="mt-4 text-sm text-slate-300">Điểm xếp hạng: hạng nhất +3, nhì +2, ba +1, không vượt quá số người mình xếp trên. Đấu đội thì mỗi người của đội thắng được +2.</p>
  </>
);

/** Tranh trên thẻ chọn game: quả bom sắp nổ giữa hai người chơi. */
export const BoomScene = ({ className = "" }) => {
  const L = { stroke: "#0B0B0F", strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" };
  const burst = "M0 -74 L16 -44 L48 -60 L42 -26 L78 -20 L50 2 L74 32 L38 28 L34 62 L8 40 L-16 66 L-26 34 L-64 44 L-48 12 L-80 -8 L-46 -20 L-54 -54 L-18 -42 Z";
  return (
    <svg viewBox="0 0 300 170" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={i * 52 - 4} y={(i % 2) * 14 + 6} width="44" height="190" rx="5" fill="#0B0B0F" opacity=".16" />)}
      <g transform="translate(150 88)"><path d={burst} fill="#fff" stroke="#fff" strokeWidth="14" strokeLinejoin="round" transform="scale(1.12)" /><path d={burst} fill="#FF6A1F" {...L} transform="scale(1.12)" /><path d={burst} fill="#FFE14D" transform="scale(.8)" />
        <circle r="37" cy="6" fill="#20293F" {...L} /><ellipse cx="-14" cy="-10" rx="10" ry="6" fill="#8FB4E8" transform="rotate(-35 -14 -10)" /><rect x="4" y="-42" width="20" height="14" rx="3" fill="#4B93E6" {...L} transform="rotate(18 14 -35)" /><path d="M20 -42 Q32 -60 46 -48" fill="none" stroke="#0B0B0F" strokeWidth="8" strokeLinecap="round" /><path d="M20 -42 Q32 -60 46 -48" fill="none" stroke="#C9A06A" strokeWidth="4" strokeLinecap="round" /><path d="M48 -62 L52 -52 L62 -50 L53 -44 L54 -34 L46 -41 L37 -37 L41 -46 L35 -54 L45 -53 Z" fill="#fff" {...L} strokeWidth="2" /></g>
      <g transform="translate(6 42) scale(1.12)"><Bust a={{ ...AVATARS[0], shirt: SHIRTS[0] }} /></g>
      <g transform="translate(294 42) scale(-1.12 1.12)"><Bust a={{ ...AVATARS[1], shirt: SHIRTS[1] }} /></g>
    </svg>
  );
};
