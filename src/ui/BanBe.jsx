/* Bạn bè: danh sách, lời mời kết bạn, ai đang online, và mời bạn vào phòng. Máy chủ: ../online/friends.js. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, LogIn, UserPlus, X } from "lucide-react";
import { Accounts, Alert, Btn, Cloud, FIELD, Face, IconBtn, Sheet, Sound, TIERS, tierOf } from "./chung.jsx";

const NOBODY = { friends: [], asks: [], sent: [], blocked: [] };
const PULSE_MS = 20e3; // hỏi thăm máy chủ mỗi chừng này khi đang rảnh
const SLOW_MS = 60e3; // chưa có bạn nào, hoặc để máy đó không chạm gì đã lâu
const IDLE_MS = 5 * 60e3;

/**
 * Giữ danh sách bạn và lời mời luôn mới. user trống là khách: không gọi máy chủ.
 * quiet: đang giữa ván thì không hỏi thăm, để không làm phiền và đỡ tốn lượt; phòng tự báo là mình đang online.
 */
export function useFriends({ user, quiet, onInvite }) {
  const [list, setList] = useState(NOBODY);
  const [asks, setAsks] = useState(0);
  const [invites, setInvites] = useState([]);
  const now = useRef({});
  now.current.user = user;
  now.current.onInvite = onInvite;

  const load = useCallback(async () => {
    const who = now.current.user;
    if (!who) return;
    const next = await Cloud.call("GET", "/friends");
    if (now.current.user !== who) return;
    setList(next); setAsks(next.asks.length);
    now.current.any = `${next.asks.length}|${next.friends.length ? 1 : 0}`; // vừa có bạn đầu tiên thì hỏi thăm nhanh lên ngay
  }, []);
  useEffect(() => {
    setList(NOBODY); setAsks(0); setInvites([]);
    now.current.known = []; now.current.any = undefined; now.current.at = 0;
    load().catch(() => {});
  }, [user, load]);

  useEffect(() => {
    if (!user || quiet) return undefined;
    const s = now.current;
    let touched = Date.now();
    let busy = false;
    const pulse = async () => {
      if (busy || document.hidden) return;
      busy = true; s.at = Date.now();
      try {
        const r = await Cloud.call("POST", "/friends/pulse", {});
        if (s.user !== user) return;
        setInvites(r.invites);
        const keys = r.invites.map((x) => `${x.id}|${x.at}`);
        if (keys.some((k) => !s.known.includes(k))) s.onInvite?.();
        s.known = keys;
        const state = `${r.asks}|${r.friends}`;
        if (s.any !== undefined && s.any !== state) load().catch(() => {});
        s.any = state;
        setAsks(r.asks);
      } catch { /* mất mạng thì lần sau hỏi lại */ } finally { busy = false; }
    };
    const touch = () => { touched = Date.now(); };
    const wake = () => { if (!document.hidden) { touch(); if (Date.now() - s.at > 5000) pulse(); } };
    const t = setInterval(() => {
      const calm = s.any?.endsWith("|0") || Date.now() - touched > IDLE_MS;
      if (Date.now() - s.at >= (calm ? SLOW_MS : PULSE_MS) - 500) pulse();
    }, 2000);
    if (Date.now() - (s.at || 0) > 5000) pulse();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pointerdown", touch);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", wake); window.removeEventListener("pointerdown", touch); };
  }, [user, quiet, load]);

  const tie = (id) => (!id ? "" : list.friends.some((x) => x.id === id) ? "friend" : list.blocked.some((x) => x.id === id) ? "blocked" : list.sent.some((x) => x.id === id) ? "sent" : "");
  return {
    list, asks, invites, tie, load,
    async ask(who) { const r = await Cloud.call("POST", "/friends/ask", who); await load().catch(() => {}); return r; },
    async act(id, action) { await Cloud.call("POST", "/friends/act", { id, action }); await load().catch(() => {}); },
    invite: (id, code) => Cloud.call("POST", "/friends/invite", { id, code }),
    done(id) { setInvites((l) => l.filter((x) => x.id !== id)); Cloud.call("POST", "/friends/seen", { id }).catch(() => {}); },
  };
}

/** Lời mời vào phòng, trượt xuống từ mép trên. */
export const InviteBar = ({ x, game, leaving, onTake, onSkip }) => (
  <div className="absolute inset-x-3 z-30 rise sticker rounded-2xl bg-[#DCEBFC] text-[#0B0B0F] p-2 pl-3 flex items-center gap-2" style={{ top: "max(10px,env(safe-area-inset-top))" }} role="alert" data-testid="invite">
    <Face i={x.avatar} className="w-11 h-11 shrink-0" />
    <p className="flex-1 min-w-0 leading-tight"><b className="block truncate">{x.name}</b><span className="block text-[14px]">{leaving ? "Mời sang phòng" : "Mời bạn chơi"} {game}</span></p>
    <button type="button" onClick={() => { Sound.tap(); onTake(); }} className="min-h-[44px] px-4 rounded-xl bg-[#0A56C2] text-white font-extrabold whitespace-nowrap">Vào</button>
    <IconBtn label="Bỏ qua lời mời" className="!text-[#0B0B0F]" onClick={onSkip}><X size={20} /></IconBtn>
  </div>
);

const LIVE = { on: ["bg-[#34D399]", "Đang online"], room: ["bg-[#F59E0B]", "Đang trong phòng"], here: ["bg-[#34D399]", "Đang ở phòng này"], "": ["bg-slate-600", "Không online"] };
const SMALL = "min-h-[44px] px-3 rounded-xl font-bold whitespace-nowrap disabled:opacity-60";

const Group = ({ title, children }) => (
  <section className="mt-5"><h3 className="font-bold text-slate-300 text-[14px]">{title}</h3><ul className="divide-y divide-white/10">{children}</ul></section>
);
const Row = ({ x, sub, children, below }) => (
  <li className="py-1.5" data-testid="pal">
    <div className="flex items-center gap-2">
      <Face i={x.avatar} className="w-11 h-11 shrink-0" />
      <span className="flex-1 min-w-0 leading-tight"><b className="block truncate">{x.name}</b><span className="flex items-center gap-1.5 text-[13px] text-slate-300">{sub || TIERS[tierOf(x.points)][0]}</span></span>
      {children}
    </div>
    {below}
  </li>
);

/** room: view của phòng chờ đang ngồi, để hiện nút Mời. */
export function FriendsSheet({ friends, user, room, onAccount, onClose }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState(""); // đang mở phần Xóa, Chặn của ai
  const [invited, setInvited] = useState([]);
  const [ready, setReady] = useState(false);
  const { list, load } = friends;
  useEffect(() => {
    if (!user) return undefined;
    const get = () => { if (!document.hidden) load().then(() => setReady(true), (e) => { setReady(true); setError(e.message); }); };
    get();
    const t = setInterval(get, 20e3);
    return () => clearInterval(t);
  }, [user, load]);
  const run = async (key, job) => {
    if (busy) return;
    Sound.tap(); setBusy(key); setError(""); setSaid("");
    try { await job(); } catch (e) { setError(e.message); }
    setBusy("");
  };
  const add = () => run("add", async () => {
    const r = await friends.ask({ user: name });
    setSaid(r.state === "friend" ? `Bạn và ${r.name} đã là bạn.` : `Đã gửi lời mời tới ${r.name}. Khi họ đồng ý, hai bạn sẽ thấy nhau ở đây.`);
    setName("");
  });
  const act = (x, action) => run(`${x.id}${action}`, async () => { await friends.act(x.id, action); setOpen(""); });

  if (!user) return (
    <Sheet title="Bạn bè" onClose={onClose}>
      <p className="text-slate-200 mb-2">Bạn đang chơi khách. Kết bạn cần có tài khoản, để lần sau bạn bè còn tìm lại được bạn.</p>
      <p className="text-slate-300 mb-5">Chưa có tài khoản thì bạn vẫn mời được bằng cách gửi mã phòng.</p>
      <Btn className="w-full" onClick={onAccount}>{Accounts.any() ? <><LogIn size={20} />Đăng nhập</> : <><UserPlus size={20} />Tạo tài khoản</>}</Btn>
    </Sheet>
  );
  const pals = list.friends.map((x) => (room?.players.some((p) => p.pid === x.id) ? { ...x, live: "here" } : x));
  return (
    <Sheet title={room ? "Mời bạn bè" : "Bạn bè"} onClose={onClose}>
      {error && <Alert onClose={() => setError("")}>{error}</Alert>}
      {list.asks.length > 0 && (
        <Group title="Muốn kết bạn với bạn">
          {list.asks.map((x) => (
            <Row key={x.id} x={x} below={<button type="button" disabled={!!busy} onClick={() => act(x, "block")} className="min-h-[36px] ml-[52px] text-[14px] font-bold text-[#FF8A8A]">Chặn</button>}>
              <button type="button" disabled={!!busy} onClick={() => act(x, "accept")} className={`${SMALL} bg-[#10B981] text-[#0B0B0F]`}>Đồng ý</button>
              <IconBtn label={`Từ chối ${x.name}`} onClick={() => act(x, "decline")}><X size={20} /></IconBtn>
            </Row>
          ))}
        </Group>
      )}
      <Group title={`Bạn bè${pals.length ? ` (${pals.length})` : ""}`}>
        {pals.map((x) => (
          <Row
            key={x.id} x={x} sub={<><i className={`w-2.5 h-2.5 rounded-full ${LIVE[x.live][0]}`} />{LIVE[x.live][1]}</>}
            below={open === x.id && (
              <div className="flex gap-2 pt-1 pb-2">
                <Btn kind="ghost" className="flex-1" disabled={!!busy} onClick={() => act(x, "remove")}>Xóa bạn</Btn>
                <Btn kind="red" className="flex-1" disabled={!!busy} onClick={() => act(x, "block")}>Chặn</Btn>
              </div>
            )}
          >
            {room && (x.live === "on" || x.live === "room") && (
              <button type="button" disabled={!!busy || invited.includes(x.id)} onClick={() => run(x.id, async () => { await friends.invite(x.id, room.code); setInvited((l) => [...l, x.id]); setTimeout(() => setInvited((l) => l.filter((k) => k !== x.id)), 30e3); })} className={`${SMALL} bg-[#F59E0B] text-[#0B0B0F] inline-flex items-center gap-1`}>
                {busy === x.id ? <Loader2 size={18} className="animate-spin" /> : invited.includes(x.id) ? <><Check size={18} />Đã mời</> : "Mời"}
              </button>
            )}
            {!room && <button type="button" aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? "" : x.id)} className="min-h-[44px] px-1 text-[14px] font-bold text-[#BBD9FA]">{open === x.id ? "Thôi" : "Sửa"}</button>}
          </Row>
        ))}
        {!pals.length && <li className="py-3 text-slate-300">{ready ? "Chưa có ai. Nhập tên đăng nhập của bạn mình ở dưới, hoặc chạm vào người cùng phòng rồi bấm Kết bạn." : "Đang tải…"}</li>}
      </Group>
      <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add(); }}>
        <label htmlFor="pal" className="block font-semibold mb-1">Thêm bạn bằng tên đăng nhập</label>
        <div className="flex gap-2">
          <input id="pal" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} className={`${FIELD} flex-1 min-w-0`} />
          <Btn kind="blue" type="submit" disabled={!name.trim() || !!busy} className="!px-4 whitespace-nowrap">Kết bạn</Btn>
        </div>
        <p className="text-[14px] text-slate-300 mt-1" role="status">{said || <>Tên đăng nhập của bạn là <b className="text-white">{user}</b>, đọc cho bạn bè để họ tìm.</>}</p>
      </form>
      {!room && list.sent.length > 0 && <Group title="Đang chờ trả lời">{list.sent.map((x) => <Row key={x.id} x={x}><button type="button" disabled={!!busy} onClick={() => act(x, "remove")} className={`${SMALL} text-[#BBD9FA]`}>Hủy</button></Row>)}</Group>}
      {!room && list.blocked.length > 0 && <Group title="Đã chặn">{list.blocked.map((x) => <Row key={x.id} x={x}><button type="button" disabled={!!busy} onClick={() => act(x, "unblock")} className={`${SMALL} text-[#BBD9FA]`}>Bỏ chặn</button></Row>)}</Group>}
    </Sheet>
  );
}
