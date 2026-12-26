/* Bảng Nhiệm vụ: điểm danh và ba nhiệm vụ của ngày. Danh sách và số xu ở ../game/nhiem-vu.js, tính trên máy chủ. */
import React, { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { QUESTS, STREAK } from "../game/nhiem-vu.js";
import { Accounts, Alert, Btn, Cloud, Coin, Sheet, Sound } from "./chung.jsx";

/** onCoins(xu, vừa điểm danh): báo ví cho phần còn lại của game. */
function DailySheet({ user, onCoins, onAccount, onClose }) {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const load = (job) => job.then((r) => { setD(r); if (user) onCoins(r.coins, !r.checkin.ready); return r; }).catch((e) => setFail(e.message));
  useEffect(() => { load(Cloud.call("GET", "/daily")); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = async () => { setBusy(true); setFail(""); const r = await load(Cloud.call("POST", "/daily", {})); if (r) Sound.win(); setBusy(false); };
  const c = d?.checkin;
  return (
    <Sheet title="Nhiệm vụ" onClose={onClose}>
      {fail && <div className="mb-3"><Alert onClose={() => setFail("")}>{fail}</Alert></div>}
      <h3 className="font-bold mb-2">Điểm danh mỗi ngày</h3>
      <ol className="grid grid-cols-7 gap-1 mb-3" data-testid="streak">
        {STREAK.map((xu, i) => {
          const done = !!c && (c.ready ? i < c.at : i <= c.at);
          const today = !!c && c.ready && i === c.at;
          return (
            <li key={i} aria-label={`Ngày ${i + 1}, ${xu} xu${done ? ", đã nhận" : ""}`} className={`rounded-xl border-2 py-1.5 text-center leading-tight ${today ? "border-[#F59E0B] bg-slate-800" : "border-transparent bg-slate-800/60"}`}>
              <span className="block text-[12px] text-slate-300 whitespace-nowrap"><span className="max-[370px]:hidden">Ngày </span>{i + 1}</span>
              <span className="h-7 grid place-items-center">{done ? <Check size={22} strokeWidth={3.5} className="text-[#34D399]" /> : <Coin size={i === STREAK.length - 1 ? 26 : 22} />}</span>
              <b className="text-[13px]">+{xu}</b>
            </li>
          );
        })}
      </ol>
      {!user ? <Btn className="w-full" onClick={onAccount}>{Accounts.any() ? "Đăng nhập để nhận xu" : "Tạo tài khoản để nhận xu"}</Btn>
        : !c ? <div className="h-[52px]" />
          : c.ready ? <Btn className="w-full" disabled={busy} onClick={take}>{busy ? <Loader2 className="animate-spin" /> : <>Điểm danh, nhận {STREAK[c.at]} xu</>}</Btn>
            : <p className="min-h-[52px] grid place-items-center text-center font-semibold text-[#34D399]" data-testid="checked">Đã điểm danh. Mai nhận tiếp {STREAK[(c.at + 1) % STREAK.length]} xu nhé!</p>}
      <h3 className="font-bold mt-5 mb-1">Nhiệm vụ hôm nay</h3>
      <ul className="divide-y divide-white/10" data-testid="quests">
        {(d?.quests || []).filter((q) => QUESTS[q.k]).map(({ k, n }) => {
          const { name, goal, coins } = QUESTS[k];
          const done = n >= goal;
          return (
            <li key={k} data-quest={k} className="flex items-center gap-3 py-2.5">
              <div className="flex-1 min-w-0">
                <b className="block leading-tight">{name}</b>
                <div className="mt-1.5 flex items-center gap-2"><div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden"><div className={`h-full ${done ? "bg-[#10B981]" : "bg-[#F59E0B]"}`} style={{ width: `${(n / goal) * 100}%` }} /></div><span className="text-[13px] tabular-nums text-slate-300">{n}/{goal}</span></div>
              </div>
              <span className={`w-[76px] inline-flex items-center justify-end gap-1.5 font-extrabold whitespace-nowrap ${done ? "text-[#34D399]" : ""}`}>{done ? <><Check size={18} strokeWidth={3.5} />Xong</> : <><Coin size={22} />+{coins}</>}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[13px] text-slate-400">Xong nhiệm vụ là xu tự vào ví khi hết ván. Đổi nhiệm vụ mới lúc 0 giờ. Ván phải có từ 2 tài khoản, dài ít nhất một phút rưỡi và bạn ở lại tới cuối.</p>
    </Sheet>
  );
}

export { DailySheet };
