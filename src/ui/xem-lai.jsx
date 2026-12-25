/*
 * Xem lại ván: từng đêm ai làm gì, từng lần bỏ phiếu ai bầu ai. Dùng chung cho Ma Sói và Gián Điệp.
 * Chỉ đọc view.end, mà máy chủ chỉ gửi khi hết ván, nên không thể mở sớm.
 */
import React, { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, History } from "lucide-react";
import { SKIP } from "../game/wolf-config.js";
import { Btn, Face, GLASS, RoleTag, Screen, Sound, TopBar } from "./chung.jsx";
import { Sky } from "./vai.jsx";

const HOW = { tie: "Bầu lại vẫn hòa phiếu", skip: "Phiếu tha nhiều hơn hoặc bằng", blank: "Không có phiếu nào" };

/** Các trang của ván: { title, night, x: dòng nhật ký, gone: người rời lúc đó }. */
function pagesOf(end, wolf) {
  const gone = [...(end.gone || [])];
  const pages = (end.log || []).map((x) => {
    const night = !!x.night;
    const n = x.night || x.day;
    const mine = gone.filter((q) => q.round === n && (!wolf || q.night === night));
    mine.forEach((q) => gone.splice(gone.indexOf(q), 1));
    return { title: `${night ? "Đêm" : wolf ? "Ngày" : "Vòng"} ${n}`, night, x, gone: mine };
  });
  // Có người rời làm ván kết thúc trước khi đêm hay ngày đó kịp ghi lại.
  if (gone.length) pages.push({ title: "Cuối ván", night: false, x: null, gone });
  return pages;
}

function Replay({ view, onClose }) {
  const wolf = view.game === "wolf";
  const { who = {} } = view.end;
  const pages = pagesOf(view.end, wolf);
  const [at, setAt] = useState(0);
  const page = pages[at];
  const seat = (id) => view.players.find((p) => p.id === id);
  const name = (id) => who[id]?.name || seat(id)?.name || "Người đã rời";
  const role = (id) => who[id]?.role || seat(id)?.role;
  const face = (id) => seat(id)?.avatar ?? who[id]?.avatar ?? 0;
  const go = (d) => { Sound.tap(); setAt(at + d); };
  const kit = { name, role, face };
  return (
    <div className="absolute inset-0 z-30 bg-[#090D16]" role="dialog" aria-label="Xem lại ván" data-testid="replay">
      {wolf && <Sky when={page.night ? "night" : "day"} />}
      <Screen
        top={<TopBar title="Xem lại ván" onBack={onClose} />}
        foot={<div className="flex items-center gap-3">
          <Btn kind="ghost" disabled={!at} onClick={() => go(-1)} aria-label="Về trước"><ChevronLeft size={22} />Trước</Btn>
          <span className="flex-1 text-center font-bold tabular-nums" data-testid="replay-at">{at + 1}/{pages.length}</span>
          {at < pages.length - 1 ? <Btn onClick={() => go(1)}>Tiếp<ChevronRight size={22} /></Btn> : <Btn onClick={onClose}>Xong</Btn>}
        </div>}
      >
        <div key={at} className="rise" data-testid="replay-page">
          <h2 className="comic title text-[40px] text-center mb-4">{page.title}</h2>
          {page.night ? <NightPage x={page.x} {...kit} /> : page.x && <VotePage x={page.x} wolf={wolf} {...kit} />}
          {page.gone.map((q) => <p key={q.id} className="text-center text-slate-300 mt-3">{name(q.id)} rời ván giữa chừng.</p>)}
        </div>
      </Screen>
    </div>
  );
}

/** Kết quả của trang, luôn nằm trên cùng. */
const Outcome = ({ ids, text, none, note, name, role, face }) => (
  <div className="sticker rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] mx-1 px-3 py-3 text-center mb-5" data-testid="outcome">
    {ids.length ? <div className="flex justify-center gap-6">{ids.map((id) => (
      <div key={id} className="min-w-0"><Face i={face(id)} dead className="w-16 h-16 mx-auto" /><p className="comic text-[22px] px-1.5 truncate">{text} {name(id)}</p>{role(id) && <RoleTag role={role(id)} />}</div>
    ))}</div> : <p className="comic text-[26px]">{none}</p>}
    {note && <p className="font-semibold text-[14px] mt-1">{note}</p>}
  </div>
);

/** Một việc: người làm, làm gì, với ai. */
const Deed = ({ by, does, to, more, name, role, face }) => (
  <li className={`${GLASS} px-2 py-1.5 flex items-center gap-2`}>
    <Face i={face(by)} className="w-10 h-10 shrink-0" />
    <span className="flex-1 min-w-0 leading-tight"><b className="block truncate text-[15px]">{name(by)}</b><RoleTag role={role(by)} /></span>
    <span className="shrink-0 text-center text-[13px] font-semibold text-slate-200 leading-tight">{does}<ArrowRight size={18} className="mx-auto text-slate-400" /></span>
    <span className="flex-1 min-w-0 leading-tight text-right"><b className="block truncate text-[15px]">{to === by ? "chính mình" : name(to)}</b>{more && <span className="block text-[13px] text-slate-300">{more}</span>}</span>
    <Face i={face(to)} className="w-10 h-10 shrink-0" />
  </li>
);

function NightPage({ x, ...kit }) {
  const { name, role } = kit;
  const acts = Object.entries(x.acts || {});
  const one = (r) => Object.keys(x.acts || {}).find((id) => role(id) === r);
  const the = (r) => one(r) || x[r];
  const list = [
    ...acts.filter(([id]) => role(id) === "wolf").map(([by, to]) => ({ by, does: "cắn", to, more: x.bite && to !== x.bite ? "bầy chọn người khác" : "" })),
    ...acts.filter(([id]) => role(id) === "seer").map(([by, to]) => ({ by, does: "soi", to, more: role(to) === "wolf" ? "Là Sói" : "Không phải Sói" })),
    ...acts.filter(([id]) => role(id) === "guard").map(([by, to]) => ({ by, does: "che", to, more: to === x.bite ? "Che trúng" : "" })),
    x.heal && x.witch && { by: x.witch, does: "cứu", to: x.bite },
    x.poison && x.witch && { by: x.witch, does: "đầu độc", to: x.poison },
    x.shot && x.hunter && { by: x.hunter, does: "bắn", to: x.shot },
  ].filter(Boolean);
  const hunch = acts.filter(([id]) => !["wolf", "seer", "guard"].includes(role(id)));
  const dead = [...x.dead, ...(x.shot ? [x.shot] : [])];
  const note = !x.bite ? "Sói không cắn ai" : !x.dead.includes(x.bite) ? (x.heal ? `Phù Thủy đã cứu ${name(x.bite)}` : the("guard") && x.guard === x.bite ? `Bảo Vệ đã che ${name(x.bite)}` : "") : "";
  return (<>
    <Outcome ids={dead} text="Chết:" none="Không ai chết" note={note} {...kit} />
    <ul className="space-y-2" data-testid="deeds">{list.map((d) => <Deed key={`${d.by}${d.does}`} {...d} {...kit} />)}</ul>
    {hunch.length > 0 && <><h3 className="font-bold mt-4 mb-1">Những người khác nghi ai</h3>
      <ul className="text-[15px] text-slate-200 grid grid-cols-2 gap-x-3 gap-y-1">{hunch.map(([by, to]) => <li key={by} className="truncate"><b>{name(by)}</b> nghi <b className={role(to) === "wolf" ? "text-[#FF8A8A]" : ""}>{name(to)}</b></li>)}</ul></>}
  </>);
}

function VotePage({ x, wolf, ...kit }) {
  const { name, face } = kit;
  const tries = x.tries || [];
  return (<>
    <Outcome ids={x.hang ? [x.hang] : []} text={wolf ? "Treo cổ" : "Loại"} none={wolf ? "Không treo ai" : "Không loại ai"} note={x.hang ? "" : HOW[x.why]} {...kit} />
    {tries.map((t, i) => {
      const rows = [...t.rows, ...(t.skip.length ? [{ id: SKIP, voters: t.skip }] : [])];
      return (
        <section key={i} className="mb-4" data-testid="try">
          {tries.length > 1 && <h3 className="font-bold mb-2">{i ? "Bầu lại vì hòa phiếu" : "Lượt bầu đầu"}</h3>}
          <ul className="space-y-2">{rows.map((r) => (
            <li key={r.id} className={`${GLASS} px-2 py-1.5 flex items-center gap-2`}>
              {r.id === SKIP ? <b className="w-[92px] shrink-0 text-[15px] leading-tight">Không treo ai</b> : <span className="w-[92px] shrink-0 flex items-center gap-1.5"><Face i={face(r.id)} className="w-10 h-10 shrink-0" /><b className="truncate text-[15px]">{name(r.id)}</b></span>}
              <b className="shrink-0 text-[14px] text-[#FF8A8A] tabular-nums">{r.voters.length} phiếu</b>
              <span className="flex-1 min-w-0 text-right text-[14px] text-slate-200 break-words">{r.voters.map(name).join(", ")}</span>
            </li>
          ))}</ul>
          {!rows.length && <p className="text-slate-300">Không ai bỏ phiếu.</p>}
        </section>
      );
    })}
    {x.shot && x.hunter && <ul><Deed by={x.hunter} does="bắn" to={x.shot} {...kit} /></ul>}
  </>);
}

/** Nút mở xem lại, đặt ở màn hình tổng kết. Ván không có gì để kể thì không hiện. */
const ReplayButton = ({ view, onOpen }) => (pagesOf(view.end, view.game === "wolf").length ? <Btn kind="ghost" className="w-full mt-4 shrink-0" onClick={onOpen}><History size={20} />Xem lại ván</Btn> : null);

export { Replay, ReplayButton };
