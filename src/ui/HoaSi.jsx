/*
 * Màn hình Họa Sĩ Tay Mơ, hai chế độ: Đoán Tranh và Thi Vẽ. Chỉ đọc "view" công khai và "secret", gói riêng của mình. Luật ở ../game/draw.js, bảng vẽ ở bang-ve.js.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Eraser, Flag, PaintBucket, Pencil, Send, Sparkles, Trash2, Undo2 } from "lucide-react";
import { BOARD, COLORS, COLOR_NAMES, DRAW_SECONDS, DRAW_TITLES, GUESS_CHARS, GUESS_GAP, MAX_HINTS, MAX_ROUNDS, MIN_DRAW, MIN_RATE, MODES, SIZES, STARS, TOPICS, starText } from "../game/draw-config.js";
import { AVATARS, Alert, Bust, Btn, FIELD, Face, Gear, People, PersonSheet, PhaseBar, Ranking, Ring, Screen, Segment, Sheet, Sound, Stepper, TierUp, TitleList, TopBar, TossRow, buzz } from "./chung.jsx";
import { Confetti } from "./chuyen-dong.jsx";
import { Ink } from "./bang-ve.js";

const PAPER = "rounded-2xl border-[3px] border-[#0B0B0F] bg-white shadow-[0_0_0_3px_#fff]";
const ranked = (view) => view.players.filter((p) => p.inGame).sort((a, b) => b.pts - a.pts);
const Wait = ({ children }) => <p className="min-h-[52px] grid place-items-center text-center font-bold text-slate-100">{children}</p>;

/** Chỗ còn lại trên màn hình sau khi bàn phím mở. Bàn phím điện thoại che trang chứ không đẩy trang lên, nên phải tự đo. */
function useSpace() {
  const box = useRef(null);
  const [s, setS] = useState({ w: 351, h: 640, top: 0 });
  useLayoutEffect(() => {
    const up = box.current.parentElement;
    const vv = window.visualViewport;
    const look = () => {
      const zoom = up.getBoundingClientRect().height / up.offsetHeight || 1; // cỡ chữ lớn phóng to cả khung
      const keys = vv && vv.scale < 1.05 && window.innerHeight - vv.height > 120;
      const next = { w: up.offsetWidth - 24, h: Math.round(keys ? vv.height / zoom : up.offsetHeight), top: Math.round(keys ? vv.offsetTop / zoom : 0) };
      setS((old) => (old.w === next.w && old.h === next.h && old.top === next.top ? old : next));
    };
    look();
    const see = new ResizeObserver(look);
    see.observe(up);
    vv?.addEventListener("resize", look);
    vv?.addEventListener("scroll", look);
    return () => { see.disconnect(); vv?.removeEventListener("resize", look); vv?.removeEventListener("scroll", look); };
  }, []);
  return [box, s];
}
/** Khung một màn có bảng vẽ: không cuộn, tự co theo bàn phím. rest: phần chiều cao dành cho mọi thứ ngoài bảng vẽ. */
function Frame({ rest, tightRest = rest, children }) {
  const [box, { w, h, top }] = useSpace();
  const tight = h < 480;
  const wide = Math.max(150, Math.min(w, ((h - (tight ? tightRest : rest)) * BOARD.w) / BOARD.h));
  return (
    <div ref={box} data-tight={tight} className="absolute inset-x-0 z-10 flex flex-col px-3 gap-2" style={{ top, height: h, paddingTop: "max(8px,env(safe-area-inset-top))", paddingBottom: tight ? 8 : "max(12px,env(safe-area-inset-bottom))" }}>
      {children({ tight, size: { width: Math.floor(wide), height: Math.floor((wide * BOARD.h) / BOARD.w) } })}
    </div>
  );
}

/** Bảng vẽ. pen: { color, size, tool } nếu là người đang vẽ. */
function Paper({ size, pen, hide, children }) {
  const ref = useRef(null);
  const finger = useRef(null);
  const rect = useRef(null);
  useEffect(() => Ink.mount(ref.current), []);
  useEffect(() => { if (!pen) return undefined; return () => Ink.stop(); }, [!!pen]); // eslint-disable-line react-hooks/exhaustive-deps
  const spot = (e) => {
    const r = rect.current;
    const at = (v, from, len, max) => Math.max(0, Math.min(max, Math.round(((v - from) / len) * max)));
    return [at(e.clientX, r.left, r.width, BOARD.w), at(e.clientY, r.top, r.height, BOARD.h)];
  };
  const down = (e) => {
    if (finger.current !== null || (e.pointerType === "mouse" && e.button)) return;
    e.preventDefault();
    document.activeElement?.blur?.();
    rect.current = ref.current.getBoundingClientRect();
    const [x, y] = spot(e);
    if (pen.tool === "fill") { Ink.add({ f: [Math.min(x, BOARD.w - 1), Math.min(y, BOARD.h - 1), pen.color] }); return; }
    finger.current = e.pointerId;
    try { ref.current.setPointerCapture(e.pointerId); } catch { /* máy cũ */ }
    Ink.down(x, y, pen.tool === "erase" ? [0, Math.min(SIZES.length - 1, pen.size + 1)] : [pen.color, pen.size]);
  };
  const move = (e) => {
    if (e.pointerId !== finger.current) return;
    const all = e.nativeEvent.getCoalescedEvents?.() || [];
    Ink.move((all.length ? all : [e]).map(spot));
  };
  const up = (e) => { if (e.pointerId !== finger.current) return; finger.current = null; Ink.up(); };
  return (
    <div className="relative shrink-0 mx-auto" style={size}>
      <canvas
        ref={ref} data-testid="paper" role="img" aria-label={pen ? "Bảng vẽ của bạn" : "Bức tranh đang vẽ"} className={`block w-full h-full ${PAPER} ${pen ? "cursor-crosshair" : ""}`} style={{ touchAction: "none" }}
        {...(pen ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {})}
      />
      {hide && <div className="absolute inset-[3px] rounded-[13px] bg-slate-800 grid place-items-center text-center px-4 font-semibold text-slate-200" data-testid="covered">{hide}</div>}
      {children}
    </div>
  );
}

/** Ô chữ của đáp án: chữ chưa lộ là gạch dưới. */
function Mask({ text, small }) {
  const words = text.split(" ");
  const n = [...text].length;
  const px = Math.min(small ? 22 : 28, Math.floor(300 / n));
  return (
    <p data-testid="mask" aria-label={`Đáp án có ${words.length} từ, ${words.map((w) => `${[...w].length} chữ cái`).join(", ")}`} className="flex justify-center font-extrabold leading-none" style={{ gap: px * 0.8, fontSize: px }}>
      {words.map((w, i) => <span key={i} className="flex" style={{ gap: px * 0.2 }}>{[...w].map((c, k) => <span key={k} className={`text-center uppercase border-b-[3px] pb-0.5 ${c === "_" ? "border-white text-transparent" : "border-[#F59E0B] text-[#F59E0B]"}`} style={{ width: px * 0.72 }}>{c === "_" ? "." : c}</span>)}</span>)}
    </p>
  );
}

/** Hàng người chơi: điểm, ai đang vẽ, ai đã đoán ra. Chạm vào để thả đồ, ẩn hoặc báo cáo. */
function Strip({ view, me }) {
  const [who, setWho] = useState(null);
  const p = view.players.find((x) => x.id === who);
  return (<>
    <ul className="shrink-0 flex gap-1.5 overflow-x-auto noscroll -mx-3 px-3" aria-label="Người chơi">
      {ranked(view).map((x) => (
        <li key={x.id} data-who={x.id} className={`relative shrink-0 w-[58px] rounded-xl border-2 text-center pb-0.5 ${x.knows ? "bg-[#0B5D42] border-[#10B981]" : "bg-slate-900/80 border-white/10"} ${x.connected ? "" : "opacity-50"}`}>
          <Face i={x.avatar} className="w-8 h-8 mx-auto" />
          <b className="block text-[11px] leading-tight truncate px-0.5">{x.id === me ? "Bạn" : x.name}</b>
          <span className="block text-[11px] leading-tight tabular-nums text-slate-200">{x.pts}</span>
          {x.id === view.drawer ? <span className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#F59E0B] text-[#0B0B0F] grid place-items-center" aria-label="Đang vẽ"><Pencil size={12} strokeWidth={3} /></span>
            : x.knows && <span className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#10B981] text-[#0B0B0F] grid place-items-center" aria-label="Đã đoán ra"><Check size={13} strokeWidth={4} /></span>}
          {x.id !== me && <button type="button" aria-label={`Xem ${x.name}`} onClick={() => { Sound.tap(); setWho(x.id); }} className="absolute inset-0 rounded-xl" />}
        </li>
      ))}
    </ul>
    {p && <PersonSheet p={p} onClose={() => setWho(null)} />}
  </>);
}

/** Lời đoán của cả phòng. Người đã biết đáp án đọc thêm được chuyện riêng của nhau. */
function Feed({ view, me, empty, className = "flex-1 min-h-[44px]" }) {
  const list = view.chat;
  const last = list.length ? list[list.length - 1].n : 0;
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current;
    el.scrollTop = el.scrollHeight;
    const see = new ResizeObserver(() => { el.scrollTop = el.scrollHeight; });
    see.observe(el);
    return () => see.disconnect();
  }, [last]);
  const name = (c) => (c.id === me ? "Bạn" : view.players.find((p) => p.id === c.id)?.name || "Đã rời");
  return (
    <div ref={box} data-testid="feed" aria-live="polite" className={`overflow-y-auto noscroll rounded-xl bg-[#060A12] border border-white/10 px-3 py-1.5 text-[15px] leading-snug select-text ${className}`}>
      {list.length ? list.map((c) => (c.sys ? <p key={c.n} className={`font-bold ${c.ok ? "text-[#34D399]" : "text-[#F59E0B]"}`}>{c.who === me ? "Bạn đoán ra rồi!" : c.text}</p>
        : <p key={c.n} className="break-words"><b className={c.id === me ? "text-[#F59E0B]" : c.in ? "text-[#34D399]" : "text-[#8FC1F5]"}>{name(c)}:</b> {c.text}{c.near && c.t === view.no && <b className="text-[#F59E0B]"> gần đúng rồi!</b>}</p>))
        : <p className="text-slate-400">{empty}</p>}
    </div>
  );
}

function GuessForm({ ctl, knows }) {
  const [msg, setMsg] = useState("");
  const [wait, setWait] = useState(false);
  useEffect(() => { if (!wait) return undefined; const t = setTimeout(() => setWait(false), GUESS_GAP); return () => clearTimeout(t); }, [wait]);
  const hint = knows ? "Nhắn với người đã đoán ra" : "Bạn đoán là gì?";
  return (
    <form className="shrink-0 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!msg.trim() || wait) return; ctl.act("GUESS", msg); setMsg(""); setWait(true); }}>
      <input id="guess" value={msg} maxLength={GUESS_CHARS} onChange={(e) => setMsg(e.target.value)} placeholder={hint} aria-label={hint} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="send" className={`${FIELD} flex-1 min-w-0 ${knows ? "!border-[#10B981]" : ""}`} />
      <button type="submit" aria-label="Gửi" disabled={!msg.trim() || wait} onPointerDown={(e) => e.preventDefault()} className="w-12 h-12 shrink-0 rounded-xl bg-[#F59E0B] text-[#0B0B0F] grid place-items-center disabled:opacity-40 active:scale-95 transition-transform"><Send size={20} /></button>
    </form>
  );
}

/** Tranh bậy hoặc viết chữ: cả phòng bỏ tranh, hoặc báo cáo. */
function SkipSheet({ view, secret, painter, ctl, onClose }) {
  const people = React.useContext(People);
  return (
    <Sheet title="Tranh này có vấn đề?" onClose={onClose}>
      <p className="text-slate-200 mb-4">Vẽ bậy hoặc viết chữ thay vì vẽ thì cả phòng có thể bỏ tranh. Cần {view.skipNeed} người đồng ý, đang có {view.skips}.</p>
      <div className="flex flex-col gap-3">
        <Btn kind={secret.skip ? "ghost" : "red"} onClick={() => { ctl.act("SKIP"); onClose(); }}>{secret.skip ? "Thôi, giữ tranh này" : "Bỏ tranh này"}</Btn>
        {painter && people && <Btn kind="ghost" onClick={() => { onClose(); people.report(painter); }}><Flag size={18} />Báo cáo {painter.name}</Btn>}
      </div>
    </Sheet>
  );
}

const FlagBtn = ({ view, onClick }) => <button type="button" onClick={() => { Sound.tap(); onClick(); }} aria-label="Tranh này có vấn đề" className="absolute top-1 right-1 w-11 h-11 grid place-items-center"><span className="min-w-[30px] h-[30px] px-1.5 rounded-full bg-[#0B0B0F]/70 text-white flex items-center justify-center gap-1 text-[13px] font-bold"><Flag size={15} />{view.skips > 0 && `${view.skips}/${view.skipNeed}`}</span></button>;
const topicOf = (view) => (view.theme ? `. Chủ đề: ${view.theme}` : "");

function Guess({ view, me, mine, secret, ctl }) {
  const [skip, setSkip] = useState(false);
  const painter = view.players.find((p) => p.id === view.drawer);
  const knows = !!secret.word;
  const answer = <p className="comic text-[28px] leading-none text-[#34D399] truncate" data-testid="answer">{secret.word}</p>;
  return (<>
    <Frame rest={330} tightRest={188}>
      {({ tight, size }) => (<>
        {tight ? <div className="shrink-0 h-11 flex items-center gap-2"><div className="flex-1 min-w-0 flex justify-center">{knows ? answer : <Mask small text={view.mask} />}</div><Ring view={view} size={42} /></div> : <>
          <PhaseBar view={view} title={`${painter?.name || "Người đã rời"} đang vẽ`} sub={painter?.connected ? `Vòng ${view.round}/${view.settings.rounds}${topicOf(view)}` : "Đang mất mạng, chờ một chút"} />
          <div className="shrink-0 h-9 grid place-items-center">{knows ? answer : <Mask text={view.mask} />}</div>
        </>}
        <Paper size={size} hide={painter?.off ? "Bạn đã ẩn người này nên tranh cũng được che." : null}>
          <FlagBtn view={view} onClick={() => setSkip(true)} />
        </Paper>
        {!tight && <Strip view={view} me={me} />}
        <Feed view={view} me={me} empty="Gõ đáp án bên dưới, không cần bỏ dấu. Đoán càng nhanh càng nhiều điểm." />
        {mine?.inGame && <GuessForm ctl={ctl} knows={knows} />}
      </>)}
    </Frame>
    {skip && <SkipSheet view={view} secret={secret} painter={painter} ctl={ctl} onClose={() => setSkip(false)} />}
  </>);
}

const Tool = ({ label, on, children, ...rest }) => (
  <button type="button" aria-label={label} title={label} aria-pressed={on} className={`flex-1 min-w-0 h-11 rounded-xl grid place-items-center active:scale-95 transition-transform disabled:opacity-35 ${on ? "bg-[#F59E0B] text-[#0B0B0F]" : "bg-slate-800 text-slate-100"}`} {...rest}>{children}</button>
);
/** Bảng vẽ kèm bút, màu, tẩy. off: đã nộp tranh, khóa bút. */
function Easel({ size, off }) {
  const [pen, setPen] = useState({ tool: "pen", color: 1, size: 0 });
  const [sure, setSure] = useState(false);
  const [some, setSome] = useState(Ink.ops.length > 0);
  useEffect(() => { Ink.onChange = () => setSome(Ink.ops.length > 0); return () => { Ink.onChange = () => {}; }; }, []);
  useEffect(() => { if (!sure) return undefined; const t = setTimeout(() => setSure(false), 2500); return () => clearTimeout(t); }, [sure]);
  const set = (x) => { Sound.tap(); setPen({ ...pen, ...x }); };
  return (<>
    <Paper size={size} pen={off ? null : pen} />
    <div className={`shrink-0 flex gap-1.5 ${off ? "invisible" : ""}`} role="toolbar" aria-label="Dụng cụ">
      <Tool label="Bút" on={pen.tool === "pen"} onClick={() => set({ tool: "pen" })}><Pencil size={20} /></Tool>
      <Tool label="Đổ màu" on={pen.tool === "fill"} onClick={() => set({ tool: "fill" })}><PaintBucket size={20} /></Tool>
      <Tool label="Tẩy" on={pen.tool === "erase"} onClick={() => set({ tool: "erase" })}><Eraser size={20} /></Tool>
      {["Nét mảnh", "Nét vừa", "Nét to"].map((label, i) => <Tool key={label} label={label} on={pen.size === i} onClick={() => set({ size: i, tool: pen.tool === "fill" ? "pen" : pen.tool })}><span className="rounded-full bg-current" style={{ width: 7 + i * 7, height: 7 + i * 7 }} /></Tool>)}
      <Tool label="Bỏ nét vừa vẽ" disabled={!some} onClick={() => { Sound.tap(); Ink.add({ u: 1 }); }}><Undo2 size={20} /></Tool>
      <Tool label={sure ? "Bấm lần nữa để xóa hết" : "Xóa hết"} disabled={!some} onClick={() => { Sound.tap(); if (sure) Ink.add({ x: 1 }); setSure(!sure); }}>{sure ? <b className="text-[12px] leading-tight text-[#FF8A8A]">Xóa hết?</b> : <Trash2 size={20} />}</Tool>
    </div>
    <div className={`shrink-0 grid grid-cols-7 gap-1.5 ${off ? "invisible" : ""}`} role="radiogroup" aria-label="Màu">
      {[1, 2, 3, 4, 5, 6, 7, 0, 8, 9, 10, 11, 12, 13].map((i) => <button key={i} type="button" role="radio" aria-checked={pen.color === i && pen.tool !== "erase"} aria-label={COLOR_NAMES[i]} onClick={() => set({ color: i, tool: pen.tool === "erase" ? "pen" : pen.tool })} className={`h-[34px] rounded-lg border-[3px] active:scale-95 transition-transform ${pen.color === i && pen.tool !== "erase" ? "border-[#F59E0B] shadow-[0_0_0_2px_#fff]" : "border-slate-600"}`} style={{ background: COLORS[i] }} />)}
    </div>
  </>);
}
function Draw({ view, me, secret }) {
  const rest = view.players.filter((p) => p.inGame && p.isAlive && p.id !== me);
  return (
    <Frame rest={276}>
      {({ size }) => (<>
        <PhaseBar view={view} title={<span data-testid="word">{secret.word}</span>} sub={`${rest.filter((p) => p.knows).length}/${rest.length} đoán ra. Đừng viết chữ`} />
        <Easel size={size} />
        <Feed view={view} me={me} empty="Mọi người đoán gì sẽ hiện ở đây." className="flex-1 min-h-0" />
      </>)}
    </Frame>
  );
}

/* ── Thi Vẽ: cả phòng cùng vẽ một từ rồi chấm sao ── */

function Paint({ view, mine, ctl }) {
  const here = view.players.filter((p) => p.inGame && p.isAlive && p.connected);
  const done = !!mine?.ready;
  return (
    <Frame rest={294}>
      {({ size }) => (<>
        <PhaseBar view={view} title={<span data-testid="word">{view.word}</span>} sub={`Vòng ${view.round}/${view.settings.rounds}. Ai cũng vẽ từ này`} />
        <Easel size={size} off={done || !mine?.inGame} />
        <div className="flex-1 min-h-0 flex flex-col justify-end gap-1.5">
          <p className="text-center text-[14px] text-slate-200" role="status">{here.filter((p) => p.ready).length}/{here.length} người đã vẽ xong</p>
          {mine?.inGame && <Btn kind={done ? "ghost" : "green"} className="w-full" onClick={() => ctl.act("READY", !done)}>{done ? <><Pencil size={20} />Vẽ tiếp</> : <><Check size={22} />Vẽ xong rồi</>}</Btn>}
        </div>
      </>)}
    </Frame>
  );
}

const Hang = ({ view }) => (
  <Screen top={<PhaseBar view={view} title="Hạ bút!" sub={`Vòng ${view.round}/${view.settings.rounds}`} />} center>
    <DrawScene className="w-full max-h-[240px] rounded-3xl bg-[#0B7A55] bob" />
    <p className="comic text-[30px] leading-tight text-center mt-5" role="status">Đang treo tranh lên tường…</p>
    <p className="text-center text-slate-200 mt-2">Chuẩn bị chấm sao cho từng bức.</p>
  </Screen>
);

const Star = ({ on, size = 44 }) => <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true"><path d="M24 4 L30 17.500 L44.500 19 L33.700 28.800 L36.800 43 L24 35.700 L11.200 43 L14.300 28.800 L3.500 19 L18 17.500 Z" fill={on ? "#FFD84D" : "#1E293B"} stroke={on ? "#0B0B0F" : "#64748B"} strokeWidth="3" strokeLinejoin="round" /></svg>;
const SAY = ["Chạm vào sao để chấm", "Ơ, cái gì đây?", "Cũng hơi giống", "Nhìn ra rồi", "Đẹp đấy!", "Tuyệt tác!"];
const wallKey = (view) => `${view.rid}|${view.no}|`;

function Rate({ view, mine, secret, ctl }) {
  const { pic } = view;
  const [n, setN] = useState(secret.stars || 0);
  const [skip, setSkip] = useState(false);
  // Giữ một bản nhỏ của tranh để hiện ở kết quả và phòng tranh; tên người vẽ điền sau, lúc công bố.
  useEffect(() => {
    const keep = () => { if (Ink.k === `${wallKey(view)}${pic.no}`) Ink.keep(`${view.rid}|${view.gid}`, Ink.k, { word: view.word, name: "" }); };
    Ink.onChange = keep;
    keep();
    return () => { Ink.onChange = () => {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (<>
    <Frame rest={290}>
      {({ size }) => (<>
        <PhaseBar view={view} title={view.word} sub={`Tranh ${pic.at + 1}/${pic.of}, giấu tên họa sĩ`} />
        <Paper size={size}>{!secret.mine && <FlagBtn view={view} onClick={() => setSkip(true)} />}</Paper>
        {secret.mine ? <p className="comic text-[28px] text-center mt-3" data-testid="own">Tranh của bạn!</p> : mine?.inGame && (<>
          <div className="shrink-0 flex justify-center gap-1 mt-2" role="radiogroup" aria-label="Chấm sao">
            {Array.from({ length: STARS }, (_, i) => i + 1).map((k) => <button key={k} type="button" role="radio" aria-checked={n === k} aria-label={`${k} sao`} onClick={() => { Sound.tap(); buzz(20); setN(k); ctl.act("STAR", { no: pic.no, n: k }); }} className="w-[58px] h-[58px] grid place-items-center active:scale-90 transition-transform"><Star on={k <= n} size={50} /></button>)}
          </div>
          <p className="shrink-0 text-center text-[18px] font-bold" role="status">{SAY[n]}</p>
        </>)}
        <p className="shrink-0 text-center text-[14px] text-slate-200">{pic.rated}/{pic.need} người đã chấm</p>
      </>)}
    </Frame>
    {skip && <SkipSheet view={view} secret={secret} ctl={ctl} onClose={() => setSkip(false)} />}
  </>);
}

function Result({ view, me }) {
  const { rows, by } = view.show;
  const people = React.useContext(People);
  const find = (id) => view.players.find((p) => p.id === id);
  const best = find(by);
  const top = rows.find((x) => x.id === by);
  const [who, setWho] = useState(null);
  useLayoutEffect(() => Ink.label(wallKey(view), (no) => { const x = rows.find((r) => String(r.no) === no); return x && !x.bad && !find(x.id)?.off ? { name: x.name, stars: x.stars } : null; }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const shot = (no) => Ink.shots.find((s) => s.k === `${wallKey(view)}${no}`)?.url;
  const toss = best && by !== me && people?.toss && people.tossable(best);
  const idle = view.players.filter((p) => p.inGame && !rows.some((x) => x.id === p.id));
  return (<>
    <Frame rest={toss ? 430 : 350}>
      {({ size }) => (<>
        <PhaseBar view={view} title={view.show.word} sub={`Kết quả vòng ${view.round}/${view.settings.rounds}`} />
        {by ? <>
          <p className="shrink-0 flex items-center justify-center gap-1.5 text-[17px] font-bold" data-testid="best"><span className="truncate"><span className="text-[#F59E0B]">{by === me ? "Bạn" : top.name}</span> vẽ đẹp nhất</span><Star on size={24} />{starText(top.stars)}</p>
          <Paper size={size} hide={best?.off ? "Bạn đã ẩn người này nên tranh cũng được che." : null} />
          {toss && <div className="shrink-0 max-h-[72px] overflow-y-auto noscroll"><TossRow p={best} onDone={() => {}} /></div>}
        </> : <p className="comic text-[26px] text-center my-6">{rows.length ? "Chưa tranh nào được chấm" : "Không ai vẽ gì cả!"}</p>}
        <ol className="flex-1 min-h-0 overflow-y-auto noscroll space-y-1.5" data-testid="rows">
          {rows.map((x) => { const p = find(x.id); return (
            <li key={x.no} data-who={x.id} className={`relative rounded-xl bg-slate-900/80 border-2 px-2 py-1 flex items-center gap-2 ${x.id === me ? "border-[#F59E0B]" : "border-white/10"}`}>
              {shot(x.no) && <img src={shot(x.no)} alt="" className="w-[60px] h-[50px] shrink-0 rounded-md border-2 border-[#0B0B0F] bg-white" />}
              <Face i={p?.avatar} className="w-9 h-9 shrink-0" />
              <b className="flex-1 min-w-0 truncate text-[15px]">{x.id === me ? `${x.name} (bạn)` : x.name}</b>
              {x.bad ? <span className="text-[14px] text-slate-300">Cả phòng đã bỏ</span> : <><span className="flex items-center gap-1 font-bold tabular-nums"><Star on size={20} />{starText(x.stars)}</span><b className="min-w-[44px] text-right text-[#34D399] tabular-nums">+{x.got}</b></>}
              {p && x.id !== me && <button type="button" aria-label={`Xem ${x.name}`} onClick={() => { Sound.tap(); setWho(x.id); }} className="absolute inset-0 rounded-xl" />}
            </li>
          ); })}
          {idle.map((p) => <li key={p.id} className="rounded-xl bg-slate-900/80 border-2 border-white/10 px-2 py-1 flex items-center gap-2 opacity-70"><Face i={p.avatar} className="w-9 h-9 shrink-0" /><b className="flex-1 truncate text-[15px]">{p.name}</b><span className="text-[14px]">Không vẽ</span></li>)}
        </ol>
      </>)}
    </Frame>
    {who && find(who) && <PersonSheet p={find(who)} onClose={() => setWho(null)} />}
  </>);
}

/** Bảng điểm trong ván. won: điểm vừa được trong lượt. */
const Scores = ({ view, me, big }) => (
  <ol className="space-y-1.5" data-testid="scores">
    {ranked(view).map((p, _, all) => (
      <li key={p.id} data-who={p.id} className={`rounded-xl bg-slate-900/80 border-2 px-2 py-1 flex items-center gap-2 ${p.id === me ? "border-[#F59E0B]" : "border-white/10"} ${p.isAlive ? "" : "opacity-50"}`}>
        <b className="w-5 text-center">{1 + all.filter((x) => x.pts > p.pts).length}</b><Face i={p.avatar} className={`${big ? "w-10 h-10" : "w-8 h-8"} shrink-0`} />
        <b className="flex-1 min-w-0 truncate text-[15px]">{p.id === me ? `${p.name} (bạn)` : p.name}{!p.isAlive && <span className="font-medium text-slate-300"> đã rời</span>}</b>
        {p.got > 0 && <span className="font-bold text-[#34D399]">+{p.got}</span>}<b className="min-w-[44px] text-right tabular-nums">{p.pts}</b>
      </li>
    ))}
  </ol>
);

function Pick({ view, me, secret, ctl }) {
  const painter = view.players.find((p) => p.id === view.drawer);
  const [sent, setSent] = useState(false);
  if (view.drawer === me) {
    return (
      <Screen top={<PhaseBar view={view} title="Đến lượt bạn vẽ" sub={`Vòng ${view.round}/${view.settings.rounds}. Hết giờ máy tự chọn`} />} center>
        <Face i={painter?.avatar} className="w-28 h-28 mx-auto bob" />
        <p className="comic text-[30px] text-center mt-2 mb-5">Chọn từ để vẽ</p>
        <div className="flex flex-col gap-4 mx-1">{(secret.choices || []).map((w, i) => <Btn key={w} data-testid="choice" disabled={sent} className="!min-h-[64px] !text-[22px]" onClick={() => { setSent(true); ctl.act("PICK", i); }}>{w}</Btn>)}</div>
      </Screen>
    );
  }
  return (
    <Screen top={<PhaseBar view={view} title={`Vòng ${view.round}/${view.settings.rounds}`} sub={view.theme ? `Chủ đề: ${view.theme}` : "Sắp có tranh mới"} />}>
      <div className="shrink-0 text-center my-3" role="status"><Face i={painter?.avatar} className="w-28 h-28 mx-auto bob" /><p className="comic text-[28px] leading-tight mt-2"><span className="text-[#F59E0B]">{painter?.name || "Người đã rời"}</span> đang chọn từ…</p></div>
      <Scores view={view} me={me} />
    </Screen>
  );
}

const WHY = { all: "Ai cũng đoán ra!", time: "Hết giờ!", skip: "Cả phòng đã bỏ tranh này", gone: "Người vẽ đã rời đi" };
function Show({ view, me }) {
  const { word, by, name, why, right, crowd } = view.show;
  const painter = view.players.find((p) => p.id === by);
  const people = React.useContext(People);
  const bad = why === "skip" || painter?.off;
  useEffect(() => { if (!bad) Ink.keep(`${view.rid}|${view.gid}`, Ink.k, { word, name }); else Ink.drop(Ink.k); }, [bad]); // eslint-disable-line react-hooks/exhaustive-deps
  const toss = painter && by !== me && people?.toss && people.tossable(painter);
  return (
    <Frame rest={toss ? 400 : 330}>
      {({ size }) => (<>
        <PhaseBar view={view} title={WHY[why]} sub={right ? `${right}/${crowd} người đoán ra` : "Không ai đoán ra"} />
        <p className="shrink-0 text-center leading-none"><span className="text-[15px] font-semibold text-slate-200">Đáp án là </span><b className="comic text-[34px] leading-none text-[#F59E0B]" data-testid="solved">{word}</b></p>
        <Paper size={size} hide={why === "skip" ? "Tranh đã bị cả phòng bỏ." : painter?.off ? "Bạn đã ẩn người này nên tranh cũng được che." : null} />
        <p className="shrink-0 text-center text-[14px] text-slate-200 -mb-1">Tranh của <b>{by === me ? "bạn" : name}</b></p>
        {toss && <div className="shrink-0 max-h-[72px] overflow-y-auto noscroll"><TossRow p={painter} onDone={() => {}} /></div>}
        <div className="flex-1 min-h-0 overflow-y-auto noscroll"><Scores view={view} me={me} /></div>
      </>)}
    </Frame>
  );
}

function DrawEnd({ view, me, isHost, tierUp, ctl, own, onLeave }) {
  const list = ranked(view);
  const won = list.filter((p) => p.won);
  const [big, setBig] = useState(null);
  const shots = Ink.gid === `${view.rid}|${view.gid}` ? Ink.shots : [];
  return (<>
    <Confetti />
    <Screen
      top={<TopBar title="Tổng kết" onBack={onLeave} />}
      foot={isHost ? <>
        {(ctl.keyError || view.error) && <Alert onClose={() => ctl.clearError()}>{ctl.keyError || view.error}</Alert>}
        {own}
        <div className="flex gap-3"><Btn kind="ghost" onClick={() => ctl.toLobby()}>Phòng chờ</Btn><Btn className="flex-1" disabled={view.busy} onClick={() => ctl.start()}><Sparkles size={22} />Ván mới</Btn></div>
      </> : <>{view.error && <Alert>{view.error}</Alert>}<Wait>Chờ chủ phòng mở ván mới…</Wait></>}
    >
      <div className="sticker rounded-3xl mx-1 mt-1 px-4 pt-3 pb-4 shrink-0 text-center bg-[#F59E0B] text-[#0B0B0F]">
        <div className="flex justify-center -mb-1">{won.slice(0, 4).map((p) => <Face key={p.id} i={p.avatar} className="w-20 h-20 -mx-1" />)}</div>
        <h2 className="comic text-[clamp(26px,8vw,36px)] truncate" data-testid="winner">{won.length ? `${won.map((p) => p.name).join(", ")} thắng!` : "Không ai thắng"}</h2>
        <p className="font-semibold">{won.length ? `${won[0].pts} điểm trong ván này` : "Ván này chưa ai có điểm."}</p>
      </div>
      {tierUp && <TierUp name={tierUp} />}
      <TitleList view={view} me={me} titles={view.end.titles} names={DRAW_TITLES} />
      <h3 className="font-bold mt-4 mb-2 shrink-0">Điểm ván này</h3>
      <div className="shrink-0"><Scores view={view} me={me} big /></div>
      {shots.length > 0 && <>
        <h3 className="font-bold mt-4 mb-2 shrink-0">Phòng tranh</h3>
        <ul className="grid grid-cols-2 gap-3 shrink-0 px-1" data-testid="gallery">
          {shots.map((s) => <li key={s.k}><button type="button" onClick={() => { Sound.tap(); setBig(s); }} className="w-full"><img src={s.url} alt={`Tranh ${s.word} của ${s.name}`} className={`w-full ${PAPER}`} /><b className="block mt-1.5 truncate">{s.word}</b><span className="block text-[13px] text-slate-300 truncate -mt-0.5">{s.name} vẽ</span></button></li>)}
        </ul>
      </>}
      <h3 className="font-bold mt-4 mb-2 shrink-0">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3>
      <Ranking tap view={view} me={me} />
    </Screen>
    {big && <button type="button" aria-label="Đóng tranh" onClick={() => setBig(null)} className="absolute inset-0 z-40 bg-black/85 flex flex-col items-center justify-center px-5"><img src={big.url} alt={`Tranh ${big.word} của ${big.name}`} className={`w-full ${PAPER}`} /><b className="comic text-[36px] mt-4">{big.word}</b><span className="text-slate-200">{big.name} vẽ{big.stars ? `, được ${starText(big.stars)} sao` : ""}</span></button>}
  </>);
}

/** Chọn màn hình theo chặng của ván. */
export function DrawGame(props) {
  const { view, me, secret } = props;
  const { phase } = view;
  const rate = view.settings.mode === "rate";
  const turn = `${view.rid}|${view.no}${phase === "RATE" ? `|${view.pic.no}` : rate && phase === "SHOW" ? "|xong" : ""}`;
  const mine = view.drawer === me;
  useLayoutEffect(() => { if (phase !== "END_GAME") { Ink.use(turn); Ink.slow = rate; } }, [turn, phase, rate]);
  const knows = phase === "DRAW" && !mine && !!secret.word;
  const right = view.players.filter((p) => p.knows).length;
  const was = useRef(null);
  useEffect(() => {
    const old = was.current;
    was.current = { turn, phase, right, knows };
    if (!old) return;
    if (old.turn !== turn || old.phase !== phase) {
      if ((phase === "PICK" && mine) || phase === "PAINT") { Sound.turn(); buzz([80, 50, 80]); } else if (phase === "DRAW" || phase === "HANG") Sound.radar(); else if (phase === "RATE") Sound.enter(); else if (phase === "SHOW") Sound.open();
    } else if (knows && !old.knows) { Sound.turn(); buzz(60); } else if (right > old.right) Sound.enter();
  }, [turn, phase, right, knows]); // eslint-disable-line react-hooks/exhaustive-deps
  const Part = { PICK: Pick, DRAW: mine ? Draw : Guess, PAINT: Paint, HANG: Hang, RATE: Rate, SHOW: rate ? Result : Show, END_GAME: DrawEnd }[phase];
  return Part ? <Part key={`${phase}|${turn}`} {...props} /> : null;
}

/* Phần của Họa Sĩ Tay Mơ trong phòng chờ */
export const DrawSetup = {
  min: MIN_DRAW,
  minFor: (s) => (s.mode === "rate" ? MIN_RATE : MIN_DRAW),
  /** Chọn chế độ ngay ở phòng chờ. */
  Mode: ({ s, set }) => <Segment label="Chế độ" value={s.mode} options={Object.entries(MODES)} onChange={(mode) => set({ mode })} />,
  noBots: true,
  summary({ s, isHost, hint }) {
    return { main: `${MODES[s.mode]}: ${s.rounds} vòng, vẽ ${s.drawSec} giây`, more: [s.mode === "rate" ? "Cả phòng cùng vẽ một từ rồi chấm sao" : s.hints ? `Mở dần ${s.hints} chữ gợi ý` : "Không gợi ý chữ", isHost && `Chủ đề: ${hint.trim() || "AI tự nghĩ"}`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] };
  },
  Form({ s, set, hint, setHint }) {
    const i = DRAW_SECONDS.indexOf(s.drawSec);
    return (<>
      <Stepper label="Số vòng" value={`${s.rounds} vòng`} canDown={s.rounds > 1} canUp={s.rounds < MAX_ROUNDS} onDown={() => set({ rounds: s.rounds - 1 })} onUp={() => set({ rounds: s.rounds + 1 })} />
      <Stepper label="Thời gian vẽ" value={`${s.drawSec} giây`} canDown={i > 0} canUp={i < DRAW_SECONDS.length - 1} onDown={() => set({ drawSec: DRAW_SECONDS[i - 1] })} onUp={() => set({ drawSec: DRAW_SECONDS[i + 1] })} />
      {s.mode !== "rate" && <Stepper label="Chữ gợi ý" value={s.hints ? `${s.hints} chữ` : "Không"} canDown={s.hints > 0} canUp={s.hints < MAX_HINTS} onDown={() => set({ hints: s.hints - 1 })} onUp={() => set({ hints: s.hints + 1 })} />}
      <div className="shrink-0"><p className="font-semibold mb-2">Chủ đề</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn chủ đề">{["", ...TOPICS].map((t) => <button key={t} type="button" aria-pressed={hint.trim() === t} onClick={() => { Sound.tap(); setHint(t); }} className={`min-h-[40px] px-3 rounded-full text-[14px] font-bold ${hint.trim() === t ? "bg-[#DCEBFC] text-[#0B0B0F]" : "bg-slate-800 text-slate-200"}`}>{t || "Ngẫu nhiên"}</button>)}</div>
      </div>
      <input id="topic-hint" value={hint} maxLength={60} onChange={(e) => setHint(e.target.value)} placeholder="Hoặc gõ chủ đề khác" aria-label="Chủ đề gợi ý" autoComplete="off" className={`${FIELD} shrink-0`} />
    </>);
  },
};

export const DrawRules = () => (
  <>
    <h3 className="comic text-[24px] mb-2">Đoán Tranh</h3>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Mỗi lượt một người làm họa sĩ, chọn 1 trong 3 từ do AI nghĩ ra rồi vẽ. Không được viết chữ hay số.</li>
      <li>Những người còn lại nhìn tranh và gõ đáp án. Không cần gõ dấu, và thiếu chữ “con”, “cái”, “quả” vẫn tính là đúng.</li>
      <li>Đoán đúng thì cả phòng chỉ biết là bạn đã đoán ra, không ai thấy đáp án. Gõ gần đúng thì chỉ mình bạn được báo.</li>
      <li>Từ nửa sau của lượt, vài chữ cái trong đáp án hiện dần ra.</li>
      <li>Đoán đúng được từ 100 tới 300 điểm, càng nhanh càng nhiều. Họa sĩ được điểm trung bình của mọi người đoán, nên vẽ càng dễ hiểu càng có lợi.</li>
      <li>Ai cũng vẽ xong là hết một vòng. Hết số vòng, người nhiều điểm nhất thắng.</li>
      <li>Vào giữa ván vẫn chơi được ngay. Tranh bậy thì bấm lá cờ ở góc tranh, quá nửa số người đoán đồng ý là bỏ tranh.</li>
    </ol>
    <h3 className="comic text-[24px] mt-5 mb-2">Thi Vẽ</h3>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Từ 3 người. Cả phòng cùng vẽ một từ do AI nghĩ ra. Ai cũng bấm “Vẽ xong rồi” thì khỏi chờ hết giờ.</li>
      <li>Từng bức tranh hiện lên, không ghi tên. Mọi người chấm từ 1 tới 5 sao, không tự chấm tranh mình.</li>
      <li>Điểm của tranh là số sao trung bình nhân 60. Từ 5 người chấm thì bỏ một điểm cao nhất và một điểm thấp nhất cho công bằng.</li>
      <li>Cuối vòng mới biết ai vẽ bức nào. Hết số vòng, người nhiều điểm nhất thắng.</li>
    </ol>
    <p className="mt-4 text-sm text-slate-300">Điểm xếp hạng: hạng nhất +3, nhì +2, ba +1. Phòng 2 người thì người thắng +1, phòng 3 người thì nhất +2, nhì +1.</p>
  </>
);

/** Tranh trên thẻ chọn game: họa sĩ tay mơ bên bức tranh con mèo méo mó. */
export const DrawScene = ({ className = "" }) => {
  const L = { stroke: "#0B0B0F", strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" };
  return (
    <svg viewBox="0 0 300 170" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx="40" cy="30" r="46" fill="#fff" opacity=".14" /><circle cx="280" cy="150" r="60" fill="#fff" opacity=".14" />
      <g transform="translate(150 8) rotate(4)">
        <path d="M22 100 L10 168 M96 100 L108 168" stroke="#fff" strokeWidth="15" strokeLinecap="round" /><rect x="-6" y="-2" width="130" height="112" rx="8" fill="#fff" stroke="#fff" strokeWidth="9" />
        <g {...L}><path d="M22 100 L10 168 M96 100 L108 168" strokeWidth="9" /><path d="M22 100 L10 168 M96 100 L108 168" stroke="#B9713F" strokeWidth="4.500" /><rect x="-6" y="-2" width="130" height="112" rx="8" fill="#B9713F" /><rect x="4" y="8" width="110" height="92" rx="3" fill="#fff" /></g>
        <g fill="none" stroke="#0B0B0F" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round">
          <path d="M34 48 Q30 26 36 20 Q46 26 52 34 Q62 31 70 35 Q78 22 86 20 Q90 36 86 52 Q90 78 60 82 Q28 80 34 48 Z" fill="#F97316" />
          <circle cx="49" cy="52" r="6" fill="#fff" strokeWidth="3" /><circle cx="73" cy="50" r="8" fill="#fff" strokeWidth="3" /><path d="M50 52 v1 M75 51 v1 M58 63 L63 63 L60 67 Z M60 67 Q55 75 49 70 M60 67 Q66 76 72 69" strokeWidth="3" />
          <path d="M20 58 L36 61 M18 69 L36 67 M104 54 L86 59 M106 67 L87 66" stroke="#8B5CF6" strokeWidth="3.500" />
        </g>
      </g>
      <g transform="translate(26 36) scale(1.18)"><Bust a={AVATARS[2]} /></g>
      <g transform="translate(140 122) rotate(-38)"><path d="M-6 0 H46" stroke="#fff" strokeWidth="20" strokeLinecap="round" /><g {...L}><path d="M0 -6 H36 V6 H0 Z" fill="#FFD84D" /><path d="M36 -6 L50 0 L36 6 Z" fill="#F7C9A3" /><path d="M45 -2.200 L50 0 L45 2.200 Z" fill="#0B0B0F" /><path d="M-8 -6 H0 V6 H-8 Z" fill="#F472B6" /></g><circle cx="8" cy="3" r="9" fill="#E0A06C" {...L} /></g>
    </svg>
  );
};
