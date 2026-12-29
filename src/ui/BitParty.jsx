/*
 * Màn hình BitParty. Luật ở ../game/bit.js, đường mạng nhanh ở bit-may.js, đổi trạng thái thành cảnh ở bit-dien.js, khung cảnh 2.5D ở bit-canh.js (chung tệp tải riêng với Đặt Boom).
 * React chỉ lo bảng thông tin. Nhân vật và đồ vật được vẽ thẳng mỗi khung hình, không qua React.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Heart, Loader2, Shuffle, Sparkles, Trophy } from "lucide-react";
import { BIT_TITLES, GAMES, HUE, MAX_BIT, MIN_BIT, PAINT, ROUNDS, TICK } from "../game/bit-config.js";
import { TEAMS } from "../game/boom-config.js";
import { Alert, BotTag, Btn, GLASS, Gear, Music, PersonSheet, Ranking, Sheet, Sound, Stepper, TierUp, TitleList, buzz, useCountdown } from "./chung.jsx";
import { Confetti } from "./chuyen-dong.jsx";
import { Bit } from "./bit-may.js";
import { Show, turn } from "./bit-dien.js";
import { Clip } from "./tieng.js";
import { STYLE, useLie } from "./DatBoom.jsx";
import { Doll, Mug, dressed, loadBoom } from "./boom-anh.jsx";

const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
const ranked = (view) => view.players.filter((p) => p.inGame).sort((a, b) => b.pts - a.pts);
/** Hai trò đấu đội: hai số đầu trong thông tin từng người là đội. */
const teamOf = (i) => (["bong", "keo"].includes(Bit.s?.key) ? Bit.s.x.i?.[i]?.[0] ?? null : null);
const tint = (i) => (teamOf(i) === null ? HUE[i] || "#64748b" : TEAMS[teamOf(i)].color);
/** Màu của một người: theo ghế trong trận, ngoài trận thì theo thứ tự vào phòng. */
const hue = (view, p) => { const i = Bit.s ? Bit.s.ids.indexOf(p.id) : -1; return HUE[i >= 0 ? i : view.players.indexOf(p) % HUE.length] || HUE[0]; };

const CSS = `${STYLE}
.bit [hidden]{display:none!important}
.bit .pill{display:flex;align-items:center;gap:3px;height:28px;border:2px solid #0B0B0F;border-radius:15px;font-weight:800;font-size:14px;color:#fff;text-shadow:0 1px 0 rgba(0,0,0,.5);width:max-content;min-width:58px;padding-right:8px}
.bit .tag{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;font-size:11px;line-height:15px;font-weight:800;padding:0 7px;border-radius:9px;color:#fff;border:2px solid #0B0B0F;text-shadow:0 1px 0 rgba(0,0,0,.4)}
.bit .beatring{position:absolute;left:50%;top:50%;width:100%;height:100%;border-radius:50%;border:5px solid #FFE14D;transform:translate(-50%,-50%) scale(3);pointer-events:none;opacity:0}
.bit .intro{animation:bitin .45s cubic-bezier(.2,1.4,.4,1) both}@keyframes bitin{from{opacity:0;transform:scale(.7)}}
@media (prefers-reduced-motion:reduce){.bit .intro{animation:none}}`;

/* ── Điều khiển ── */
const toDir = (x, y) => ((Math.round((Math.atan2(x, y) / (Math.PI * 2)) * 16) + 16) % 16) + 1;
const RIM = "pointer-events-none w-[112px] h-[112px] rounded-full grid place-items-center bg-[#0B1020]/35 border-[3px] border-white/50";
const IDLE = `absolute left-4 bottom-4 opacity-80 ${RIM}`; const HELD = `absolute left-0 top-0 ${RIM}`;
/** Cần điều khiển nổi, 16 hướng: đặt ngón cái ở đâu trong vùng này thì cần hiện ở đó. */
function Stick({ lie }) {
  const box = useRef(null); const base = useRef(null); const knob = useRef(null); const hold = useRef(null);
  const show = (x, y, dx, dy) => { base.current.style.transform = x === null ? "" : `translate(${x}px,${y}px) translate(-50%,-50%)`; base.current.className = x === null ? IDLE : HELD; knob.current.style.transform = `translate(${dx}px,${dy}px)`; };
  const at = (e) => (lie ? [e.clientY, window.innerWidth - e.clientX] : [e.clientX, e.clientY]); // khung nằm ngang thì trục của ngón tay cũng xoay theo
  const move = (e) => {
    const h = hold.current; if (!h || e.pointerId !== h.id) return;
    const [x, y] = at(e); let dx = x - h.x; let dy = y - h.y; const far = Math.hypot(dx, dy);
    if (far > 52) { h.x += dx * (1 - 52 / far); h.y += dy * (1 - 52 / far); dx *= 52 / far; dy *= 52 / far; } // kéo quá xa thì cả cần đi theo ngón tay
    if (far < 10) { h.d = 0; Bit.steer(0); } else {
      // Phải lệch hẳn sang hướng bên cạnh mới đổi, để ngón tay run không làm nhân vật lắc lư.
      const a = (Math.atan2(dx, dy) / (Math.PI * 2)) * 16; const off = h.d ? Math.abs(((a - (h.d - 1) + 24) % 16) - 8) : 9; if (off > 0.68) h.d = toDir(dx, dy); Bit.steer(h.d);
    }
    show(h.x - h.left, h.y - h.top, dx, dy);
  };
  const down = (e) => {
    if (hold.current) return; e.preventDefault();
    const [x, y] = at(e); const { offsetLeft: left, offsetTop: top } = box.current; hold.current = { id: e.pointerId, x, y, left, top, d: 0 };
    try { box.current.setPointerCapture(e.pointerId); } catch { /* máy cũ */ }
    show(x - left, y - top, 0, 0);
  };
  const up = (e) => { if (hold.current?.id !== e.pointerId) return; hold.current = null; Bit.steer(0); show(null, 0, 0, 0); };
  useEffect(() => () => Bit.steer(0), []);
  return (
    <div ref={box} data-testid="stick" className="absolute left-0 bottom-0 w-[44%] h-[72%]" style={{ touchAction: "none" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={base} className={IDLE}><div ref={knob} className="w-12 h-12 rounded-full bg-[#E8F1FF] border-[3px] border-[#0B0B0F]" /></div>
    </div>
  );
}
const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowRight: [1, 0], KeyD: [1, 0], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0] };
function useKeys(hit) {
  useEffect(() => {
    const held = new Set();
    const go = () => { let x = 0; let y = 0; held.forEach((k) => { x += KEYS[k][0]; y += KEYS[k][1]; }); Bit.steer(x || y ? toDir(x, y) : 0); };
    const down = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.ctrlKey || e.metaKey || e.altKey) return;
      const act = ["Space", "KeyK", "Enter"].includes(e.code) && !(e.code === "Enter" && e.target?.tagName === "BUTTON");
      if (!KEYS[e.code] && !act) return;
      e.preventDefault(); if (e.repeat) return;
      if (act) hit(); else { held.add(e.code); go(); }
    };
    const up = (e) => { if (held.delete(e.code)) go(); };
    const halt = () => { held.clear(); Bit.halt(); }; const hide = () => { if (document.hidden) halt(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", halt); document.addEventListener("visibilitychange", hide);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", halt); document.removeEventListener("visibilitychange", hide); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

/* ── Bảng thông tin ── */
/** Con số riêng của trò, hiện cạnh điểm: tim, xu, số lần qua… */
const live = (i) => { const { s } = Bit; if (!s) return null; const v = s.x.i?.[i]; if (s.key === "mua" || s.key === "dep") return { hearts: Math.max(0, v?.[0] ?? 0) }; if (["xu", "quan", "nhay", "duong", "vit", "chuot"].includes(s.key)) return { n: v?.[0] ?? 0 }; if (s.key === "to" && s.own) { let n = 0; s.own.forEach((o) => { if (o === i) n++; }); return { n: `${Math.round((n / (PAINT.w * PAINT.h)) * 100)}%` }; } if (s.key === "dua") return { n: `${Math.min(4, Math.floor((s.x.o?.[i] || 0) / 100) + 1)}/4` }; return null; };
function Fighters({ view, me, onWho }) {
  return (
    <ul className="flex flex-col gap-1 items-start" aria-label="Người chơi" data-testid="list">{ranked(view).map((p) => {
      const i = Bit.s ? Bit.s.ids.indexOf(p.id) : -1; const out = !p.isAlive || (i >= 0 && Bit.last && !Bit.last.p[i]?.alive); const x = i >= 0 && !out ? live(i) : null;
      return (
        <li key={p.id} data-who={p.id} data-out={out} className="flex items-center gap-1" style={{ opacity: out ? 0.5 : 1 }}>
          <button type="button" onClick={() => onWho(p.id)} className="pill pointer-events-auto" style={{ background: i >= 0 ? tint(i) : "#64748b", boxShadow: p.id === me ? "0 0 0 2px #fff" : "none" }} aria-label={`${p.id === me ? "Bạn" : p.name}: ${p.pts} điểm`}><Mug i={p.avatar} color={i >= 0 ? tint(i) : HUE[0]} dead={out} className="w-7 h-7 shrink-0" /><b className="flex-1 text-center tabular-nums">{p.pts}</b></button>
          {x && <span className="flex items-center gap-0.5 rounded-lg bg-[#0B0B0F]/70 px-1.5 text-[13px] leading-5 font-extrabold tabular-nums text-[#FFE14D]">{x.hearts !== undefined ? <>{x.hearts}<Heart size={11} fill="#FF6B6B" color="#FF6B6B" /></> : x.n}</span>}
        </li>
      );
    })}</ul>
  );
}
/** Chữ trên nút lúc này. */
function label() {
  const { s } = Bit; if (!s) return ""; const me = Bit.last?.p[Bit.seat];
  if (s.key === "tron") return Bit.seat === s.x.q ? "Bắt" : me?.hoa ? "Hiện" : "Hóa";
  if (s.key === "pha") { const p = Bit.mine?.p; if (p && s.x.u && !s.x.j?.[Bit.seat] && Math.hypot(p.x, p.z - 0.4) < 1.9) return "Họp"; return s.bad > 1 ? `${s.bad - 1}s` : s.bad ? "Phá" : "Làm"; }
  if (s.key === "quan") return ["Lấy", "Nấu", "Thái", "Đưa", "Đưa"][s.x.i?.[Bit.seat]?.[1] || 0];
  return GAMES[s.key].btn;
}

/** Câu báo giữa màn hình phía trên: [chữ, màu nền]. */
function banner(f) {
  const { s, seat } = Bit; const me = f.ps[seat]; const x = f.b; const on = Bit.on; if (!on) return null; const alive = me?.alive;
  const sec = (n) => Math.max(0, Math.ceil((n * TICK) / 1000));
  switch (s.key) {
    case "bom": return alive && x.b[0] === seat ? ["Bạn đang ôm bom! Chạm vào ai đó", "#EF4444"] : null;
    case "tron": { const seek = f.ps[x.q]; if (!seek?.alive) return null; if (seek.wait > 0) return seat === x.q ? null : [`Trốn mau! Còn ${sec(seek.wait)} giây`, "#EF4444"]; return seat === x.q ? [`Còn ${f.ps.filter((p, i) => p.alive && i !== x.q).length} người đang trốn`, "#0A56C2"] : null; }
    case "zombie": return Bit.s.t < 60 ? ["Sắp có zombie!", "#EF4444"] : alive && me.sick ? ["Bạn là zombie! Đi lây cho người khác", "#3F9B2F"] : null;
    case "pha": return x.w ? null : [`${s.bad ? "Kẻ phá hoại, cả nhóm xong" : "Nhiệm vụ"} ${Math.min(100, Math.round((x.b / x.g) * 100))}%`, s.bad ? "#B91C1C" : "#0A56C2"];
    case "bong": return [`${x.g[0]} : ${x.g[1]}`, "score"];
    case "keo": return [`${x.w[0]} : ${x.w[1]}`, "score"];
    case "den": return x.d === 1 ? ["Đèn xanh, chạy!", "#16A34A"] : x.d === 2 ? ["Đèn vàng, dừng lại!", "#D97706"] : ["Đèn đỏ, đứng im!", "#EF4444"];
    case "dua": return x.w ? ["Chuẩn bị…", "#EF4444"] : f.ps[seat]?.fin ? ["Bạn đã về đích!", "#16A34A"] : null;
    case "ghe": return x.p ? ["Nhạc đang bật, chạy quanh vòng ghế", "#0A56C2"] : alive && !me.sit && x.c.some((c) => c[2] < 0) ? ["Nhạc tắt! Ngồi vào ghế mau!", "#EF4444"] : null;
    default: return null;
  }
}

/** Bỏ phiếu của Kẻ Phá Hoại. */
function Vote({ view, me }) {
  const { s } = Bit; const x = s.x; const seat = s.ids.indexOf(me); const mine = Bit.last?.p[seat]?.alive; const [mark, setMark] = useState(null); const done = !!x.c?.[seat];
  const list = s.ids.map((id, i) => ({ i, p: view.players.find((q) => q.id === id), alive: Bit.last?.p[i]?.alive })).filter((q) => q.p && q.alive);
  const pick = (j) => { if (done || !mine) return; Sound.tap(); setMark(j); Bit.vote(j); };
  return (
    <div className="absolute inset-0 z-20 bg-[#090D16]/60 grid place-items-center p-3" data-testid="vote">
      <div className="sticker rounded-3xl bg-[#0F172A] w-full max-w-[520px] max-h-full overflow-y-auto noscroll p-3 text-center">
        <h2 className="comic text-[26px] leading-tight text-[#FFE14D]">Ai là kẻ phá hoại? <span className="tabular-nums text-white">{x.w}</span></h2>
        <p className="text-[13px] text-slate-200 mb-2">{!mine ? "Bạn đã bị loại, đang xem cả nhóm bỏ phiếu." : done ? "Đã bỏ phiếu, chờ mọi người." : "Nhớ lại ai đứng gần máy vừa hỏng rồi chọn một người."}</p>
        <div className="grid grid-cols-3 gap-2">{list.map(({ i, p }) => (
          <button key={p.id} type="button" disabled={!mine || done || p.id === me} onClick={() => pick(i)} aria-pressed={mark === i} className={`relative rounded-2xl border-[3px] min-h-[62px] px-1.5 py-1 flex items-center gap-1.5 text-left disabled:opacity-80 active:scale-95 transition-transform ${mark === i ? "border-[#FFE14D] bg-slate-700" : "border-transparent bg-slate-800"}`}>
            <span className="shrink-0 rounded-full border-2 border-[#0B0B0F]" style={{ background: HUE[i] }}><Mug i={p.avatar} color={HUE[i]} className="w-10 h-10" /></span><b className="min-w-0 flex-1 truncate text-[14px]">{p.id === me ? "Bạn" : p.name}</b>{!!x.c?.[i] && <span className="absolute right-1 top-1 rounded-full bg-[#16A34A] p-0.5" aria-label="Đã bỏ phiếu"><Check size={12} strokeWidth={4} /></span>}
          </button>))}</div>
        {mine && <Btn kind="ghost" className="mt-2 w-full" disabled={done} onClick={() => pick(-2)}>{mark === -2 ? "Bạn đã bỏ qua" : "Bỏ qua, chưa chắc"}</Btn>}
      </div>
    </div>
  );
}

/** Giới thiệu trò trước mỗi vòng. */
function Intro({ view, me, lie }) {
  const left = Math.max(1, Math.ceil(useCountdown(view) || 0)); const g = GAMES[view.play]; const { s } = Bit; const seat = s ? s.ids.indexOf(me) : -1; const team = teamOf(seat);
  useEffect(() => { if (left < 4) Sound.tick(left < 2); }, [left]);
  if (!g) return null;
  const role = seat < 0 ? "" : view.play === "tron" ? (s.x.q === seat ? "Bạn đi tìm" : "Bạn đi trốn") : view.play === "pha" ? (s.bad ? "Bạn là KẺ PHÁ HOẠI, đừng để lộ" : "Bạn là thợ làm nhiệm vụ") : team !== null ? `Bạn ở ${TEAMS[team].name}` : "";
  const how = view.play === "pha" && s?.bad ? "Giả vờ làm ở một cái máy, lát sau nó sẽ hỏng. Đừng để cả nhóm nghi bạn." : g.about;
  return (
    <div className="absolute inset-0 z-10 grid place-items-center pointer-events-none px-3"><div key={view.no} className="intro text-center max-w-[480px]" data-testid="about">
      <p className="mx-auto w-fit rounded-full bg-[#0B0B0F]/75 px-3 py-0.5 text-[13px] font-bold">Vòng {view.round}/{view.settings.rounds}</p>
      <h2 className="comic title text-[clamp(38px,8vw,58px)] leading-tight">{g.name}</h2>
      <p className="mt-2 mx-auto rounded-2xl bg-[#0B0B0F]/80 px-4 py-2 text-[15px] leading-snug font-bold">{how}</p>
      {role && <p className="mt-2 mx-auto w-fit rounded-full border-[3px] border-[#0B0B0F] px-4 py-0.5 text-[16px] font-black" style={{ background: team !== null ? TEAMS[team].color : s.bad || s.x.q === seat ? "#EF4444" : "#16A34A" }} data-testid="role">{role}</p>}
      <p className="comic title text-[54px] leading-none mt-1" role="status">{left}</p>
      {lie && <p className="mx-auto mt-3 w-fit rounded-full bg-[#0B0B0F]/80 px-3 py-0.5 text-[13px] font-bold">Cầm ngang điện thoại để chơi</p>}
    </div></div>
  );
}
const UNIT = { xu: "xu", to: "% sàn", nhay: "cặp sào", duong: "lượt qua", vit: "điểm vịt", chuot: "điểm", quan: "điểm", dua: "giây", den: "giây" };
const said = (show, r) => { if (r.n === null || r.n === undefined) return LASTING.includes(show.play) && r.alive ? "trụ tới cuối" : ""; if (show.play === "tron") return `bắt ${r.n} người`; if (show.play === "zombie" && !r.n) return "zombie đầu tiên"; if (LASTING.includes(show.play)) return `trụ ${r.n} giây`; return `${r.n}${show.play === "to" ? "" : " "}${UNIT[show.play] || ""}`; };
const LASTING = ["zombie", "huc", "sap", "bom", "mua", "dep", "ghe"];
function RoundResult({ view, me }) {
  const { show } = view; const left = useCountdown(view); const last = view.round >= view.settings.rounds; const find = (id) => view.players.find((p) => p.id === id);
  const rows = show.rows.map((r) => ({ ...r, p: find(r.id) })).filter((r) => r.p).sort((a, b) => b.gain - a.gain || b.p.pts - a.p.pts); const top = rows.filter((r) => r.gain === show.best && r.gain > 0);
  const bad = find(show.bad); const title = show.play === "pha" ? (show.saved ? "Cả nhóm thắng!" : "Kẻ phá hoại thắng!") : show.goals ? (show.goals[0] === show.goals[1] ? "Hai đội hòa" : `${TEAMS[show.goals[0] > show.goals[1] ? 0 : 1].name} thắng!`) : top.length === 1 ? `${top[0].id === me ? "Bạn" : top[0].p.name} về nhất!` : top.length ? `${top.length} người đồng hạng nhất` : "Hòa cả sân";
  const sub = show.play === "pha" && bad ? `${bad.id === me ? "Bạn" : bad.name} là kẻ phá hoại.` : show.goals ? `Tỉ số ${show.goals[0]} : ${show.goals[1]}` : show.play === "tron" && find(show.seek) ? `Người đi tìm: ${show.seek === me ? "bạn" : find(show.seek).name}` : GAMES[show.play].name;
  return (
    <div className="late absolute inset-0 z-20 bg-[#090D16]/55 grid place-items-center p-2.5" data-testid="round-result">
      <div className="sticker rounded-3xl bg-[#0F172A] w-full max-w-[470px] max-h-full overflow-y-auto noscroll px-4 py-3">
        <h2 className="comic text-[27px] leading-tight text-[#FFE14D] text-center truncate">{title}</h2><p className="text-center text-[13px] font-semibold text-slate-200 mb-1.5">{sub}</p>
        <ol className="grid gap-1">{rows.map((r) => (
          <li key={r.id} data-who={r.id} className={`flex items-center gap-2 rounded-xl bg-slate-800 pl-1 pr-2.5 h-9 border-2 ${r.id === me ? "border-[#FFE14D]" : "border-transparent"}`}>
            <Mug i={r.p.avatar} color={hue(view, r.p)} className="w-8 h-8 shrink-0" /><b className="flex-1 min-w-0 truncate text-[14px]">{r.id === me ? "Bạn" : r.p.name}</b><span className="text-[13px] text-slate-300 whitespace-nowrap">{said(show, r)}</span>
            <b className={`w-9 text-right text-[15px] tabular-nums ${r.gain ? "text-[#4ADE80]" : "text-slate-500"}`}>+{r.gain}</b><b className="w-8 text-right text-[16px] tabular-nums" aria-label={`Tổng ${r.p.pts} điểm`}>{r.p.pts}</b>
          </li>))}</ol>
        <p className="mt-2 text-center text-[13px] font-semibold text-slate-200">{last ? "Sắp trao giải" : `Vòng ${view.round + 1}/${view.settings.rounds} sau ${Math.ceil(left || 0)} giây`}</p>
      </div>
    </div>
  );
}

/* ── Tiếng và hiệu ứng theo sự kiện ── */
/** Một sự kiện từ máy chủ: phát tiếng, bắn sao, đổi tư thế. ui: { me, pop(chữ, x, y, z), tell(câu), name(ghế) } */
function react(ev, f, show, ui) {
  const [, what, a, b, c] = ev; const { key } = Bit.s; const at = (i) => { const m = show.mem[i]; const p = f.ps[i]; return p?.alive === false && m?.x !== undefined ? [m.x, m.z] : [p?.x ?? 0, p?.z ?? 0]; }; const mine = a === ui.me;
  const burst = (i, n = 3) => { const [x, z] = at(i); show.stars(x, 1.5, z, n); show.puff(x, z); };
  const plus = (i, n) => { if (i !== ui.me) return; const [x, z] = at(i); ui.pop(`+${n}`, x, z, 2.2); Clip.play("nhat-do") || Sound.pick(); };
  switch (what) {
    case "out": { burst(a, 4); ui.tell(`${ui.name(a)} ${key === "pha" ? "bị mời ra" : key === "tron" ? "bị tìm thấy" : "bị loại"}`); if (!Clip.play("bi-loai", mine ? 1 : 0.55) && mine) Sound.down(); if (mine) buzz([120, 60, 200]); break; }
    case "hit": { const [x, z] = at(b); show.stars(x, 1.4, z, 4); show.puff(x, z, 7); Sound.hiss(0, 0.12, mine || b === ui.me ? 0.7 : 0.35, 500); Sound.tone(160, 0, 0.16, "square", mine || b === ui.me ? 0.2 : 0.09, 60); if (b === ui.me) buzz([60, 30, 60]); break; }
    case "clash": burst(a, 3); Sound.tone(220, 0, 0.12, "square", 0.12, 90); break;
    case "ring": Sound.boom(0.7); buzz(50); break;
    case "hold": Sound.turn(); if (mine) buzz([80, 40, 80]); break;
    case "pass": { const [x, z] = at(b); show.stars(x, 2, z, 2); Sound.tone(520, 0, 0.08, "triangle", 0.16, 900); if (b === ui.me) buzz([80, 40, 80]); break; }
    case "boom": { const [x, z] = at(a); show.puff(x, z, 16, 0.4, 0.42, 3.4); show.stars(x, 1.2, z, 8); Sound.boom(1); buzz([60, 30, 120]); break; }
    case "land": { show.puff(c, ev[5], 7, 0.1, 0.14); if (b === "dua" || b === "hau" || b === "sau") Sound.tone(110, 0, 0.12, "sine", 0.1, 50); else Sound.hiss(0, 0.05, 0.14, 1300); show.ground.push([b, c, ev[5], a, show.now]); break; }
    case "hurt": { const [x, z] = at(a); show.stars(x, 1.9, z, 4); if (mine) { Sound.tone(300, 0, 0.18, "square", 0.18, 110); buzz([90, 40, 90]); ui.pop("Trúng!", x, z, 2.2); } break; }
    case "morph": { const [x, z] = at(a); show.puff(x, z, 9, 0.5, 0.17); if (mine) Sound.tone(b ? 420 : 760, 0, 0.16, "triangle", 0.16, b ? 840 : 380); break; }
    case "itch": if (show.mem[a]) show.mem[a].itch = show.now + 700; if (mine) { buzz(40); Sound.tone(1400, 0, 0.05, "triangle", 0.08); } break;
    case "grab": Sound.tone(700, 0, 0.14, "square", 0.14, 1200); break;
    case "miss": case "whiff": if (mine) Sound.hiss(0, 0.08, 0.25, 900); if (what === "whiff") show.mem[a].swing = show.now; break;
    case "bite": { burst(b, 3); Sound.tone(150, 0, 0.35, "sawtooth", b === ui.me ? 0.2 : 0.1, 75); ui.tell(a === b ? `${ui.name(b)} hóa zombie!` : `${ui.name(a)} lây cho ${ui.name(b)}`); if (b === ui.me) buzz([100, 50, 160]); break; }
    case "work": if (mine) Sound.tone(520, 0, 0.06, "square", 0.06); break;
    case "done": if (mine) { Sound.pick(); } break;
    case "break": Sound.tone(420, 0, 0.3, "sawtooth", 0.12, 70); Sound.hiss(0, 0.25, 0.3, 2400); ui.tell("Một cái máy vừa hỏng!"); break;
    case "meet": Sound.alarm(); buzz([100, 60, 100]); break;
    case "verdict": ui.tell(a < 0 ? "Hòa phiếu, không ai bị mời ra" : b ? `${ui.name(a)} đúng là kẻ phá hoại!` : `${ui.name(a)} không phải kẻ phá hoại`); Sound.stamp(); break;
    case "take": if (mine) { if (key === "xu") Sound.tone(1175, 0, 0.09, "triangle", 0.13, 1568); else Sound.pick(); } break;
    case "bank": plus(a, b); break;
    case "coin": break;
    case "kick": Sound.tone(190, 0, 0.12, "sine", 0.3, 70); Sound.hiss(0, 0.05, 0.3, 700); { const [x, z] = at(a); show.puff(x, z, 5); } break;
    case "goal": Sound.win(); buzz(80); if (show.ball) show.stars(show.ball[0], 1.5, show.ball[1], 8); ui.tell(b >= 0 ? `${ui.name(b)} ghi bàn cho ${TEAMS[a].name}!` : `${TEAMS[a].name} ghi bàn!`); break;
    case "gift": { if (mine) { Sound.pick(); const [x, z] = at(a); ui.pop({ nhanh: "Chạy nhanh", manh: "Sút mạnh", chuoi: "Vỏ chuối" }[b], x, z, 2.2); } break; }
    case "slip": burst(a, 2); if (mine) { Sound.tone(700, 0, 0.25, "sine", 0.16, 200); if (key === "keo") { const [x, z] = at(a); ui.pop("Lệch nhịp", x, z, 2.1); } } break;
    case "cook": case "chop": case "drop": case "clean": if (mine) Sound.tone(what === "chop" ? 800 : 330, 0, 0.07, "square", 0.08); break;
    case "ready": Sound.tone(1320, 0, 0.1, "triangle", 0.1); break;
    case "burn": Sound.hiss(0, 0.3, 0.2, 500); break;
    case "serve": plus(a, 3); burst(a, 2); break;
    case "drum": Sound.tone(95, 0, 0.18, "sine", 0.34, 48); Sound.hiss(0, 0.04, 0.2, 260); break;
    case "heave": show.mem[a].heave = show.now + 220; if (mine) { const [x, z] = at(a); ui.pop(b > 1 ? "Chuẩn!" : "Được", x, z, 2.1); buzz(20); } break;
    case "mud": Sound.hiss(0, 0.4, 0.5, 340); Sound.win(); f.ps.forEach((p, i) => { if (teamOf(i) === a) show.puff(p.x, p.z, 7); }); ui.tell(`${TEAMS[a].name} ngã xuống bùn!`); break;
    case "clap": if (!b && a % 2 === 0) Sound.tone(1250, 0, 0.04, "square", 0.05); break;
    case "pinch": burst(a, 3); if (mine) { Sound.tone(260, 0, 0.18, "square", 0.18, 100); buzz(90); } break;
    case "cross": plus(a, 1); break;
    case "whip": if (mine) Sound.hiss(0, 0.07, 0.5, 2400); break;
    case "start": Sound.turn(); break;
    case "lap": if (mine) { const [x, z] = at(a); ui.pop(`Vòng ${Math.min(4, b + 1)}`, x, z, 3); Sound.open(); } break;
    case "finish": ui.tell(`${ui.name(a)} về đích!`); if (mine) Sound.win(); burst(a, 5); break;
    case "light": Sound.tone(a === 1 ? 990 : a === 2 ? 660 : 330, 0, 0.16, "square", 0.12); if (a === 3) buzz(40); break;
    case "caught": burst(a, 3); if (mine) { Sound.down(); buzz([90, 40, 90]); const p = f.ps[a]; ui.pop("Bị bắt!", p.x, p.z, 2.2); } break;
    case "crash": burst(a, 5); Sound.tone(180, 0, 0.2, "square", mine ? 0.24 : 0.1, 50); if (mine) buzz([120, 50, 160]); break;
    case "boo": { const [x, z] = at(a); show.puff(x, z, 10, 0.4, 0.13, 3.2); Sound.tone(280, 0, 0.18, "sawtooth", mine ? 0.14 : 0.06, 520); break; }
    case "pen": plus(a, c ? 3 : 1); if (!mine) Sound.tone(900, 0, 0.05, "triangle", 0.04, 600); break;
    case "bonk": { show.mem[a].swing = show.now; const [x, z] = at(a); show.stars(x + Math.sin(turn(f.ps[a].f)) * 0.9, 1.3, z + Math.cos(turn(f.ps[a].f)) * 0.9, 3); Sound.tone(210, 0, 0.1, "square", mine ? 0.2 : 0.08, 70); plus(a, c ? 5 : 1); break; }
    case "throw": if (mine) Sound.hiss(0, 0.1, 0.3, 1000); break;
    case "hush": Sound.alarm(); buzz([80, 40, 80]); break;
    case "music": Sound.turn(); break;
    case "sit": burst(a, 2); if (mine) Sound.pick(); break;
    default:
  }
}

/* ── Sân chơi ── */
const PODIUM = [[0, -0.8, 2.09, 0], [-2.05, -0.8, 1.54, 0.3], [2.05, -0.8, 1.14, -0.3], [-3.3, 1.9, 0, 0.3], [-1.1, 2.2, 0, 0.2], [1.2, 2.2, 0, -0.3]];
function Arena({ view, me, isHost, ctl, tierUp, onRetry, onLeave }) {
  const { phase } = view; const over = phase === "END_GAME";
  const root = useRef(null); const canvas = useRef(null); const tags = useRef(null); const pops = useRef(null); const time = useRef(null); const cry = useRef(null); const ring = useRef(null); const dark = useRef(null); const left0 = useRef(null); const right0 = useRef(null);
  const sizer = useRef(null); const scene = useRef(null); const now = useRef(view); now.current = view; const show = useRef(null); if (!show.current) show.current = new Show();
  const [state, setState] = useState("load"); // load | ok | fail (chưa tải được) | no3d
  const [, redraw] = useState(0); const [news, setNews] = useState([]); const [who, setWho] = useState(null); const [more, setMore] = useState(false);
  const lie = useLie(); const dirty = useRef(false); const [size, setSize] = useState({ w: 0, h: 0 });
  const hit = () => { if (!Bit.press()) return; const { s, seat } = Bit; const m = show.current.mem[seat]; if (s.key === "chuot" && m) m.swing = show.current.now; if (["huc", "bom", "mua", "zombie", "xu", "to", "bong", "duong", "ghe"].includes(s.key) && Bit.mine.p.cool <= 0) Sound.hiss(0, 0.12, 0.2, 700); else if (["sap", "nhay"].includes(s.key) && Bit.mine.p.cool <= 0) Sound.tone(330, 0, 0.14, "triangle", 0.13, 640); buzz(12); };
  useKeys(hit);
  useLayoutEffect(() => { Bit.use(me, phase === "FIGHT"); }, [me, phase, view.no]);
  useEffect(() => { Bit.onChange = () => { dirty.current = true; }; redraw((n) => n + 1); return () => { Bit.onChange = () => {}; }; }, []);
  useLayoutEffect(() => {
    const fit = sizer.current = () => { if (!root.current) return; const { offsetWidth: w, offsetHeight: h } = root.current; setSize((s) => (s.w === w && s.h === h ? s : { w, h })); const buc = now.current.phase === "END_GAME"; scene.current?.resize(w, h, buc ? [w * 0.16, h * 0.1, w * 0.84, h * 0.94] : [0, 0, w, h]); };
    fit(); const see = new ResizeObserver(fit); see.observe(root.current); return () => see.disconnect();
  }, [state, phase, lie]);

  useEffect(() => {
    let raf = 0; let gone = false; let last = 0; let key = ""; let shown = -1; let drew = 0; let wait = 0; const el = canvas.current;
    const lost = (e) => { e.preventDefault(); onRetry(); }; // máy thu hồi bộ nhớ đồ họa, thường là sau khi chuyển ứng dụng: dựng lại từ đầu
    const find = (id) => now.current.players.find((p) => p.id === id);
    const pop = (text, x, z, y) => { if (!pops.current || pops.current.childElementCount > 7) return; const [px, py] = scene.current.at(x, z, y); const box = document.createElement("div"); box.className = "boom-pop"; box.style.transform = `translate(${px}px,${py}px)`; const t = document.createElement("div"); t.className = "plus"; t.textContent = text; t.onanimationend = () => box.remove(); box.append(t); pops.current.append(box); };
    const tell = (text) => { const at = Date.now() + Math.random(); setNews((l) => [...l.slice(-1), { at, text }]); setTimeout(() => { if (!gone) setNews((l) => l.filter((x) => x.at !== at)); }, 2600); };
    const names = (list) => tags.current.replaceChildren(...list.map(([text, color, mine]) => { const t = document.createElement("span"); t.className = "tag"; t.textContent = text; t.style.background = color; if (mine) t.dataset.me = "1"; return t; }));
    const label3 = (g, i, x, z, y, on) => { const t = tags.current.children[i]; if (!t) return; t.style.display = on ? "" : "none"; if (!on) return; const [u, v] = g.at(x, z, y); t.style.transform = `translate(${u.toFixed(1)}px,${Math.max(10, v).toFixed(1)}px) translate(-50%,-50%)`; };
    /** Bục trao giải. */
    const podium = (g, dt) => {
      const v = now.current; const list = ranked(v).slice(0, 6); const k = `buc|${v.gid}`;
      if (k !== key) { key = k; const colors = list.map((p) => hue(v, p)); g.load("buc", list.map((p, i) => ({ ...dressed(p.avatar), color: colors[i] }))); names(list.map((p, i) => [`${p.id === me ? "Bạn" : p.name.slice(0, 10)} · ${p.pts}`, colors[i], p.id === me])); }
      g.draw({ ps: list.map((p, i) => { const [x, z, y, a] = PODIUM[i]; return { x, z, y, a, act: i < 3 || p.won ? "mung" : "dung", s: 1 }; }) }, dt);
      list.forEach((p, i) => { const [x, z, y] = PODIUM[i]; label3(g, i, x, z, y + 2.55, true); });
    };
    const loop = (t) => {
      if (!tags.current) return; raf = requestAnimationFrame(loop);
      const dt = Math.min(1000, t - (last || t)); last = t; const g = scene.current; const sec = Math.min(100, dt) / 1000;
      if (now.current.phase === "END_GAME") { Music.hush(false); podium(g, sec); return; }
      const clockNow = performance.now(); const f = Bit.frame(clockNow, dt); if (!f) return;
      const { s, seat } = Bit; const S = show.current;
      if (s.stamp !== key) {
        if (now.current.phase === "COUNT" && t - (wait || (wait = t)) < 90) return; // cho phần giới thiệu trò hiện ra trước, dựng sân sau
        wait = 0;
        const same = key.split("|").slice(0, 2).join("|") === s.stamp.split("|").slice(0, 2).join("|"); key = s.stamp;
        if (!same || g.key !== s.key) {
          S.reset(s.key, s.ids.length); S.seen.clear();
          g.load(s.key, s.ids.map((id, i) => ({ ...dressed(find(id)?.avatar ?? i), color: tint(i) }))); Bit.fx = [];
          names(s.ids.map((id, i) => [id === Bit.me ? "Bạn" : (find(id)?.name || "").slice(0, 10), tint(i), id === Bit.me]));
        }
      }
      f.own = s.own; f.b = f.b || {}; f.a = f.a || f.b;
      const ui = { me: seat, pop, tell, name: (i) => (i === seat ? "Bạn" : find(s.ids[i])?.name || "Một người") };
      S.now = clockNow; for (const e of Bit.fx.splice(0)) react(e, f, S, ui);
      const out = S.frame(f, sec, clockNow); g.draw(out, sec);
      out.ps.forEach((q, i) => { const mineHid = q.prop && (i === seat || seat !== s.x.q); label3(g, i, q.x, q.z, q.y + (out.hold === i ? 3.55 : q.load ? 2.45 + q.load * 0.1 : 2.3), (!q.hide || mineHid) && q.gone === undefined); });
      Music.hush(s.key === "ghe" && Bit.on && !f.b.p);
      // Đồng hồ, câu báo, vòng nhịp trống, màn đen của người đi tìm.
      const left = Math.max(0, Math.ceil((f.left * TICK) / 1000)); if (left !== shown && time.current) { shown = left; time.current.textContent = clock(left); time.current.classList.toggle("text-[#FF8A8A]", left <= 10); if (left <= 5 && left > 0 && Bit.on) Sound.tick(left < 4); }
      const say = banner(f); const c = cry.current; const text = say?.[0] || ""; if (c.dataset.say !== text + say?.[1]) { c.dataset.say = text + say?.[1]; c.hidden = !say; if (say?.[1] === "score") { const [a, b] = text.split(" : "); c.innerHTML = `<b style="background:${TEAMS[0].color}">${Number(a)}</b><b style="background:${TEAMS[1].color}">${Number(b)}</b>`; c.style.background = "transparent"; c.dataset.score = "1"; } else { c.textContent = text; c.style.background = say?.[1] || ""; delete c.dataset.score; } }
      if (ring.current) { const d = out.drum && Bit.on ? out.drum.next.filter(([, n]) => n > -2 && n < 13) : []; [...ring.current.children].forEach((r, k) => { const v = d[k]; if (!v) { r.style.opacity = 0; return; } const n = Math.max(0, v[1]); r.style.opacity = Math.min(1, (13 - v[1]) / 4) * (v[1] < 0 ? 0.6 : 1); r.style.transform = `translate(-50%,-50%) scale(${(1.02 + n * 0.115).toFixed(3)})`; r.style.borderColor = v[1] < 1.5 ? "#4ADE80" : "#FFE14D"; }); }
      if (dark.current) { const on = s.key === "tron" && seat === s.x.q && f.ps[seat]?.alive && f.ps[seat].wait > 0 && Bit.on; dark.current.hidden = !on; if (on) dark.current.lastChild.textContent = Math.ceil((f.ps[seat].wait * TICK) / 1000); }
      // Đang chạy dưới bảng tên hay đồng hồ thì bảng mờ đi để vẫn thấy mình.
      const mine = f.ps[seat]; if (mine?.alive) { const [u, v] = g.at(mine.x, mine.z, 1); const { offsetWidth: W } = root.current; const fade = (el, on) => { const o = on ? "0.35" : ""; if (el && el.style.opacity !== o) el.style.opacity = o; }; fade(left0.current, u < 130 && v < 225); fade(right0.current, u > W - 165 && v < 95); }
      if ((dirty.current && t - drew > 140) || t - drew > 700) { dirty.current = false; drew = t; redraw((n) => n + 1); }
    };
    loadBoom().then((x) => new Promise((r) => { setTimeout(() => r(x), 90); })).then(({ BitScene }) => {
      if (gone) return;
      try { scene.current = new BitScene(el); } catch { setState("no3d"); return; }
      sizer.current();
      el.addEventListener("webglcontextlost", lost); setState("ok"); raf = requestAnimationFrame(loop);
    }, () => { if (!gone) setState("fail"); });
    return () => { gone = true; Music.hush(false); cancelAnimationFrame(raf); el.removeEventListener("webglcontextlost", lost); scene.current?.dispose(); scene.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = view.players.find((p) => p.id === me); const seated = !!Bit.s?.ids.includes(me); const out = phase === "FIGHT" && seated && !Bit.live; const champ = view.players.filter((p) => p.won); const person = view.players.find((p) => p.id === who);
  // Tai thỏ và thanh vuốt của máy: khung nằm ngang thì mép trên của máy là mép trái của game.
  const [top, right, bottom, left] = (lie ? ["right", "bottom", "left", "top"] : ["top", "right", "bottom", "left"]).map((x) => `env(safe-area-inset-${x})`);
  const edge = { top: `max(8px,${top})`, right: `max(10px,${right})`, bottom: `max(16px,${bottom})`, left: `max(10px,${left})` };
  const text = label(); const word = phase === "FIGHT" ? text : GAMES[view.play]?.btn || ""; const voting = phase === "FIGHT" && Bit.s?.key === "pha" && Bit.s.x.w > 0;
  return createPortal(
    <div ref={root} className="boom bit fixed inset-0 z-20 overflow-hidden bg-[#143a78] text-white" data-testid="party" data-state={state} data-play={view.play} data-lie={lie}>
      <style>{CSS}</style>
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" role="img" aria-label="Sân chơi" />
      <div ref={tags} className="absolute inset-0 pointer-events-none" aria-hidden="true" /><div ref={pops} className="absolute inset-0 pointer-events-none" aria-hidden="true" />
      {!over && <>
        <div ref={dark} className="absolute inset-0 bg-[#05070d] grid place-items-center content-center text-center pointer-events-none" data-testid="blind" hidden><p className="comic text-[30px]">Nhắm mắt, đếm nào…</p><p className="comic text-[80px] leading-none text-[#FFE14D]" /></div>
        <Stick lie={lie} />
        <div ref={left0} className="absolute pointer-events-none transition-opacity" style={{ top: edge.top, left: edge.left }}><Fighters view={view} me={me} onWho={(id) => { if (id !== me && !view.players.find((p) => p.id === id)?.bot) setWho(id); }} /></div>
        <div ref={right0} className="absolute flex items-start gap-1.5 z-10 transition-opacity" style={{ top: edge.top, right: edge.right }}>
          <Gear className="!bg-[#0B0B0F]/55 rounded-xl" />
          <div className="rounded-[14px] border-[3px] border-[#0B0B0F] bg-[#0A56C2] px-3 py-0.5 text-center"><b ref={time} className="comic block text-[25px] leading-none tabular-nums" role="timer" data-testid="clock">{clock(Math.ceil((Bit.s?.left || 1200) * TICK / 1000))}</b><span className="comic block text-[15px] leading-tight whitespace-nowrap text-[#FFE14D]" data-testid="play">{GAMES[view.play]?.name}</span></div>
        </div>
        <ul className="absolute z-10 flex flex-col gap-1 items-end text-right pointer-events-none" style={{ top: 74, right: edge.right, maxWidth: "34%" }} aria-live="polite" data-testid="news">{news.map((x) => <li key={x.at} className="rise rounded-xl bg-[#0B0B0F]/75 px-2.5 py-0.5 text-[13px] leading-snug font-bold">{x.text}</li>)}</ul>
        <p ref={cry} className="cry absolute z-10 rounded-full border-[3px] border-[#0B0B0F] px-4 comic text-[20px] leading-[30px] whitespace-nowrap pointer-events-none [&[data-score]]:border-0 [&[data-score]]:px-0 [&[data-score]]:flex [&[data-score]]:text-[26px] [&[data-score]>b]:w-11 [&[data-score]>b]:text-center [&[data-score]>b]:border-[3px] [&[data-score]>b]:border-[#0B0B0F]" style={view.play === "den" ? { top: "51%", right: edge.right } : { top: edge.top, left: "50%", transform: "translateX(-50%)" }} role="status" data-testid="cry" hidden />
        <div className="absolute" style={{ right: `calc(${edge.right} + 6px)`, bottom: edge.bottom }}>
          <div ref={ring} className="absolute inset-0 pointer-events-none" aria-hidden="true">{view.play === "keo" && [0, 1].map((k) => <i key={k} className="beatring" />)}</div>
          <button type="button" data-testid="act" aria-label={word || "Hành động"} onPointerDown={(e) => { e.preventDefault(); hit(); }} onContextMenu={(e) => e.preventDefault()} className={`relative w-[88px] h-[88px] rounded-full bg-[#EF4444] border-[4px] border-[#0B0B0F] shadow-[0_0_0_3px_#fff] grid place-items-center active:scale-90 transition-transform ${out || !seated ? "opacity-40" : ""}`} style={{ touchAction: "none" }}><b className="comic text-[23px] leading-none uppercase">{word}</b></button>
        </div>
        {out && !voting && <p className="fadeout absolute left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#0B0B0F]/80 px-4 py-1 text-[14px] font-bold whitespace-nowrap pointer-events-none" style={{ bottom: 12 }} role="status" data-testid="outside">Bạn bị loại, đang xem tiếp</p>}
        {!seated && Bit.s && <p className="absolute left-1/2 -translate-x-1/2 z-10 rounded-full bg-[#0B0B0F]/80 px-4 py-1 text-[14px] font-bold whitespace-nowrap pointer-events-none" style={{ bottom: 12 }} role="status" data-testid="watching">{mine?.inGame ? "Đang chờ vòng sau" : "Bạn sẽ vào chơi từ vòng sau"}</p>}
        {phase === "COUNT" && (state === "ok" || state === "load") && <Intro view={view} me={me} lie={lie} />}
        {voting && <Vote key={view.no + Bit.s.x.c.length} view={view} me={me} />}
        {phase === "SCORE" && view.show && <RoundResult view={view} me={me} />}
      </>}
      {over && <>
        <Confetti />
        <h1 className="comic title absolute inset-x-0 text-center text-[clamp(26px,5vw,38px)] leading-tight pointer-events-none px-14 truncate" style={{ top: edge.top }} data-testid="winner">{champ.length > 1 ? "Đồng vô địch" : champ.length ? `${champ[0].id === me ? "Bạn" : champ[0].name} vô địch!` : "Kết thúc"}</h1>
        <div className="absolute flex flex-col gap-2 z-10" style={{ left: edge.left, bottom: edge.bottom, width: 132 }}><Btn kind="ghost" className="!px-2 whitespace-nowrap" onClick={() => setMore(true)}><Trophy size={20} />Xếp hạng</Btn></div>
        <div className="absolute flex flex-col gap-2 z-10" style={{ right: edge.right, bottom: edge.bottom, width: 144 }}>
          {view.error && <Alert onClose={isHost ? () => ctl.clearError() : undefined}>{view.error}</Alert>}
          {isHost ? <><Btn className="!px-2 whitespace-nowrap" onClick={() => ctl.start()}><Sparkles size={20} />Ván mới</Btn><Btn kind="ghost" className="!px-2 whitespace-nowrap" onClick={() => ctl.toLobby()}>Phòng chờ</Btn></> : <><p className="rounded-2xl bg-[#0B0B0F]/70 px-2 py-2 text-center text-[13px] font-bold">Chờ chủ phòng mở ván mới…</p><Btn kind="ghost" className="!px-2" onClick={onLeave}>Rời phòng</Btn></>}
        </div>
      </>}
      {person && <PersonSheet p={person} onClose={() => setWho(null)} />}
      {more && <Sheet title="Xếp hạng" onClose={() => setMore(false)}>{tierUp && <TierUp name={tierUp} />}<TitleList view={view} me={me} titles={view.end?.titles} names={BIT_TITLES} /><Scores view={view} me={me} /><h3 className="font-bold mt-4 mb-2">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3><Ranking tap view={view} me={me} /></Sheet>}
      {/* Máy yếu dựng sân lâu thì vẫn đọc được luật trong lúc chờ */}
      {state === "load" && phase === "COUNT" && <p className="absolute left-1/2 -translate-x-1/2 bottom-4 z-10 flex items-center gap-2 text-[14px] font-bold" role="status"><Loader2 size={18} className="animate-spin" />Đang dựng sân chơi…</p>}
      {state !== "ok" && !(state === "load" && phase === "COUNT") && (
        <div className="absolute inset-0 z-30 bg-[#090D16]/80 grid place-items-center text-center p-6" role="status">
          {state === "load" ? <div><Loader2 size={40} className="animate-spin mx-auto text-[#F59E0B]" /><p className="comic text-3xl mt-3">Đang dựng sân chơi…</p></div>
            : <div className="max-w-xs"><p className="comic text-3xl">{state === "fail" ? "Chưa tải được sân chơi" : "Máy này không vẽ được cảnh 3D"}</p><p className="mt-1 mb-4 text-slate-200">{state === "fail" ? "Mạng đang yếu. Thử lại nhé." : "Hãy mở game bằng Chrome hoặc Safari bản mới, hoặc bật tăng tốc phần cứng trong trình duyệt."}</p><Btn onClick={onRetry}>Thử lại</Btn></div>}
        </div>
      )}
    </div>, document.querySelector(".kgl"));
}
const Scores = ({ view, me }) => (<><h3 className="font-bold mt-3 mb-2">Ván này</h3><ol className="space-y-1.5" data-testid="scores">{ranked(view).map((x, _, all) => (
  <li key={x.id} data-who={x.id} className={`rounded-xl bg-slate-800 border-2 px-2 py-1 flex items-center gap-2 ${x.id === me ? "border-[#F59E0B]" : "border-transparent"}`}><b className="w-5 text-center">{1 + all.filter((y) => y.pts > x.pts).length}</b><Mug i={x.avatar} color={hue(view, x)} className="w-9 h-9 shrink-0" /><b className="flex-1 min-w-0 truncate text-[15px]">{x.id === me ? `${x.name} (bạn)` : x.name}{x.bot && <BotTag className="ml-1 align-[1px]" />}</b><b className="text-[#F59E0B] tabular-nums">{x.pts} điểm</b></li>))}</ol></>);

export function BitGame(props) {
  const { view, me } = props; const [n, setN] = useState(0); // tăng lên thì dựng lại cả cảnh
  const row = view.show?.rows.find((r) => r.id === me); const best = !!row && row.gain > 0 && row.gain === view.show.best;
  useEffect(() => { if (view.phase === "FIGHT") { Sound.turn(); buzz(60); } else if (view.phase === "SCORE") { if (best) Clip.play("thang") || Sound.win(); else Sound.open(); } }, [view.phase, view.no]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Arena key={`${view.rid}|${n}`} {...props} onRetry={() => setN((x) => x + 1)} />;
}

/* Phần của BitParty trong phòng chờ */
export const BitSetup = {
  min: MIN_BIT, max: MAX_BIT, nice: MAX_BIT,
  summary({ s }) { const on = Object.keys(GAMES).length - s.off.length; return { main: `${s.rounds} vòng, mỗi vòng một trò khác`, more: [on === Object.keys(GAMES).length ? `Bốc ngẫu nhiên trong ${on} trò` : on === 1 ? `Chỉ chơi ${GAMES[Object.keys(GAMES).find((k) => !s.off.includes(k))].name}` : `Bốc ngẫu nhiên trong ${on} trò đã chọn`, `Tối đa ${MAX_BIT} người`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] }; },
  pic: (view, p) => <Doll i={p.avatar} color={HUE[view.players.indexOf(p) % HUE.length]} className={`mx-auto w-[68px] h-[68px] ${p.connected ? "" : "grayscale opacity-60"}`} />,
  /** Lối vào tủ đồ, dùng chung với Đặt Boom. */
  Style({ mine, onOpen }) {
    return (
      <button type="button" onClick={onOpen} data-testid="style" className={`${GLASS} shrink-0 px-3 min-h-[76px] py-1.5 flex items-center gap-3 text-left`}>
        <Doll i={mine.avatar} color={HUE[0]} className="w-16 h-16 shrink-0" /><span className="flex-1 min-w-0"><b className="block">Nhân vật, áo và bom</b><span className="block text-[14px] text-slate-300">Dùng chung với Đặt Boom, mua rồi là có</span></span><ChevronRight className="shrink-0 text-slate-400" />
      </button>
    );
  },
  Form({ s, set, n }) {
    const i = ROUNDS.indexOf(s.rounds); const all = Object.keys(GAMES); const on = all.filter((k) => !s.off.includes(k));
    const flip = (k) => { const off = s.off.includes(k) ? s.off.filter((x) => x !== k) : [...s.off, k]; if (all.some((x) => !off.includes(x) && !GAMES[x].min)) { Sound.tap(); set({ off }); } };
    return (<>
      <Stepper label="Số vòng" value={`${s.rounds} vòng`} canDown={i > 0} canUp={i < ROUNDS.length - 1} onDown={() => set({ rounds: ROUNDS[i - 1] })} onUp={() => set({ rounds: ROUNDS[i + 1] })} />
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2 mb-2"><p className="font-semibold">Các trò ({on.length}/{all.length})</p>{s.off.length > 0 && <button type="button" onClick={() => { Sound.tap(); set({ off: [] }); }} className="min-h-[36px] flex items-center gap-1.5 font-bold text-[#F59E0B]"><Shuffle size={16} />Bật hết</button>}</div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn trò">{all.map((k) => <button key={k} type="button" aria-pressed={!s.off.includes(k)} onClick={() => flip(k)} className={`min-h-[40px] px-3 rounded-full text-[14px] font-bold ${s.off.includes(k) ? "bg-slate-800 text-slate-400" : "bg-[#DCEBFC] text-[#0B0B0F]"}`}>{GAMES[k].name}</button>)}</div>
        {!s.off.includes("pha") && n < GAMES.pha.min && <p className="mt-2 text-[13px] text-slate-300">{GAMES.pha.name} cần từ {GAMES.pha.min} người.</p>}
      </div>
    </>);
  },
};

export const BitRules = () => (
  <>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Từ 2 đến 6 người. Mỗi vòng bốc ngẫu nhiên một trò dài khoảng một phút, cộng điểm qua các vòng, cao nhất là vô địch.</li>
      <li>Trước mỗi vòng có vài giây để đọc luật. Trên điện thoại luôn cầm ngang máy: ngón trái kéo để chạy, ngón phải bấm nút. Trên máy tính: phím mũi tên hoặc WASD để chạy, phím cách để bấm nút.</li>
      <li>Mỗi vòng, bạn vượt qua bao nhiêu người thì được bấy nhiêu điểm, một mình đứng nhất được thêm 1. Đấu đội: thắng 5, hòa 2. Kẻ Phá Hoại: kẻ phá thắng được 6, cả nhóm thắng thì mỗi người 4, ai đã bị mời ra được 3.</li>
      <li>Nhân vật, áo và bom mua trong Đặt Boom dùng được ở đây, chỉ khác vẻ ngoài.</li>
      <li>Vào giữa ván thì chơi từ vòng sau.</li>
    </ol>
    <h3 className="comic text-[24px] mt-5 mb-2">{Object.keys(GAMES).length} trò</h3>
    <ul className="space-y-2 text-[15px] leading-snug">{Object.entries(GAMES).map(([k, g]) => <li key={k}><b className="block">{g.name}</b>{g.about}</li>)}</ul>
    <p className="mt-4 text-sm text-slate-300">Điểm xếp hạng: hạng nhất +3, nhì +2, ba +1, không vượt quá số người mình xếp trên.</p>
  </>
);

/** Tranh trên thẻ chọn game: bục trao giải với ba người. */
export const BitArt = ({ className = "" }) => {
  const L = { stroke: "#0B0B0F", strokeWidth: 3, strokeLinejoin: "round" };
  const head = (x, y, c, ear, k) => (<g key={k} transform={`translate(${x} ${y})`}><path d="M-17 34 Q-20 10 0 10 Q20 10 17 34 Z" fill={c} {...L} />{ear}<circle r="19" cy="-6" fill={["#FFB35C", "#7ED957", "#F7F7FB"][k]} {...L} /><circle cx="-7" cy="-7" r="3" /><circle cx="7" cy="-7" r="3" /><path d="M-6 2 Q0 9 6 2" fill="none" {...L} strokeWidth="2.6" /><path d={`M-17 18 L-30 ${k ? 6 : -4}`} {...L} strokeWidth="9" strokeLinecap="round" /><path d={`M-17 18 L-30 ${k ? 6 : -4}`} stroke={c} strokeWidth="4.5" strokeLinecap="round" /><path d={`M17 18 L30 ${k ? 6 : -4}`} {...L} strokeWidth="9" strokeLinecap="round" /><path d={`M17 18 L30 ${k ? 6 : -4}`} stroke={c} strokeWidth="4.5" strokeLinecap="round" /></g>);
  const cat = <><path d="M-17 -14 L-15 -32 L-4 -23 Z" fill="#FFB35C" {...L} /><path d="M17 -14 L15 -32 L4 -23 Z" fill="#FFB35C" {...L} /></>; const frog = <><circle cx="-10" cy="-24" r="8" fill="#7ED957" {...L} /><circle cx="10" cy="-24" r="8" fill="#7ED957" {...L} /></>; const panda = <><circle cx="-14" cy="-20" r="8" fill="#20242E" {...L} /><circle cx="14" cy="-20" r="8" fill="#20242E" {...L} /></>;
  return (
    <svg viewBox="0 0 300 170" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M150 150 L${150 + 320 * Math.cos((i * Math.PI) / 6)} ${150 + 320 * Math.sin((i * Math.PI) / 6)} L${150 + 320 * Math.cos((i * Math.PI) / 6 + 0.26)} ${150 + 320 * Math.sin((i * Math.PI) / 6 + 0.26)} Z`} fill="#fff" opacity=".12" />)}
      {[[122, 92, 56, "#FFC93C", "1"], [62, 112, 60, "#D5DEEA", "2"], [178, 122, 60, "#E59A5A", "3"]].map(([x, y, w, c, t]) => <g key={t}><rect x={x} y={y} width={w} height="90" rx="4" fill={c} {...L} /><text x={x + w / 2} y={y + 36} textAnchor="middle" fontSize="28" fontWeight="900" fill="#0B0B0F">{t}</text></g>)}
      {head(150, 60, "#1D7BFF", cat, 0)}{head(92, 80, "#EF4444", frog, 1)}{head(208, 90, "#9B4DFF", panda, 2)}
      {[["#FFE14D", 30, 40, 20], ["#4ADE80", 60, 26, -30], ["#FF7AC0", 252, 34, 40], ["#FFE14D", 272, 78, -15], ["#7DD3FC", 28, 92, 60], ["#EF4444", 236, 70, 10]].map(([c, x, y, a], i) => <rect key={i} x={x} y={y} width="7" height="13" rx="2" fill={c} {...L} strokeWidth="2" transform={`rotate(${a} ${x} ${y})`} />)}
    </svg>
  );
};
