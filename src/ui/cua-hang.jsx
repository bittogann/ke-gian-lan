/*
 * Cửa hàng: đồ trang trí, nhân vật, áo và bom của Đặt Boom (mua một lần, dùng mãi) và đồ ném (mua theo gói), cùng lớp phủ hiệu ứng khi có người vào phòng.
 * Giá đồ trang trí ở ../game/trang-tri.js, giá đồ ném ở ../game/config.js, mua bán thật ở ../online/shop.js.
 */
import React, { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { COINS, GIFT, START_COINS, TOSSES } from "../game/config.js";
import { SHIRTS } from "../game/boom-config.js";
import { BOOM_SLOTS, DECOR, FACE_SLOTS, readWorn, wearText } from "../game/trang-tri.js";
import { AVATARS, Accounts, Alert, Btn, Cloud, Coin, Face, Segment, Sheet, Sound, readProfile } from "./chung.jsx";
import { EnterScene } from "./trang-tri.jsx";
import { TossIcon } from "./cam-xuc.jsx";
import { BombPic, Doll } from "./boom-anh.jsx";

/** Thử đồ trước khi mua: hình của mình ở trên, một nút chính, bên dưới là các món. */
function DecorShop({ user, purse, busy, send, onAccount }) {
  const mine = readProfile();
  const [slot, setSlot] = useState("mu");
  const [k, setK] = useState("");
  const [turn, setTurn] = useState(0); // diễn lại hiệu ứng mỗi lần chạm
  const worn = purse?.worn || "";
  const on = readWorn(worn);
  const has = (x) => (purse?.items[x] || 0) > 0;
  const it = DECOR[k];
  const wearing = !!k && on[it.slot] === k;
  const look = k ? wearText(worn, k, true) : worn;
  const face = <Face i={mine.photo || mine.avatar} worn={look} className="w-full" />;
  const list = Object.entries(DECOR).filter(([, d]) => d.slot === slot);
  return (<>
    <div className="mt-3 flex flex-col items-center" data-testid="try">
      <div className="w-[178px] h-[154px] grid place-items-center">{it?.slot === "vao" ? <EnterScene key={`${k}${turn}`} k={k} stay className="w-full">{face}</EnterScene> : <div className="w-[128px]">{face}</div>}</div>
      <div className="mt-2 w-full h-[52px] grid">
        {!user ? <Btn onClick={onAccount}>{Accounts.any() ? "Đăng nhập để mua" : "Tạo tài khoản để mua"}</Btn>
          : !k ? <p className="self-center text-center text-slate-300">Chạm vào một món để thử</p>
            : has(k) ? <Btn kind={wearing ? "ghost" : "green"} disabled={!!busy} onClick={() => send("/shop/wear", { k, on: !wearing })}>{busy ? <Loader2 className="animate-spin" /> : wearing ? "Tháo ra" : `Đeo ${it.name}`}</Btn>
              : <Btn disabled={!!busy || !purse || purse.coins < it.price} onClick={() => send("/shop/buy", { k })}>{busy ? <Loader2 className="animate-spin" /> : purse && purse.coins < it.price ? <>Còn thiếu {it.price - purse.coins} xu</> : <>Mua {it.name}<Coin size={22} />{it.price}</>}</Btn>}
      </div>
    </div>
    <div className="mt-4"><Segment label="Loại đồ" value={slot} options={Object.entries(FACE_SLOTS)} onChange={(s) => { setSlot(s); setK(""); }} /></div>
    <div className="mt-3 grid grid-cols-3 gap-2" data-testid="decor">
      {list.map(([key, d]) => (
        <button key={key} type="button" data-decor={key} aria-pressed={k === key} onClick={() => { setK(key); setTurn(turn + 1); if (slot === "vao") Sound.enter(key); else Sound.tap(); }} className={`relative rounded-2xl border-[3px] px-1 pt-2 pb-1.5 text-center active:scale-95 transition-transform ${k === key ? "border-[#F59E0B] bg-slate-800" : "border-transparent bg-slate-800/60"}`}>
          {slot === "vao" ? <EnterScene k={key} stay className="still w-[84px] mx-auto"><Face i={mine.photo || mine.avatar} className="w-full" /></EnterScene> : <Face i={mine.photo || mine.avatar} worn={key} className="w-[72px] h-[72px] mx-auto" />}
          <b className="block text-[13px] leading-tight mt-1">{d.name}</b>
          <span className="h-5 text-[13px] font-bold inline-flex items-center gap-1 text-slate-200">{on[slot] === key ? <span className="text-[#34D399] inline-flex items-center gap-1"><Check size={14} />Đang đeo</span> : has(key) ? "Đã mua" : <><Coin size={16} />{d.price}</>}</span>
        </button>
      ))}
    </div>
    <p className="mt-3 text-[13px] text-slate-400">Mua một lần, dùng mãi. Người khác thấy đồ của bạn trong phòng và ở bảng xếp hạng.{mine.photo && slot === "kinh" ? " Với ảnh riêng, kính nằm ở giữa ảnh nên có thể lệch mắt." : ""}</p>
  </>);
}

/** Tủ đồ Đặt Boom. k: khóa một món trong DECOR, hoặc "-3" là gương mặt miễn phí số 3, hoặc "-" là áo màu đội, bom của bản đồ. */
const BASIC = { ao: ["Áo màu đội", "Màu áo đổi theo đội của bạn"], bom: ["Bom của bản đồ", "Mỗi bản đồ một kiểu bom"] };
const COLOR = SHIRTS[0];
function BoomShop({ user, purse, busy, send, onAccount, onFace }) {
  const mine = readProfile();
  const [slot, setSlot] = useState("nv");
  const [k, setK] = useState("");
  const [, redraw] = useState(0);
  const worn = purse?.worn || "";
  const on = readWorn(worn);
  const has = (x) => (purse?.items[x] || 0) > 0;
  const it = DECOR[k];
  const free = k.startsWith("-");
  const bare = on[slot] ? wearText(worn, on[slot], false) : worn; // không mặc món nào ở chỗ này
  const face = free && slot === "nv" ? Number(k.slice(1)) : mine.avatar;
  const look = it ? wearText(worn, k, true) : free ? bare : worn;
  const using = (x) => (DECOR[x] ? on[slot] === x : !on[slot] && (slot !== "nv" || Number(x.slice(1)) === mine.avatar));
  const pick = (x) => { setK(x); Sound.tap(); };
  const useFree = () => { if (slot === "nv" && face !== mine.avatar) { onFace(face); Sound.open(); redraw((n) => n + 1); } if (on[slot]) send("/shop/wear", { k: on[slot], on: false }); };
  const shown = slot === "bom" ? it?.slot === "bom" ? k : free ? "" : on.bom : null;
  const tile = (x, pic, name, note) => (
    <button key={x} type="button" data-decor={x} aria-pressed={k === x} onClick={() => pick(x)} className={`relative rounded-2xl border-[3px] px-1 pt-1 pb-1.5 text-center active:scale-95 transition-transform ${k === x ? "border-[#F59E0B] bg-slate-800" : "border-transparent bg-slate-800/60"}`}>
      {pic}<b className="block text-[13px] leading-tight mt-0.5">{name}</b>
      <span className="h-5 text-[13px] font-bold inline-flex items-center gap-1 text-slate-200">{using(x) ? <span className="text-[#34D399] inline-flex items-center gap-1"><Check size={14} />Đang dùng</span> : note}</span>
    </button>
  );
  const size = "w-[92px] h-[92px] mx-auto";
  return (<>
    <div className="mt-3 flex flex-col items-center" data-testid="try">
      <div className="w-[190px] h-[170px] grid place-items-center">{slot === "bom" ? shown ? <BombPic k={shown} className="w-[150px] h-[150px]" /> : <p className="text-center text-slate-300">Bom đổi theo bản đồ</p> : <Doll i={face} worn={look} color={COLOR} className="w-[170px] h-[170px]" />}</div>
      <div className="mt-2 w-full h-[52px] grid">
        {free ? <Btn kind={using(k) ? "ghost" : "green"} disabled={!!busy || using(k)} onClick={useFree}>{busy ? <Loader2 className="animate-spin" /> : using(k) ? "Đang dùng" : slot === "nv" ? "Dùng nhân vật này" : `Dùng ${BASIC[slot][0].toLowerCase()}`}</Btn>
          : !k ? <p className="self-center text-center text-slate-300">Chạm vào một món để thử</p>
            : !user ? <Btn onClick={onAccount}>{Accounts.any() ? "Đăng nhập để mua" : "Tạo tài khoản để mua"}</Btn>
              : has(k) ? <Btn kind={using(k) ? "ghost" : "green"} disabled={!!busy} onClick={() => send("/shop/wear", { k, on: !using(k) })}>{busy ? <Loader2 className="animate-spin" /> : using(k) ? "Tháo ra" : `Dùng ${it.name}`}</Btn>
                : <Btn disabled={!!busy || !purse || purse.coins < it.price} onClick={() => send("/shop/buy", { k })}>{busy ? <Loader2 className="animate-spin" /> : purse && purse.coins < it.price ? <>Còn thiếu {it.price - purse.coins} xu</> : <>Mua {it.name}<Coin size={22} />{it.price}</>}</Btn>}
      </div>
    </div>
    <div className="mt-4"><Segment label="Loại đồ" value={slot} options={Object.entries(BOOM_SLOTS)} onChange={(s) => { setSlot(s); setK(""); }} /></div>
    <div className="mt-3 grid grid-cols-3 gap-2" data-testid="decor">
      {BASIC[slot] && tile("-", slot === "ao" ? <Doll i={mine.avatar} worn="" color={COLOR} body className={size} /> : <span className={`${size} grid place-items-center text-[13px] text-slate-300`}>{BASIC.bom[1]}</span>, BASIC[slot][0], "Miễn phí")}
      {Object.entries(DECOR).filter(([, d]) => d.slot === slot).map(([x, d]) => tile(x, slot === "bom" ? <BombPic k={x} className={size} /> : <Doll i={mine.avatar} worn={x} color={COLOR} body={slot === "ao"} className={size} />, d.name, has(x) ? "Đã mua" : <><Coin size={16} />{d.price}</>))}
    </div>
    {slot === "nv" && <><h3 className="font-bold mt-4 mb-2">Nhân vật miễn phí</h3><div className="grid grid-cols-3 gap-2" data-testid="free">{AVATARS.map((_, i) => tile(`-${i}`, <Doll i={i} worn="" color={COLOR} className={size} />, `Nhân vật ${i + 1}`, "Miễn phí"))}</div></>}
    <p className="mt-3 text-[13px] text-slate-400">Mua một lần, dùng mãi. Đồ này hiện trong Đặt Boom, BitParty và Võ Đài Loạn Đả, chỉ khác vẻ ngoài, không làm ai mạnh hơn. Khăn quàng và vòng dưới chân luôn mang màu đội.</p>
  </>);
}

function TossShop({ user, purse, busy, got, send }) {
  return (<>
    <ul className="mt-2 divide-y divide-white/10" data-testid="shop">
      {Object.entries(TOSSES).filter(([, x]) => x.price).map(([k, { name, pack, price }]) => (
        <li key={k} className="flex items-center gap-3 py-2">
          <TossIcon k={k} className="w-11 h-11 shrink-0" />
          <span className="flex-1 min-w-0 leading-tight"><b className="block">{name}</b>{user && <span key={got === k ? purse?.items[k] : 0} className={`inline-block text-[14px] text-slate-300 ${got === k ? "pop" : ""}`} data-testid={`have-${k}`}>Đang có {purse?.items[k] || 0}</span>}</span>
          {user ? (
            <Btn kind="blue" disabled={!!busy || !purse || purse.coins < price} onClick={() => send("/shop/buy", { k })} aria-label={`Mua ${pack} ${name} giá ${price} xu`} className="!min-h-[44px] !px-3 !text-[15px] whitespace-nowrap mr-1">{busy === k ? <Loader2 size={18} className="animate-spin" /> : <>Mua {pack}<span className="inline-flex items-center gap-1"><Coin size={18} />{price}</span></>}</Btn>
          ) : <span className="inline-flex items-center gap-1 font-bold whitespace-nowrap">{pack} cái <Coin size={18} />{price}</span>}
        </li>
      ))}
    </ul>
    <p className="mt-2 text-[13px] text-slate-400">Vỗ tay và Nghi ngờ luôn miễn phí.</p>
  </>);
}

/** purse: { coins, items, worn } từ máy chủ; khách thì null. start: "deo" (trang trí), "boom" (đồ của Đặt Boom) hoặc "nem". onFace: đổi nhân vật miễn phí. */
function Shop({ start, onFace, user, purse, setPurse, onAccount, onDaily, onClose }) {
  const [tab, setTab] = useState(start);
  const [busy, setBusy] = useState("");
  const [fail, setFail] = useState("");
  const [got, setGot] = useState("");
  useEffect(() => { if (user) Cloud.call("GET", "/shop").then(setPurse, (e) => setFail(e.message)); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (path, body) => {
    setBusy(body.k); setFail("");
    try { setPurse(await Cloud.call("POST", path, body)); Sound.open(); setGot(body.k); } catch (e) { setFail(e.message); }
    setBusy("");
  };
  return (
    <Sheet title="Cửa hàng" onClose={onClose}>
      <Segment label="Gian hàng" value={tab} options={[["deo", "Trang trí"], ["boom", "Đặt Boom"], ["nem", "Đồ ném"]]} onChange={setTab} />
      {user ? (
        <div className="mt-3 flex items-center gap-2">
          <Coin size={34} /><b className="comic text-[28px] flex-1" data-testid="coins">{purse ? `${purse.coins} xu` : "…"}</b>
          {onDaily && <button type="button" onClick={onDaily} className="min-h-[44px] font-bold text-[#F59E0B]">Kiếm thêm xu</button>}
        </div>
      ) : tab === "nem" && (
        <div className="mt-3 text-center">
          <p className="mb-3 font-semibold">Có tài khoản thì chơi xong mỗi ván được xu để mua đồ. Tặng sẵn {START_COINS} xu và {GIFT.tomato} quả cà chua.</p>
          <Btn className="w-full" onClick={onAccount}>{Accounts.any() ? "Đăng nhập" : "Tạo tài khoản"}</Btn>
        </div>
      )}
      {fail && <div className="mt-3"><Alert onClose={() => setFail("")}>{fail}</Alert></div>}
      {tab === "deo" ? <DecorShop {...{ user, purse, busy, send, onAccount }} /> : tab === "boom" ? <BoomShop {...{ user, purse, busy, send, onAccount, onFace }} /> : <TossShop {...{ user, purse, busy, got, send }} />}
      <p className="mt-2 text-[13px] text-slate-400">Chơi trọn một ván được {COINS.play} xu, thắng thêm {COINS.win}, mỗi ngày tối đa {COINS.day}. Ván phải có từ 2 tài khoản, dài ít nhất một phút rưỡi và bạn ở lại tới cuối.</p>
    </Sheet>
  );
}

/** Có người vào phòng chờ: ai mua hiệu ứng thì cả phòng xem cảnh của họ, lần lượt từng người. Không chặn thao tác nào. */
const SHOW_MS = 2700;
function EnterLayer({ view, me }) {
  const list = view.enters || [];
  const top = list.reduce((m, x) => Math.max(m, x.n), 0);
  // Vừa vào: chỉ xem cảnh của chính mình. Những người vào trước đó là chuyện cũ.
  const [queue, setQueue] = useState(() => list.filter((x) => x.id === me && x.k));
  const seen = useRef(top);
  useEffect(() => {
    const fresh = list.filter((x) => x.n > seen.current);
    if (!fresh.length) return;
    seen.current = top;
    if (fresh.some((x) => !x.k)) Sound.enter("");
    setQueue((q) => [...q, ...fresh.filter((x) => x.k)].slice(0, 6));
  }, [top]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = queue[0];
  useEffect(() => {
    if (!now) return undefined;
    Sound.enter(now.k);
    const t = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => clearTimeout(t);
  }, [now?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = now && view.players.find((x) => x.id === now.id);
  if (!p) return null;
  return (
    <div className="absolute inset-0 z-30 grid place-items-center overflow-hidden pointer-events-none" role="status" data-testid="enter">
      <div key={now.n} className="w-[300px] max-w-[84%] -mt-10">
        <EnterScene k={now.k}><Face i={p.avatar} className="w-full" /></EnterScene>
        <div className="vao relative flex justify-center -mt-3"><b className="v-in sticker rounded-full bg-[#DCEBFC] text-[#0B0B0F] px-4 py-1.5 truncate max-w-full" style={{ "--w": ".35s" }}>{p.id === me ? "Bạn đã tới!" : `${p.name} đã tới!`}</b></div>
      </div>
    </div>
  );
}

export { EnterLayer, Shop };
