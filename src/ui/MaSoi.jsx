/*
 * Màn hình Ma Sói. Chỉ đọc "view" công khai và "secret", gói riêng của mình do máy chủ gửi về. Luật ở ../game/wolf.js.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Eye, FlaskConical, HeartPulse, Send, Siren, Sparkles } from "lucide-react";
import { MIN_WOLF, NIGHT_SECONDS, ROLES, SIDE_NAME, SKIP, SPECIALS, WOLF_TITLES, hasRole, maxWolves } from "../game/wolf-config.js";
import { MINUTES, VOTE_SECONDS } from "../game/config.js";
import { Alert, Btn, Chat, FIELD, Face, GLASS, Grid, PhaseBar, Ranking, RoleTag, Screen, SecretCard, Sound, Stepper, Switch, TierUp, TitleList, TopBar, buzz } from "./chung.jsx";
import { Nightfall, RoleArt, Sky } from "./vai.jsx";
import { Claws, Confetti, Soul } from "./chuyen-dong.jsx";

const nameOf = (view, id) => view.players.find((p) => p.id === id)?.name || "Người đã rời";
const deckText = (deck) => Object.entries(deck).map(([k, n]) => (n > 1 || k === "wolf" || k === "villager" ? `${n} ${ROLES[k].name}` : ROLES[k].name)).join(", ");
const Wait = ({ children }) => <p className="min-h-[52px] grid place-items-center text-center font-bold text-slate-100">{children}</p>;

/** Mặt sau của thẻ bí mật: hình vai, việc của vai, đồng bọn nếu là Sói. */
function RoleBack({ view, secret }) {
  const r = ROLES[secret.role];
  if (!r) return null;
  const wolf = r.side === "wolf";
  return (
    <div className="w-full h-full flex flex-col items-center justify-center text-center">
      <RoleArt role={secret.role} live className="artin w-full flex-1 min-h-0" />
      <p className={`comic text-[38px] leading-tight ${wolf ? "text-[#C81E1E]" : "text-[#0B4AA8]"}`} data-testid="role">{r.name}</p>
      <p className="font-semibold leading-snug">{r.job}</p>
      <p className="text-sm font-medium text-slate-700 mt-1">{secret.mates?.length ? <>Đồng bọn: <b data-testid="mates">{secret.mates.map((id) => nameOf(view, id)).join(", ")}</b></> : wolf ? "Bạn là Sói duy nhất." : r.tip}</p>
    </div>
  );
}
const RoleCard = ({ view, secret, mine, className }) => <SecretCard key={mine.id} word={secret.role} back={<RoleBack view={view} secret={secret} />} name={mine.name} avatar={mine.avatar} className={className} />;

/** Lưới chọn một người. why(p) trả về lý do không chọn được. */
function PickGrid({ list, me, pick, onPick, why = () => "", tag = () => "", badge, color = "#EF4444", locked, small }) {
  const many = small || list.length > 9;
  return (
    <div className={`grid gap-2 ${many ? "grid-cols-4" : "grid-cols-3"}`} role="radiogroup" aria-label="Chọn một người">
      {list.map((p) => {
        const no = why(p);
        const on = pick === p.id;
        return (
          <button
            key={p.id} type="button" role="radio" aria-checked={on} disabled={!!no || locked} data-testid="pick" data-id={p.id}
            onClick={() => { Sound.tap(); onPick(p.id); }}
            className={`relative min-w-0 rounded-2xl border-[3px] px-1 pt-1 pb-1.5 text-center active:scale-95 transition-transform ${on ? "border-white" : "bg-slate-900/80 border-white/10"} ${no || (locked && !on) ? "opacity-50" : ""}`}
            style={on ? { background: color } : undefined}
          >
            <Face i={p.avatar} className={`mx-auto ${many ? "w-12 h-12" : "w-16 h-16"} ${p.connected ? "" : "grayscale"}`} />
            <span className="block font-bold text-[13px] leading-tight truncate">{p.name}</span>
            <span className={`block text-[12px] leading-tight h-4 truncate ${on ? "text-white" : "text-slate-300"}`}>{no || tag(p) || (p.id === me ? "Bạn" : "")}</span>
            {badge?.(p)}
          </button>
        );
      })}
    </div>
  );
}

/** Ô nhắn tin, dùng cho chat cả làng, chat bầy Sói và chat người chết. */
function SayForm({ type, hint, color = "#0A56C2", ctl }) {
  const [msg, setMsg] = useState("");
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!msg.trim()) return; ctl.act(type, msg); setMsg(""); }}>
      <input id={`say-${type}`} value={msg} maxLength={160} onChange={(e) => setMsg(e.target.value)} placeholder={hint} aria-label={hint} autoComplete="off" className={`${FIELD} flex-1 min-w-0`} />
      <button type="submit" aria-label="Gửi tin nhắn" disabled={!msg.trim()} className="w-12 h-12 shrink-0 rounded-xl grid place-items-center disabled:opacity-40 active:scale-95 transition-transform" style={{ background: color }}><Send size={20} /></button>
    </form>
  );
}
const GhostSay = ({ ctl }) => <SayForm type="GHOST" hint="Nhắn với người đã chết" color="#7E22CE" ctl={ctl} />;

/** Người đã chết, hoặc vào giữa ván: xem bàn, đọc chat, nhắn với người chết. */
function Watch({ view, me, mine, ctl, title, sub, when }) {
  return (<>
    <Sky when={when} />
    <Screen top={<PhaseBar view={view} title={title} sub={sub} />} foot={view.ghost ? <GhostSay ctl={ctl} /> : <Wait>{mine?.inGame ? "Bạn đã chết, hãy giữ bí mật" : "Bạn sẽ vào từ ván sau"}</Wait>}>
      <Village view={view} me={me} />
      <Chat view={view} me={me} ghostName="Người đã chết" />
    </Screen>
  </>);
}

/** Cả làng: người chết hiện vai nếu phòng cho lộ. */
const Village = ({ view, me }) => (
  <Grid compact players={view.players.filter((p) => p.inGame)} me={me} tag={(p) => (!p.isAlive ? (p.role ? ROLES[p.role].name : p.left ? "Đã rời" : "Đã chết") : view.phase === "DISCUSSION" && p.ready ? "Muốn bầu" : "")} />
);

function Reveal({ view, me, mine, secret, ctl }) {
  if (!mine?.inGame) return <Watch view={view} me={me} mine={mine} ctl={ctl} title="Đang quan sát" sub="Bạn sẽ vào từ ván sau." when="night" />;
  const all = view.players.filter((p) => p.inGame);
  return (<>
    <Sky when="night" />
    <Screen
      top={<PhaseBar view={view} title="Nhận vai" sub="Xem một mình, đừng cho ai thấy" />}
      foot={<Btn kind="green" disabled={mine.ready} onClick={() => ctl.act("READY")}><Check size={22} />{mine.ready ? `Chờ mọi người (${all.filter((p) => p.ready).length}/${all.length})` : "Đã ghi nhớ"}</Btn>}
    >
      <p className="shrink-0 text-center text-[15px] text-slate-100 mt-1" data-testid="deck">Ván này có <b>{deckText(view.deck)}</b>.</p>
      <div className="flex-1 flex items-center py-2"><RoleCard view={view} secret={secret} mine={mine} className="h-[min(420px,60vh)]" /></div>
    </Screen>
  </>);
}

/** Mỗi vai làm gì ban đêm. Vai không có việc vẫn chọn một người, để người ngồi cạnh không đoán được vai. */
const NIGHT = {
  wolf: { title: "Cắn ai đêm nay?", verb: "Cắn", done: "Đã chọn", color: "#DC2626" },
  seer: { title: "Soi ai đêm nay?", verb: "Soi", done: "Đã soi", color: "#7E22CE" },
  guard: { title: "Che chở ai đêm nay?", verb: "Che chở", done: "Đã che chở", color: "#0A56C2" },
};
const HUNCH = { title: "Bạn nghi ai là Sói?", verb: "Nghi", done: "Đã chọn", color: "#B45309", note: "Vai của bạn chưa có việc lúc này. Cứ chọn người bạn nghi, để không ai biết bạn giữ vai gì." };

function Night({ view, me, mine, secret, ctl }) {
  const [pick, setPick] = useState(secret.pick || null);
  if (!mine?.isAlive) return <Watch view={view} me={me} mine={mine} ctl={ctl} title={`Đêm ${view.round}`} sub="Cả làng đang ngủ" when="night" />;
  const { role } = secret;
  const job = NIGHT[role] || HUNCH;
  const wolf = role === "wolf";
  const sent = secret.pick;
  const done = !!sent && !wolf;
  const alive = view.players.filter((p) => p.inGame && p.isAlive);
  const seen = role === "seer" ? secret.seen.find((x) => x.night === view.round) : null;
  const old = (id) => secret.seen?.find((x) => x.id === id);
  const why = (p) => {
    if (wolf) return p.id === me ? "Bạn" : secret.mates.includes(p.id) ? "Đồng bọn" : "";
    if (role === "guard") return p.id === secret.last && !done ? "Che đêm trước" : "";
    return p.id === me ? "Bạn" : "";
  };
  const pack = wolf && secret.mates.some((id) => alive.some((p) => p.id === id));
  const picks = pack ? Object.entries(secret.pack?.picks || {}).filter(([, t]) => t) : [];
  return (<>
    <Sky when="night" />
    <Screen
      top={<PhaseBar view={view} title={job.title} sub={`Đêm ${view.round}, bạn là ${ROLES[role].name}`} />}
      foot={done ? <Wait>{role === "seer" ? "Nhớ kỹ nhé. Chờ trời sáng…" : `${job.done} ${nameOf(view, sent)}. Chờ trời sáng…`}</Wait> : <>
        {pack && <SayForm type="PACK" hint="Nhắn với bầy Sói" color="#B91C1C" ctl={ctl} />}
        <Btn kind={wolf ? "red" : "main"} disabled={!pick || pick === sent} onClick={() => { ctl.act("NIGHT", pick); buzz(30); }}>{pick && pick === sent ? <><Check size={22} />Đã chọn {nameOf(view, sent)}</> : pick ? `${job.verb} ${nameOf(view, pick)}` : "Chọn một người"}</Btn>
      </>}
    >
      {seen ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center rise" data-testid="seen">
          <div className="sticker rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] px-6 pt-3 pb-4 w-60">
            <Face i={view.players.find((p) => p.id === seen.id)?.avatar} className="w-32 h-32 mx-auto" />
            <p className="comic text-3xl truncate">{nameOf(view, seen.id)}</p>
            <p className={`comic text-[34px] leading-tight ${seen.wolf ? "text-[#D61F1F]" : "text-[#0B7A55]"}`}>{seen.wolf ? "Là Sói!" : "Không phải Sói"}</p>
          </div>
        </div>
      ) : <>
        {job.note && <p className="shrink-0 text-[15px] text-slate-100 text-center mb-3">{job.note}</p>}
        <PickGrid
          list={alive} me={me} pick={done ? sent : pick} onPick={setPick} locked={done} small={pack} color={job.color} why={why}
          tag={(p) => (old(p.id) ? (old(p.id).wolf ? "Là Sói" : "Không phải Sói") : "")}
          badge={(p) => { const by = picks.filter(([, t]) => t === p.id); return by.length > 0 && <span className="absolute -top-1.5 -right-1 flex" aria-label={`Sói chọn: ${by.map(([w]) => nameOf(view, w)).join(", ")}`}>{by.map(([w]) => <Face key={w} i={view.players.find((x) => x.id === w)?.avatar} className="w-8 h-8 -ml-3" />)}</span>; }}
        />
        {pack && <Chat view={{ ...view, chat: secret.pack?.chat || [], ghost: null }} me={me} title="Bầy Sói" empty="Chỉ bầy Sói đọc được khung này." className="flex-1 min-h-[110px] mt-3 !border-[#EF4444]/60" />}
      </>}
    </Screen>
  </>);
}

function WitchTurn({ view, me, mine, secret, ctl }) {
  const [heal, setHeal] = useState(false);
  const [poison, setPoison] = useState(null);
  const mineTurn = "bite" in secret;
  if (!mineTurn) {
    if (mine && !mine.isAlive) return <Watch view={view} me={me} mine={mine} ctl={ctl} title={`Đêm ${view.round}`} sub="Phù Thủy đang pha thuốc" when="night" />;
    return (<>
      <Sky when="night" />
      <Screen top={<PhaseBar view={view} title={`Đêm ${view.round}`} sub="Trời sắp sáng" />} center>
        <div className="text-center"><RoleArt role="witch" live className="w-60 h-60 mx-auto" /><p className="comic title text-[38px] mt-3">Phù Thủy pha thuốc</p><p className="text-slate-100 mt-2">Cả làng nằm im chờ trời sáng.</p></div>
      </Screen>
    </>);
  }
  const hurt = view.players.find((p) => p.id === secret.bite);
  const others = view.players.filter((p) => p.inGame && p.isAlive && p.id !== me && !(heal && p.id === secret.bite));
  const label = heal && poison ? `Cứu ${hurt.name}, giết ${nameOf(view, poison)}` : heal ? `Cứu ${hurt.name}` : poison ? `Đầu độc ${nameOf(view, poison)}` : "Không dùng bình nào";
  return (<>
    <Sky when="night" />
    <Screen top={<PhaseBar view={view} title="Dùng bình nào?" sub={`Đêm ${view.round}, bạn là Phù Thủy`} />} foot={<Btn kind={poison ? "red" : heal ? "green" : "main"} onClick={() => ctl.act("BREW", { heal, poison })}><span className="truncate">{label}</span></Btn>}>
      <section className="shrink-0" data-testid="bite">
        {hurt ? (
          <div className="flex items-center gap-3">
            <Face i={hurt.avatar} className="w-20 h-20 shrink-0" />
            <p className="flex-1 min-w-0 text-lg leading-snug"><b>{hurt.id === me ? "Bạn" : hurt.name}</b> bị Sói cắn đêm nay.</p>
            {secret.heal && <Btn kind={heal ? "green" : "ghost"} aria-pressed={heal} onClick={() => { setHeal(!heal); if (poison === hurt.id) setPoison(null); }}><HeartPulse size={20} />{heal ? "Sẽ cứu" : "Cứu"}</Btn>}
          </div>
        ) : <p className="text-lg text-center py-2">Đêm nay chưa ai gặp nạn.</p>}
        {hurt && !secret.heal && <p className="text-[14px] text-slate-300 mt-1">Bình cứu đã dùng rồi.</p>}
      </section>
      {secret.poison ? <>
        <h2 className="font-bold mt-4 mb-2 shrink-0 flex items-center gap-2"><FlaskConical size={18} className="shrink-0 text-[#FF8A8A]" />Bình độc: chọn một người, hoặc bỏ qua</h2>
        <PickGrid list={others} me={me} pick={poison} onPick={(id) => setPoison(poison === id ? null : id)} />
      </> : <p className="mt-4 text-slate-300">Bình độc đã dùng rồi.</p>}
    </Screen>
  </>);
}

/** Báo tin: ai chết đêm qua, hoặc Thợ Săn vừa bắn ai. */
function News({ view, me }) {
  const { kind, dead, by } = view.news;
  const shot = kind === "shot";
  const list = dead.map((id) => view.players.find((p) => p.id === id)).filter(Boolean);
  return (<>
    <Sky when={shot && view.then === "night" ? "night" : "day"} rise={!shot} />
    <Screen top={<PhaseBar view={view} title={shot ? "Phát súng cuối" : `Sáng ngày ${view.round}`} sub={shot ? `${nameOf(view, by)} là Thợ Săn` : "Cả làng thức dậy"} />} center>
      <div className="text-center" data-testid="news">
        {shot && <RoleArt role="hunter" live mood={list.length ? "shoot" : ""} className="w-44 h-44 mx-auto" />}
        {!list.length && !shot && <RoleArt role="villager" live mood="cheer" className="w-52 h-52 mx-auto" />}
        <p className="comic title text-[40px] mb-6 mt-2">{list.length ? (shot ? "Bắn trúng!" : "Đêm qua có người chết") : shot ? "Không bắn ai" : "Đêm qua yên bình"}</p>
        <div className="flex justify-center gap-5">
          {list.map((p, i) => (
            <div key={p.id} className="fall relative sticker rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] p-3 w-36" style={{ "--d": `${(shot ? 0 : 0.5) + i * 0.35}s` }}>
              <Soul className="absolute z-10 left-1/2 -ml-7 top-2 w-14" />
              <div className="dying relative w-24 h-24 mx-auto"><Face i={p.avatar} className="was absolute inset-0" /><Face i={p.avatar} dead className="now absolute inset-0" /></div><p className="comic text-2xl truncate">{p.id === me ? "Bạn" : p.name}</p>
              <div className="told">{p.role ? <RoleTag role={p.role} /> : <p className="text-[13px] font-semibold text-slate-600">Vai được giữ kín</p>}</div>
            </div>
          ))}
        </div>
        {!list.length && !shot && <p className="text-lg text-slate-100">Không ai chết.</p>}
      </div>
    </Screen>
  </>);
}

function Day({ view, me, mine, secret, ctl }) {
  const [peek, setPeek] = useState(false);
  if (!mine?.isAlive) return <Watch view={view} me={me} mine={mine} ctl={ctl} title={`Ngày ${view.round}`} sub="Cả làng đang bàn bạc" when="day" />;
  const want = view.players.filter((p) => p.inGame && p.isAlive && p.ready).length;
  return (<>
    <Sky when="day" />
    <Screen
      top={<PhaseBar view={view} title={`Ngày ${view.round}`} sub="Ai là Sói trong làng?" />}
      foot={<>
        <SayForm type="CHAT" hint="Nhắn với cả làng" ctl={ctl} />
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setPeek(true)} className="min-h-[44px] px-1 inline-flex items-center gap-1.5 whitespace-nowrap font-bold text-slate-100"><Eye size={18} />Xem vai</button>
          <Btn kind={mine.ready ? "ghost" : "red"} className="flex-1 !px-2 whitespace-nowrap" aria-pressed={mine.ready} onClick={() => ctl.act("WANT")}><Siren size={20} />{mine.ready ? `Chờ thêm người (${want}/${view.need})` : `Bỏ phiếu luôn (${want}/${view.need})`}</Btn>
        </div>
      </>}
    >
      <Village view={view} me={me} />
      <Chat view={view} me={me} onEmote={(k) => ctl.act("EMOTE", k)} empty="Hỏi han, tố cáo, thanh minh ở đây." />
      {peek && <div className="absolute inset-0 z-40 bg-black/80 flex flex-col items-center justify-center p-6 gap-6">
        <RoleCard view={view} secret={secret} mine={mine} className="h-[min(420px,62vh)]" />
        <Btn kind="ghost" className="w-full max-w-[290px]" onClick={() => setPeek(false)}>Đóng</Btn>
      </div>}
    </Screen>
  </>);
}

const Count = ({ n }) => <span key={n} data-testid="count" aria-label={`${n} phiếu`} className={`pop min-w-[28px] h-7 px-1 rounded-full border-2 border-[#0B0B0F] grid place-items-center text-[15px] font-extrabold tabular-nums ${n ? "bg-white text-[#D61F1F]" : "bg-slate-700 text-slate-300"}`}>{n}</span>;
function Vote({ view, me, mine, secret, ctl }) {
  const [pick, setPick] = useState(null);
  const [sent, setSent] = useState(null);
  const again = view.candidates?.join() || "";
  useEffect(() => { setPick(null); setSent(null); }, [again]);
  const alive = view.players.filter((p) => p.inGame && p.isAlive);
  const can = !!mine?.isAlive;
  const list = view.candidates ? alive.filter((p) => view.candidates.includes(p.id)) : alive;
  const locked = !!pick && pick === sent;
  const skip = pick === SKIP;
  return (<>
    <Sky when="day" />
    <Screen
      top={<PhaseBar view={view} title={view.candidates ? "Bầu lại vì hòa phiếu" : "Treo cổ ai?"} sub={`${alive.filter((p) => p.voted).length}/${alive.length} người đã bỏ phiếu`} />}
      foot={can ? <Btn kind={skip ? "main" : "red"} disabled={!pick || locked} onClick={() => { ctl.act("VOTE", pick); setSent(pick); buzz(30); }}>
        {locked ? <><Check size={22} />{skip ? "Đã bầu không treo ai" : `Đã bầu ${nameOf(view, sent)}`}</> : skip ? "Không treo ai" : pick ? `Treo cổ ${nameOf(view, pick)}` : "Chọn một người"}
      </Btn> : view.ghost ? <><Chat view={view} me={me} only ghostName="Người đã chết" className="h-[150px]" /><GhostSay ctl={ctl} /></> : <Wait>Chỉ người còn sống được bỏ phiếu</Wait>}
    >
      <PickGrid
        list={list} me={me} pick={pick} onPick={setPick} locked={!can} why={(p) => (p.id === me ? "Bạn" : "")}
        tag={(p) => { const x = secret.seen?.find((s) => s.id === p.id); return x ? (x.wolf ? "Bạn soi: Sói" : "Bạn soi: không") : secret.mates?.includes(p.id) ? "Đồng bọn" : ""; }}
        badge={(p) => <span className="absolute -top-1 -right-1"><Count n={p.votes} /></span>}
      />
      <button type="button" data-testid="skip" disabled={!can} aria-pressed={skip} onClick={() => { Sound.tap(); setPick(SKIP); }} className={`mt-3 shrink-0 min-h-[52px] w-full rounded-2xl border-[3px] px-4 flex items-center justify-between font-bold ${skip ? "bg-[#F59E0B] border-white text-[#0B0B0F]" : "bg-slate-900/80 border-white/10"}`}>Không treo ai<Count n={view.skips} /></button>
      {locked && <p className="text-center text-slate-200 mt-3">Bạn có thể đổi phiếu tới khi hết giờ.</p>}
    </Screen>
  </>);
}

function Verdict({ view }) {
  const { outId, why, rows, skip } = view.reso;
  const out = view.players.find((p) => p.id === outId);
  const lines = [...rows.map((r) => [r.id, nameOf(view, r.id), r.voters]), ...(skip.length ? [[SKIP, "Không treo ai", skip]] : [])];
  return (<>
    <Sky when="day" />
    <Screen top={<PhaseBar view={view} title="Kết quả" sub={`Ngày ${view.round}`} />} center>
      {out ? (
        <div className="text-center">
          <div className="hangs relative w-52 mx-auto sticker rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] p-3">
            <svg viewBox="0 0 24 600" className="absolute left-1/2 -ml-3 bottom-full w-6 h-[600px]" aria-hidden="true"><path d="M12 0 V592" stroke="#0B0B0F" strokeWidth="13" /><path d="M12 0 V592" stroke="#D9A63F" strokeWidth="7.500" /><path d="M12 0 V592" stroke="#A8762A" strokeWidth="7.500" strokeDasharray="3 9" /><circle cx="12" cy="588" r="9" fill="#D9A63F" stroke="#0B0B0F" strokeWidth="3" /></svg>
            <Face i={out.avatar} dead className="w-32 h-32 mx-auto" /><div className="comic text-4xl truncate" data-testid="out">{out.name}</div>
            <div className="stamp absolute inset-x-[-14px] top-[34%] comic text-[42px] text-[#D61F1F] border-[6px] border-[#D61F1F] rounded-xl bg-[#DCEBFC]/85">Treo cổ</div>
          </div>
          <div className="late mt-4 text-lg">{out.role ? <span className="flex items-center justify-center gap-2"><RoleArt role={out.role} live className="w-24 h-24" /><span>Hóa ra là <RoleTag role={out.role} /></span></span> : "Vai được giữ kín tới cuối ván."}</div>
        </div>
      ) : (
        <div className="text-center rise"><p className="comic title text-[42px]">Không ai bị treo</p><p className="text-slate-100 mt-2">{{ tie: "Bầu lại vẫn hòa phiếu.", skip: "Cả làng chọn không treo ai.", blank: "Không có phiếu nào." }[why]}</p></div>
      )}
      <ul className="mt-6 space-y-1.5">
        {lines.map(([id, name, voters]) => (
          <li key={id} className={`${GLASS} px-3 py-2 flex items-center gap-2 text-[14px]`}>
            <b className="w-24 truncate">{name}</b><b className="text-[#FF8A8A] tabular-nums whitespace-nowrap">{voters.length} phiếu</b><span className="flex-1 text-right text-slate-300 break-words">{voters.map((v) => nameOf(view, v)).join(", ")}</span>
          </li>
        ))}
      </ul>
    </Screen>
  </>);
}

function Hunt({ view, me, ctl }) {
  const [pick, setPick] = useState(null);
  const alive = view.players.filter((p) => p.inGame && p.isAlive);
  if (view.hunter !== me) {
    return (<>
      <Sky when="day" />
      <Screen top={<PhaseBar view={view} title="Thợ Săn ngắm bắn" sub={`${nameOf(view, view.hunter)} là Thợ Săn`} />} center>
        <div className="text-center"><RoleArt role="hunter" live className="w-64 h-64 mx-auto" /><p className="text-lg text-slate-100 mt-4"><b>{nameOf(view, view.hunter)}</b> đã chết, nhưng còn một viên đạn.</p></div>
      </Screen>
    </>);
  }
  return (<>
    <Sky when="day" />
    <Screen
      top={<PhaseBar view={view} title="Bắn ai theo?" sub="Bạn đã chết, còn một viên đạn" />}
      foot={<><Btn kind="red" disabled={!pick} onClick={() => { ctl.act("SHOOT", pick); buzz(90); }}>{pick ? `Bắn ${nameOf(view, pick)}` : "Chọn một người"}</Btn><button type="button" onClick={() => ctl.act("SHOOT", null)} className="min-h-[44px] font-bold text-slate-200">Không bắn ai</button></>}
    >
      <PickGrid list={alive} me={me} pick={pick} onPick={setPick} />
    </Screen>
  </>);
}

/** Nhật ký ván: mỗi đêm mỗi ngày có gì, chỉ công bố khi hết ván. */
function Diary({ view }) {
  const n = (id) => <b>{nameOf(view, id)}</b>;
  const line = (x) => (x.night ? [
    x.bite && <>Sói cắn {n(x.bite)}</>, x.guard && <>Bảo Vệ che {n(x.guard)}</>, x.saw && <>Tiên Tri soi {n(x.saw.id)}: {x.saw.wolf ? "Sói" : "không phải Sói"}</>,
    x.heal && <>Phù Thủy cứu {n(x.bite)}</>, x.poison && <>Phù Thủy đầu độc {n(x.poison)}</>, x.shot && <>Thợ Săn bắn {n(x.shot)}</>,
    x.dead.length ? <>Chết: {x.dead.map((id, i) => <React.Fragment key={id}>{i > 0 && ", "}{n(id)}</React.Fragment>)}</> : "Không ai chết",
  ] : [x.hang ? <>Treo cổ {n(x.hang)}</> : "Không treo ai", x.shot && <>Thợ Săn bắn {n(x.shot)}</>]).filter(Boolean);
  return (
    <ol className="space-y-2" data-testid="diary">
      {view.end.log.map((x) => (
        <li key={`${x.night ? "d" : "n"}${x.night || x.day}`} className="flex gap-3 text-[14px] leading-snug">
          <b className={`w-14 shrink-0 ${x.night ? "text-[#8FC1F5]" : "text-[#F2C230]"}`}>{x.night ? `Đêm ${x.night}` : `Ngày ${x.day}`}</b>
          <span className="flex-1">{line(x).map((t, i) => <span key={i} className="block">{t}</span>)}</span>
        </li>
      ))}
    </ol>
  );
}

function WolfEnd({ view, me, isHost, tierUp, ctl, onLeave }) {
  const { winner, titles } = view.end;
  const wolf = winner === "wolf";
  return (<>
    <Sky when={wolf ? "night" : "day"} />
    {!wolf && <Confetti />}
    <Screen
      top={<TopBar title="Tổng kết" onBack={onLeave} />}
      foot={isHost ? <>
        {view.error && <Alert onClose={() => ctl.clearError()}>{view.error}</Alert>}
        <div className="flex gap-3"><Btn kind="ghost" onClick={() => ctl.toLobby()}>Phòng chờ</Btn><Btn className="flex-1" onClick={() => ctl.act("START")}><Sparkles size={22} />Ván mới</Btn></div>
      </> : <Wait>Chờ chủ phòng mở ván mới…</Wait>}
    >
      <div className={`${wolf ? "quake" : ""} relative sticker rounded-3xl mx-1 mt-1 px-4 pt-3 pb-4 shrink-0 text-center ${wolf ? "bg-[#EF4444] text-white" : "bg-[#10B981] text-[#0B0B0F]"}`}>
        {wolf && <Claws />}
        <RoleArt role={wolf ? "wolf" : "villager"} plain live mood={wolf ? "howl" : "cheer"} className="w-32 h-32 mx-auto" />
        <h2 className="comic text-[clamp(26px,8vw,36px)]" data-testid="winner">{SIDE_NAME[winner]} thắng!</h2>
        <p className="font-semibold">{wolf ? "Số Sói đã ngang bằng số dân làng còn lại." : "Con Sói cuối cùng đã chết."}</p>
      </div>
      {tierUp && <TierUp name={tierUp} />}
      <TitleList view={view} me={me} titles={titles} names={WOLF_TITLES} />
      <h3 className="font-bold mt-4 mb-2 shrink-0">Chuyện đã xảy ra</h3>
      <Diary view={view} />
      <h3 className="font-bold mt-4 mb-2 shrink-0">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3>
      <Ranking view={view} me={me} />
    </Screen>
  </>);
}

/** Bật cảnh trời tối khi vừa chuyển sang đêm. Tải lại trang giữa đêm thì không chiếu lại. Trả về hàm tắt cảnh. */
function useNightfall(view) {
  const [on, setOn] = useState(false);
  const last = useRef(view.phase);
  useLayoutEffect(() => {
    const fell = view.phase === "NIGHT" && last.current !== "NIGHT";
    last.current = view.phase;
    if (!fell || window.matchMedia?.("(prefers-reduced-motion:reduce)").matches) { setOn(false); return undefined; }
    setOn(true);
    const t = setTimeout(() => setOn(false), 2000);
    return () => clearTimeout(t);
  }, [view.phase, view.round]);
  return on ? () => setOn(false) : null;
}

/** Chọn màn hình theo chặng của ván. */
export function WolfGame(props) {
  const { view, secret } = props;
  const Part = { ROLE_REVEAL: Reveal, NIGHT: Night, WITCH: WitchTurn, DAWN: News, DISCUSSION: Day, VOTING: Vote, RESOLUTION: Verdict, HUNT: Hunt, END_GAME: WolfEnd }[view.phase];
  const night = useNightfall(view);
  if (!Part) return null;
  return (<>
    <Part key={`${view.gid}|${view.phase}|${view.round}|${secret.role || ""}`} {...props} />
    {night && <Nightfall key={view.round} round={view.round} onClose={night} />}
  </>);
}

/* Phần của Ma Sói trong phòng chờ */
export const WolfSetup = {
  min: MIN_WOLF,
  title: "Ma Sói",
  summary({ s, n }) {
    const on = SPECIALS.filter((k) => hasRole(k, Math.max(MIN_WOLF, n), s)).map((k) => ROLES[k].name);
    return { main: [`${s.wolves} Sói`, ...on].join(", "), more: [`Đêm ${s.nightSec} giây, tranh luận ${s.minutes} phút, bỏ phiếu ${s.voteSec} giây`, `Người chết ${s.reveal ? "lộ" : "giấu"} vai, ${s.open ? "phòng công khai" : "phòng riêng"}`] };
  },
  Form({ s, n, set }) {
    const size = Math.max(MIN_WOLF, n);
    const step = (list, k, unit, label) => { const i = list.indexOf(s[k]); return <Stepper label={label} value={`${s[k]} ${unit}`} canDown={i > 0} canUp={i < list.length - 1} onDown={() => set({ [k]: list[i - 1] })} onUp={() => set({ [k]: list[i + 1] })} />; };
    return (<>
      <Stepper label="Sói" value={`${s.wolves} người`} canDown={s.wolves > 1} canUp={s.wolves < maxWolves(size)} onDown={() => set({ wolves: s.wolves - 1 })} onUp={() => set({ wolves: s.wolves + 1 })} />
      {SPECIALS.map((k) => (
        <div key={k} className="flex items-center gap-2">
          <RoleArt role={k} plain className="w-12 h-12 shrink-0" />
          <div className="flex-1 min-w-0"><Switch id={k} label={ROLES[k].name} note={s[k] && size < ROLES[k].min ? `Cần từ ${ROLES[k].min} người mới có vai này` : ROLES[k].job} on={s[k]} onChange={(v) => set({ [k]: v })} /></div>
        </div>
      ))}
      <Switch id="reveal" label="Lộ vai khi chết" note={s.reveal ? "Ai chết thì cả làng biết vai" : "Vai chỉ công bố khi hết ván"} on={s.reveal} onChange={(reveal) => set({ reveal })} />
      {step(NIGHT_SECONDS, "nightSec", "giây", "Thời gian ban đêm")}
      {step(MINUTES, "minutes", "phút", "Tranh luận ban ngày")}
      {step(VOTE_SECONDS, "voteSec", "giây", "Thời gian bỏ phiếu")}
    </>);
  },
};

/** Cách chơi, kèm hình và việc của từng vai. */
export const WolfRules = () => (
  <>
    <ul className="space-y-3">
      {Object.entries(ROLES).map(([k, r]) => (
        <li key={k} className="flex items-center gap-3">
          <RoleArt role={k} live className="w-20 h-20 shrink-0" />
          <p className="text-[15px] leading-snug"><b className="comic block text-[22px]">{r.name}</b>{r.job}</p>
        </li>
      ))}
    </ul>
    <ol className="mt-5 space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Mỗi người nhận một vai bí mật. Sói biết nhau, phe Dân Làng thì không biết ai là ai.</li>
      <li>Ban đêm ai cũng chọn một người trên máy của mình. Bầy Sói nhắn riêng với nhau và chọn người để cắn; khác ý nhau thì tính theo số đông, bằng nhau thì ngẫu nhiên. Vai không có việc thì chọn người mình nghi, chỉ để không ai bị lộ.</li>
      <li>Sau đó Phù Thủy biết ai sắp chết và quyết định dùng bình hay không. Người được Bảo Vệ che thì Sói cắn không chết, nhưng bình độc vẫn giết được.</li>
      <li>Trời sáng, cả làng biết ai đã chết rồi tranh luận. Quá nửa số người còn sống muốn bầu thì bỏ phiếu luôn.</li>
      <li>Người nhiều phiếu nhất bị treo cổ. Hòa phiếu thì bầu lại một lần, vẫn hòa thì tha. Số phiếu “không treo ai” bằng hoặc hơn người đứng đầu thì cũng tha.</li>
      <li>Thợ Săn chết vì lý do nào cũng được bắn một người, trừ khi rời ván giữa chừng.</li>
      <li>Phe Dân Làng thắng khi mọi Sói đã chết. Phe Sói thắng khi số Sói bằng số người còn lại.</li>
      <li>Người chết có khung chat riêng với nhau, người sống không thấy.</li>
    </ol>
    <p className="mt-4 text-sm text-slate-300">Điểm: phe Dân Làng thắng +2, phe Sói thắng +3, thắng mà còn sống +1. Phe Dân Làng mỗi lần góp phiếu treo đúng Sói +1. Điểm tính chung với Gián Điệp.</p>
  </>
);
