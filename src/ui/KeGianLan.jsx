/*
 * KẺ GIAN LẬN: "Ai đang nói dối giữa chúng ta?"
 * Khung ứng dụng (màn hình chính, chọn game, phòng, tài khoản, quản trị) và các màn hình của Gián Điệp. Ma Sói ở MaSoi.jsx, Họa Sĩ Tay Mơ ở HoaSi.jsx, Đặt Boom ở DatBoom.jsx.
 * Chỉ đọc "view" công khai và từ khóa của chính mình do máy chủ gửi về.
 *   Đồ dùng chung    chung.jsx, hình các vai Ma Sói vai.jsx
 *   Luật chơi        ../game/engine.js, ../game/wolf.js, ../game/draw.js, ../game/boom.js (chạy trên máy chủ)
 *   AI tạo từ khóa   ../game/ai.js (chạy trên máy chủ; hết lượt miễn phí thì chạy trên máy chủ phòng với key riêng của họ)
 *   Nền online       ../online/ (thêm tính năng thì không cần đụng tới)
 */
import React, { useState, useEffect, useRef, useMemo } from "react";
import { LogIn, ShieldCheck, BookOpen, Check, ChevronRight, Camera, UserPlus, Pencil, Bot as BotIcon, CodeXml, Copy, Crown, Download, Eye, EyeOff, Facebook, KeyRound, Loader2, LogOut, MessageCircle,
  Play, Plus, Search, Send, Share2, Siren, Sparkles, Trophy, Users, ScrollText, Volume2, VolumeX, WifiOff, Zap,
} from "lucide-react";

import { CLOWN, COINS, MAX_PLAYERS, MAX_WAVES, MINUTES, MIN_CLOWN, MIN_PLAYERS, MIN_WHITE, NAME_MAX, NAME_WORDS, TALK_GAP, TITLES, TOSSES, VOTE_SECONDS, WHITE, cleanCode, cleanName, seatsOf,
  maxCheats, norm, tossable, withClown, withWhite, words } from "../game/config.js";
import { hasBad } from "../game/filter.js";
import { FriendlyError, detectKey, generatePair, generateWords } from "../game/ai.js";
import { RoomLink, newSeat } from "../online/link.js";
import {
  Medal, TierUp, TitleList, accountMode, readProfile, local, session, Seat, cleanUser, USER_OK, PASS_MIN, CLOUD, Cloud, Accounts, own, cleanPhoto, Photos, shrinkPhoto, myPid, TIERS, tierOf, PREFS, Music,
  Sound, buzz, AVATARS, Face, Hero, CSS, GLASS, FIELD, Btn, IconBtn, ROLE_NAME, OpenSettings, Gear, Screen, People, muteKey, PlayerActions,
  REPORT_REASONS, ReportSheet, Sheet, useCountdown, SecretCard, ROLE_LOOK, RoleTag, BotTag, Grid, Stepper, Alert, Switch, TopBar, PhaseBar, Spectate, Chat,
  Coin, GhostForm, Ranking, Segment, TossLayer, TossRow,
} from "./chung.jsx";
import { WolfGame, WolfRules, WolfSetup } from "./MaSoi.jsx";
import { FAST } from "../game/draw-config.js";
import { DrawGame, DrawRules, DrawScene, DrawSetup } from "./HoaSi.jsx";
import { Ink } from "./bang-ve.js";
import { BoomGame, BoomRules, BoomScene, BoomSetup } from "./DatBoom.jsx";
import { BitArt, BitGame, BitRules, BitSetup } from "./BitParty.jsx";
import { VoArt, VoGame, VoRules, VoSetup } from "./VoDai.jsx";
import { loadBoom } from "./boom-anh.jsx";
import { BASIC, BOSSY, Clip } from "./tieng.js";
import { Boom } from "./boom-may.js";
import { Bit } from "./bit-may.js";
import { Vo } from "./vo-may.js";
import { WolfScene } from "./vai.jsx";
import { Voice } from "./giong.js";
import { Replay, ReplayButton } from "./xem-lai.jsx";
import { FriendsSheet, InviteBar, useFriends } from "./BanBe.jsx";
import { EnterLayer, Shop } from "./cua-hang.jsx";
import { DailySheet } from "./nhiem-vu.jsx";
import { CAN_INSTALL, InstallSheet } from "./cai-game.jsx";
import { QUESTS } from "../game/nhiem-vu.js";
import { Confetti } from "./chuyen-dong.jsx";

/** Các game của app. Thêm game thì thêm vào đây, vào KITS và ../game/games.js. bg: nền thẻ chọn game. */
const GAMES = {
  spy: { name: "Gián Điệp", from: 3, about: "Ai đang cầm từ khóa khác cả bàn?", Art: Hero, bg: "#0A56C2" },
  wolf: { name: "Ma Sói", from: 5, about: "Đêm Sói cắn, ngày cả làng truy tìm.", Art: WolfScene, bg: "#141C4A" },
  draw: { name: "Họa Sĩ Tay Mơ", from: 2, about: "Vẽ cho cả phòng đoán, hoặc thi vẽ chấm sao.", Art: DrawScene, bg: "#0B7A55" },
  boom: { name: "Đặt Boom", from: 1, to: 4, about: "Đặt bom, né lửa. Đấu lẻ, đội 2 đấu 2, hoặc cùng nhau đánh boss.", Art: BoomScene, bg: "#1D6FD6" },
  bit: { name: "BitParty", from: 2, to: 6, about: "20 trò ngắn chơi liền tay: húc nhau, trốn tìm, zombie, đua trâu… Cộng điểm tìm vô địch.", Art: BitArt, bg: "#27A9CB" },
  vo: { name: "Võ Đài Loạn Đả", from: 2, to: 4, about: "Chọn môn phái, tung chiêu cuối, đánh văng nhau khỏi đài. Có 5 hạng riêng từ Phàm Nhân tới Thần Vương.", Art: VoArt, bg: "#2F9BE0" },
};
const gameName = (view) => GAMES[view?.game]?.name || GAMES.spy.name;

const DEV_FACEBOOK = "https://www.facebook.com/Bittogan";

/** Cài đặt cá nhân, mở được cả giữa ván. Ván vẫn chạy trong lúc mở. */
function SettingsSheet({ onAdmin, onProfile, playing, prefs, setPref, onRules, onLeave, onIntro, onClose }) {
  const mode = accountMode();
  const mine = readProfile();
  const canBuzz = typeof navigator !== "undefined" && !!navigator.vibrate;
  return (
    <Sheet title="Cài đặt" onClose={onClose}>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={onProfile} disabled={playing} className="min-h-[60px] rounded-2xl bg-slate-800 px-3 py-1.5 flex items-center gap-3 text-left disabled:opacity-60">
          <Face i={mine.photo || mine.avatar} worn={mine.worn} className="w-12 h-12 shrink-0" />
          <span className="flex-1 min-w-0"><b className="block">Tài khoản</b><span className="block text-[13px] text-slate-300 truncate">{playing ? "Đổi được khi hết ván" : !mode ? "Đăng nhập hoặc tạo tài khoản" : mode === "user" ? mine.name : `${mine.name}, đang chơi khách`}</span></span>
          {!playing && <ChevronRight className="shrink-0 text-slate-400" />}
        </button>
        {onAdmin && <Btn kind="blue" onClick={onAdmin}><ShieldCheck size={20} />Quản trị{own.get("todo", 0) > 0 && ` (${own.get("todo", 0)})`}</Btn>}
        <label htmlFor="volume" className="min-h-[48px] flex items-center gap-3">
          <span className="font-semibold w-[84px] shrink-0">Âm lượng</span>
          {prefs.vol > 0 ? <Volume2 size={20} className="shrink-0" /> : <VolumeX size={20} className="shrink-0 text-slate-400" />}
          <input id="volume" type="range" min="0" max="100" step="5" value={prefs.vol} onChange={(e) => setPref({ vol: Number(e.target.value) })} onPointerUp={() => Sound.open()} onKeyUp={() => Sound.open()} className="flex-1 min-w-0 h-11 accent-[#F59E0B]" />
          <span className="w-9 text-right font-bold tabular-nums">{prefs.vol}</span>
        </label>
        <Switch id="music" label="Nhạc nền" note="Mở đầu, trong ván và lúc gay cấn" on={prefs.music} onChange={(music) => setPref({ music })} />
        <Switch id="voice" label="Giọng quản trò" note="Đọc khi trời tối trong Ma Sói. Ngồi chung một chỗ thì chỉ cần một máy bật." on={prefs.voice} onChange={(voice) => setPref({ voice })} />
        <Switch id="buzz" label="Rung khi tới lượt" note={canBuzz ? "" : "Máy hoặc trình duyệt này không hỗ trợ rung"} on={prefs.buzz} onChange={(v) => { setPref({ buzz: v }); buzz(60); }} />
        <div className="min-h-[48px] flex items-center justify-between gap-3">
          <span className="font-semibold">Cỡ chữ</span>
          <div className="flex rounded-xl bg-slate-800 p-1" role="group" aria-label="Cỡ chữ">
            {[["Vừa", false], ["Lớn", true]].map(([label, big]) => (
              <button key={label} type="button" aria-pressed={prefs.big === big} onClick={() => setPref({ big })} className={`min-h-[40px] px-5 rounded-lg font-bold ${prefs.big === big ? "bg-[#DCEBFC] text-[#0B0B0F]" : "text-slate-300"}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex gap-3 mt-3">
          <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={onRules}><BookOpen size={20} />Cách chơi</Btn>
          {onIntro && <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={onIntro}><Play size={20} />Xem intro</Btn>}
          {onLeave && <Btn kind="red" className="flex-1 !px-2 whitespace-nowrap" onClick={onLeave}><LogOut size={20} />Rời ván</Btn>}
        </div>
      </div>
    </Sheet>
  );
}

const SpyRules = () => (
  <>
    <ol className="space-y-3 text-[15px] list-decimal pl-5 marker:font-extrabold marker:text-[#F59E0B]">
      <li>Mỗi người nhận một từ khóa bí mật. Người Trung Thực chung một từ, Kẻ Gian Lận cầm từ khác nhưng gần nghĩa. Không ai được báo mình thuộc phe nào.</li>
      <li>Lần lượt đưa một câu gợi ý lên bảng, mỗi người có 60 giây. Hết giờ là mất lượt. Mỗi vòng có vài đợt gợi ý như vậy; bấm vào một người để xem lại mọi gợi ý của họ. Khung chat bên dưới để hỏi han, chất vấn nhau. Nói đủ để đồng đội nhận ra, đừng rõ đến mức kẻ gian đoán được.</li>
      <li>Bỏ phiếu loại người đáng ngờ nhất. Hòa phiếu thì bầu lại giữa những người bằng phiếu.</li>
      <li>Người đã bị loại có khung chat riêng với nhau, vẫn đọc được chat của cả bàn. Người còn chơi không thấy khung này.</li>
      <li>Loại hết Kẻ Gian Lận là Người Trung Thực gần thắng, vì kẻ gian còn 15 giây đoán từ khóa để lật kèo.</li>
      <li>Kẻ Gian Lận thắng ngay khi số người của họ bằng hoặc hơn phe Trung Thực.</li>
      <li>Mũ Trắng (từ 5 người, chủ phòng bật tắt được) không có từ khóa, chỉ biết chủ đề và phải giả vờ như có từ. Bị bầu loại thì được đoán từ của Người Trung Thực một lần, trúng là thắng một mình. Trụ được tới khi phe Trung Thực thua thì cũng thắng. Có Mũ Trắng thì phe Trung Thực phải loại cả Mũ Trắng lẫn Kẻ Gian Lận.</li>
      <li>Kẻ Hề (từ 7 người, chủ phòng bật tắt được) biết vai của mình và cầm từ của Người Trung Thực, nhưng chỉ thắng nếu bị cả bàn bầu loại. Khi đó ván kết thúc và Kẻ Hề thắng một mình. Phe Trung Thực không cần loại Kẻ Hề.</li>
    </ol>
    <p className="mt-4 text-sm text-slate-300">Điểm: Trung Thực thắng +2, Gian Lận thắng +3, lật kèo +2, Mũ Trắng hoặc Kẻ Hề thắng +3. Thắng mà còn sống +1. Mỗi lần góp phiếu loại đúng Kẻ Gian Lận hoặc Mũ Trắng +1. Điểm cộng dồn qua các ván trong cùng một phòng, đồng thời cộng vào mục Xếp hạng ở màn hình chính khi có từ 2 tài khoản cùng chơi.</p>
  </>
);
function Rules({ game, onClose }) {
  const [at, setAt] = useState(game || "spy");
  return (
    <Sheet title="Cách chơi" onClose={onClose}>
      <div className="mb-4"><Segment label="Game" value={at} options={Object.entries(GAMES).map(([key, g]) => [key, g.name])} onChange={setAt} /></div>
      {at === "wolf" ? <WolfRules /> : at === "draw" ? <DrawRules /> : at === "boom" ? <BoomRules /> : at === "bit" ? <BitRules /> : at === "vo" ? <VoRules /> : <SpyRules />}
    </Sheet>
  );
}

/** Chọn game: lúc tạo phòng, hoặc đổi trong phòng chờ. */
const GamePicker = ({ now, solo, onPick }) => (
  <div className="flex-1 flex flex-col justify-center gap-4">
    {Object.entries(GAMES).filter(([key]) => !solo || !KITS[key].noBots).map(([key, { name, from, to, about, Art, bg }]) => (
      <button key={key} type="button" data-testid={`game-${key}`} aria-pressed={now ? now === key : undefined} onClick={() => { Sound.unlock(); Sound.tap(); onPick(key); }} className={`sticker mx-1 rounded-3xl overflow-hidden text-left active:scale-[.98] transition-transform`} style={{ background: bg }}>
        <Art className="block w-full h-[clamp(52px,calc(25dvh_-_112px),176px)]" />
        <span className="block bg-[#DCEBFC] text-[#0B0B0F] px-4 py-2.5 border-t-[3px] border-[#0B0B0F]">
          <span className="flex items-baseline justify-between gap-2"><b className="comic text-[30px] leading-tight">{name}</b><b className="text-[14px] whitespace-nowrap">{now === key ? "Đang chọn" : solo ? "" : to ? `${from} tới ${to} người` : `Từ ${from} người`}</b></span>
          <span className="block text-[15px] font-medium leading-snug">{about}</span>
        </span>
      </button>
    ))}
  </div>
);

const Developer = ({ onClose }) => (
  <Sheet title="Người phát triển" onClose={onClose}>
    <div className="space-y-3 text-base leading-relaxed text-slate-200">
      <p>Chào bạn, cảm ơn bạn đã ghé chơi Kẻ Gian Lận!</p>
      <p>Game vẫn đang trong quá trình phát triển nên còn nhiều sai sót, mong bạn thông cảm.</p>
      <p>Nếu bạn có ý tưởng hay hoặc góp ý, cứ nhắn cho mình qua Facebook nhé.</p>
    </div>
    {/* Dùng thẻ a thường: trong Artifact, window.open bị chặn. */}
    <a href={DEV_FACEBOOK} target="_blank" rel="noopener noreferrer" className="sticker mt-6 w-full min-h-[52px] rounded-2xl bg-[#0A56C2] text-white px-4 text-[17px] font-extrabold inline-flex items-center justify-center gap-2 active:scale-95 transition-transform"><Facebook size={22} />Nhắn qua Facebook</a>
  </Sheet>
);

/* ───────────────────────── Các màn hình ───────────────────────── */

function Home({ onQuick, onBots, onCreate, onFind, onRules, onDev, onInstall, error, clearError }) {
  return (
    <Screen
      foot={<>
        {error && <Alert onClose={clearError}>{error}</Alert>}
        <div className="grid grid-cols-2 gap-4">
          <Btn className="!px-2 whitespace-nowrap" onClick={onQuick}><Zap size={22} className="fill-current" />Chơi nhanh</Btn>
          <Btn kind="green" className="!px-2 whitespace-nowrap" onClick={onBots}><BotIcon size={22} />Chơi với bot</Btn>
          <Btn kind="blue" className="!px-2 whitespace-nowrap" onClick={onCreate}><Plus size={22} />Tạo phòng</Btn>
          <Btn kind="blue" className="!px-2 whitespace-nowrap" onClick={onFind}><Search size={22} />Tìm phòng</Btn>
        </div>
        <div className={`flex flex-wrap justify-center ${onInstall ? "gap-x-4 text-[14px]" : "gap-x-7"}`}>
          {[["Cách chơi", BookOpen, onRules], onInstall && ["Cài game", Download, onInstall], ["Người phát triển", CodeXml, onDev]].filter(Boolean).map(([label, Icon, open]) => (
            <button key={label} type="button" onClick={open} className={`min-h-[44px] font-bold text-slate-200 whitespace-nowrap inline-flex items-center justify-center ${onInstall ? "gap-1.5" : "gap-2"}`}><Icon size={18} className={onInstall ? "max-[384px]:hidden" : "max-[340px]:hidden"} />{label}</button>
          ))}
        </div>
      </>}
    >
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center pt-16">
        <h1 className="comic title text-center -rotate-3 text-[clamp(58px,19vw,84px)] max-[340px]:text-[44px] max-[340px]:mt-3 shrink-0" style={{ lineHeight: 1.05 }}><span className="i-w1 inline-block">Kẻ</span> <span className="i-w2 inline-block">Gian</span> <span className="i-w3 inline-block">Lận</span></h1>
        <p className="i-tag text-lg font-semibold text-[#BBD9FA] text-center mt-1 shrink-0">Ai đang nói dối giữa chúng ta?</p>
        <Hero className="w-full flex-1 min-h-[160px] max-h-[380px] mt-2" />
      </div>
    </Screen>
  );
}

/* ───────────────────────── Tài khoản, hoặc chơi khách ───────────────────────── */

function useProfile(mode) {
  const user = mode === "user";
  const [start] = useState(() => readProfile(mode));
  const [name, setName] = useState(start.name);
  const [avatar, setAvatar] = useState(start.avatar);
  const [photo, setPhoto] = useState(start.photo);
  const long = words(name).length > NAME_WORDS;
  const rude = hasBad(name);
  return {
    user, rude, name, setName, avatar, photo, worn: start.worn, setPhoto, long, ok: !!cleanName(name) && !long && !rude,
    pick: (i) => { setAvatar(i); setPhoto(""); },
    save: () => {
      if (user) { own.set("name", cleanName(name)); own.set("avatar", avatar); own.set("photo", photo); }
      else { local.set("gname", cleanName(name)); local.set("gavatar", avatar); }
      local.set("acct", mode);
      if (user) Cloud.push().catch(() => {});
      return readProfile(mode);
    },
  };
}

/** Phần chỉnh tên, ảnh và nhân vật, dùng chung cho màn vào phòng và cài đặt cá nhân. */
function ProfileEdit({ me, small }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(""); setBusy(true);
    try { me.setPhoto(await shrinkPhoto(file)); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <>
      {me.user ? (
        <label className="relative mx-auto shrink-0 cursor-pointer active:scale-95 transition-transform">
          <Face i={me.photo || me.avatar} worn={me.worn} className={`${small ? "w-28 h-28" : "w-36 h-36"} mx-auto`} />
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-[#DCEBFC] text-[#0B0B0F] border-2 border-[#0B0B0F] px-3 py-1 text-[13px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap">{busy ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}{me.photo ? "Đổi ảnh" : "Tải ảnh lên"}</span>
          <input type="file" id="photo" accept="image/*" onChange={load} disabled={busy} className="sr-only" aria-label="Tải ảnh đại diện, tối đa 10MB" />
        </label>
      ) : <Face i={me.avatar} className={`${small ? "w-28 h-28" : "w-36 h-36"} mx-auto shrink-0`} />}
      {error && <Alert onClose={() => setError("")}>{error}</Alert>}
      <div className="shrink-0">
        <input id={small ? "account-name" : "player-name"} value={me.name} maxLength={NAME_MAX} onChange={(e) => me.setName(e.target.value)} placeholder="Tên của bạn" aria-label="Tên của bạn" aria-invalid={me.long} autoComplete="off" className={`${FIELD} text-center !text-lg font-bold ${me.long ? "!border-[#EF4444]" : ""}`} />
        {me.long && <p className="text-center text-[14px] font-semibold text-[#FF8A8A] mt-1">Tên tối đa {NAME_WORDS} từ.</p>}
        {me.rude && <p className="text-center text-[14px] font-semibold text-[#FF8A8A] mt-1">Tên có từ không phù hợp.</p>}
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {AVATARS.map((_, i) => {
          const on = !me.photo && i === me.avatar;
          return <button key={i} type="button" aria-label={`Nhân vật ${i + 1}`} aria-pressed={on} onClick={() => me.pick(i)} className={`rounded-xl border-[3px] ${on ? "border-[#F59E0B] bg-slate-800" : "border-transparent bg-slate-900/75"}`}><Face i={i} className="w-full" /></button>;
        })}
      </div>
    </>
  );
}

/** Lần đầu bấm chơi: tạo tài khoản hoặc vào nhanh bằng tên khách. */
function AccountGate({ onCreate, onLogin, onGuest, onBack }) {
  const known = Accounts.any();
  return (
    <Screen
      top={<TopBar onBack={onBack} title="Bạn là ai?" />}
      foot={<>
        <Btn onClick={known ? onLogin : onCreate}>{known ? <><LogIn size={22} />Đăng nhập</> : <><UserPlus size={22} />Tạo tài khoản</>}</Btn>
        <div className="grid grid-cols-2 gap-3">
          <Btn kind="ghost" className="!px-2 whitespace-nowrap" onClick={known ? onCreate : onLogin}>{known ? "Tạo tài khoản" : "Đăng nhập"}</Btn>
          <Btn kind="ghost" className="!px-2 whitespace-nowrap" onClick={onGuest}>Chơi khách</Btn>
        </div>
      </>}
    >
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-5">
        <Hero className="live w-full flex-1 min-h-[120px] max-h-[340px]" />
      </div>
    </Screen>
  );
}

const LINK = "min-h-[44px] font-bold text-[#BBD9FA] whitespace-nowrap";
function Field({ id, label, hint, bad, children, ...rest }) {
  return (
    <div>
      <label htmlFor={id} className="block font-semibold mb-1">{label}</label>
      <div className="relative">
        <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={!!bad} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${FIELD} ${children ? "!pr-12" : ""} ${bad ? "!border-[#EF4444]" : ""}`} {...rest} />
        {children}
      </div>
      {hint && <p id={`${id}-hint`} className={`text-[13px] mt-1 ${bad ? "font-semibold text-[#FF8A8A]" : "text-slate-400"}`}>{hint}</p>}
    </div>
  );
}

/** Quên mật khẩu. step "forgot": xin mã. step "reset": nhập mã và đặt mật khẩu mới. */
function ForgotForm({ step, go, onDone, onClose }) {
  const asking = step === "forgot";
  const [user, setUser] = useState(() => Accounts.who() || local.get("forgot", ""));
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(true);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = cleanUser(user);
  const raw = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const ready = USER_OK.test(id) && (asking ? contact.trim().length >= 5 : raw.length === 8 && pass.length >= PASS_MIN);
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true); setError("");
    try {
      if (asking) { await Accounts.forgot(id, contact.trim()); setSent(true); setBusy(false); } else { await Accounts.reset(id, raw, pass); onDone("reset"); }
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : "Chưa làm được. Hãy thử lại.");
      setBusy(false);
    }
  };
  if (sent) {
    return (
      <Sheet title="Đã gửi yêu cầu" onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p>Nếu tài khoản <b>{id}</b> có thật, quản trị viên sẽ nhắn mã cho bạn qua <b className="break-words">{contact.trim()}</b>.</p>
          <p>Nhận được mã thì mở lại <b>Quên mật khẩu</b> để nhập.</p>
          <Btn onClick={onClose}>Xong</Btn>
          <button type="button" onClick={() => go("reset")} className={`${LINK} -my-2`}>Nhập mã</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={asking ? "Quên mật khẩu" : "Đặt mật khẩu mới"} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); submit(); } }}>
        <Field id="user" label="Tên đăng nhập" value={user} maxLength={20} onChange={(e) => setUser(e.target.value)} autoComplete="username" />
        {asking
          ? <Field id="contact" label="Số Zalo hoặc Facebook của bạn" value={contact} maxLength={80} onChange={(e) => setContact(e.target.value)} autoComplete="off" hint="Để nhận mã. Chỉ quản trị viên thấy, và sẽ được xóa sau đó." />
          : <>
            <Field id="reset-code" label="Mã nhận được" value={raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" autoComplete="one-time-code" />
            <Field id="pass" label="Mật khẩu mới" type={show ? "text" : "password"} value={pass} maxLength={64} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" hint={`Ít nhất ${PASS_MIN} ký tự`}>
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"} className="absolute right-0 top-0 w-12 h-12 grid place-items-center text-slate-300">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </Field>
          </>}
        {error && <Alert onClose={() => setError("")}>{error}</Alert>}
        <Btn disabled={!ready || busy} className="mt-1" onClick={submit}>{busy && <Loader2 className="animate-spin" />}{asking ? "Xin mã" : "Lưu và đăng nhập"}</Btn>
        <div className="flex flex-wrap justify-center gap-x-6 -my-1">
          <button type="button" onClick={() => go(asking ? "reset" : "forgot")} className={LINK}>{asking ? "Đã có mã" : "Chưa có mã"}</button>
          <button type="button" onClick={() => go(Accounts.who() ? "password" : "login")} className={LINK}>Quay lại</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Đăng nhập, tạo tài khoản hoặc đổi mật khẩu. */
function PasswordForm({ kind, go, onDone, onClose }) {
  const fresh = kind === "register";
  const change = kind === "password";
  const wipe = kind === "delete";
  const [user, setUser] = useState("");
  const [old, setOld] = useState("");
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = cleanUser(user);
  const badUser = fresh && id.length > 0 && !USER_OK.test(id);
  const twice = fresh || change;
  const badAgain = again.length > 0 && !pass.startsWith(again) && again !== pass;
  const ready = (wipe ? true : change ? old : fresh ? USER_OK.test(id) : id) && (twice ? pass.length >= PASS_MIN && pass === again : pass);
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true); setError("");
    try {
      if (wipe) await Accounts.remove(pass);
      else if (change) await Accounts.change(old, pass);
      else if (fresh) await Accounts.register(id, pass);
      else await Accounts.login(id, pass);
      onDone(kind);
    } catch (e) {
      setError(e instanceof FriendlyError ? e.message : "Chưa làm được. Hãy thử lại.");
      setBusy(false);
    }
  };
  const type = show ? "text" : "password";
  const title = wipe ? "Xóa tài khoản" : change ? "Đổi mật khẩu" : fresh ? "Tạo tài khoản" : "Đăng nhập";
  return (
    <Sheet title={title} onClose={onClose}>
      {/* Khung artifact có thể chặn gửi form, nên bấm nút và phím Enter đều gọi thẳng submit. */}
      <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); submit(); } }}>
        {wipe ? <p>Xóa hẳn tài khoản <b>{Accounts.who()}</b> cùng tên, ảnh và điểm. Không khôi phục lại được.</p> : change
          ? <Field id="old-pass" label="Mật khẩu hiện tại" type={type} value={old} maxLength={64} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" />
          : <Field id="user" label="Tên đăng nhập" value={user} maxLength={20} onChange={(e) => setUser(e.target.value)} autoComplete="username" bad={badUser} hint={fresh ? "3 đến 20 ký tự: chữ không dấu, số, dấu chấm, gạch dưới" : ""} />}
        <Field id="pass" label={change ? "Mật khẩu mới" : "Mật khẩu"} type={type} value={pass} maxLength={64} onChange={(e) => setPass(e.target.value)} autoComplete={twice ? "new-password" : "current-password"} hint={twice ? `Ít nhất ${PASS_MIN} ký tự` : ""}>
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"} className="absolute right-0 top-0 w-12 h-12 grid place-items-center text-slate-300">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
        </Field>
        {twice && <Field id="again" label="Nhập lại mật khẩu" type={type} value={again} maxLength={64} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" bad={badAgain} hint={badAgain ? "Hai mật khẩu chưa giống nhau" : ""} />}
        {!fresh && <button type="button" onClick={() => go(local.get("forgot", "") ? "reset" : "forgot")} className={`${LINK} self-end -my-2`}>Quên mật khẩu?</button>}
        {error && <Alert onClose={() => setError("")}>{error}</Alert>}
        <Btn kind={wipe ? "red" : undefined} disabled={!ready || busy} className="mt-1" onClick={submit}>{busy && <Loader2 className="animate-spin" />}{title}</Btn>
        {change || wipe
          ? <button type="button" onClick={() => go("user")} className={LINK}>Quay lại</button>
          : (
            <div className="flex flex-wrap justify-center gap-x-6 -my-1">
              <button type="button" onClick={() => go(fresh ? "login" : "register")} className={LINK}>{fresh ? "Đã có tài khoản" : "Tạo tài khoản mới"}</button>
              <button type="button" onClick={() => go("guest")} className={LINK}>Chơi khách</button>
            </div>
          )}
      </form>
    </Sheet>
  );
}

/** Cài đặt, mục Tài khoản. start: "login" | "register" | "user" | "guest". Từ đó đi tiếp tới "password", "delete", "forgot", "reset". */
function AccountSheet({ start, onSave, onClose }) {
  const [step, go] = useState(start);
  if (step === "user" || step === "guest") return <ProfileForm key={step} mode={step} go={go} onSave={onSave} onClose={onClose} />;
  const done = (kind) => {
    if (kind !== "password") onSave(readProfile());
    if (kind === "login" || kind === "delete" || kind === "reset") onClose(); else go("user");
  };
  if (step === "forgot" || step === "reset") return <ForgotForm key={step} step={step} go={go} onDone={done} onClose={onClose} />;
  return <PasswordForm key={step} kind={step} go={go} onDone={done} onClose={onClose} />;
}
function ProfileForm({ mode, go, onSave, onClose }) {
  const me = useProfile(mode);
  const user = mode === "user";
  return (
    <Sheet title={user ? "Tài khoản" : "Chơi khách"} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {user && <p className="text-center text-slate-300 -my-2">Đang đăng nhập: <b className="text-white" data-testid="user">{Accounts.who()}</b></p>}
        <ProfileEdit me={me} small />
        <Btn disabled={!me.ok} onClick={() => { onSave(me.save()); onClose(); }}>{user || accountMode() === "guest" ? "Lưu" : "Chơi khách"}</Btn>
        <div className="flex flex-wrap justify-center gap-x-6 -my-1">
          {user ? <>
            <button type="button" onClick={() => go("password")} className={LINK}>Đổi mật khẩu</button>
            <button type="button" onClick={async () => { onClose(); await Accounts.logout(); onSave(readProfile()); }} className={LINK}>Đăng xuất</button>
            <button type="button" onClick={() => go("delete")} className={`${LINK} !text-[#FF8A8A]`}>Xóa tài khoản</button>
          </> : <>
            <button type="button" onClick={() => go("login")} className={LINK}>Đăng nhập</button>
            <button type="button" onClick={() => go("register")} className={LINK}>Tạo tài khoản</button>
          </>}
        </div>
      </div>
    </Sheet>
  );
}

/** Tìm phòng: gõ mã, hoặc chọn trong các phòng công khai đang mở thật. */
function FindRoom({ onBack, onPick }) {
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let live = true;
    setBusy(true); setError("");
    Cloud.call("GET", "/rooms").then((r) => { if (live) setRooms(r.rows.sort((a, b) => a.playing - b.playing || b.n - a.n)); }, (e) => { if (live) { setRooms([]); setError(e.message); } }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [turn]);
  return (
    <Screen
      top={<TopBar onBack={onBack} title="Tìm phòng" />}
      foot={<Btn kind="blue" disabled={busy} onClick={() => setTurn(turn + 1)}>{busy ? <><Loader2 size={22} className="animate-spin" />Đang tìm phòng</> : <><Search size={22} />Tìm lại</>}</Btn>}
    >
      <form className="flex gap-3 shrink-0 mt-2" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) onPick(code); }}>
        <input id="find-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Có mã? Nhập ở đây" aria-label="Mã phòng" autoCapitalize="characters" autoComplete="off" className={`${FIELD} !h-[52px] flex-1 min-w-0 text-center !text-xl font-extrabold tracking-widest placeholder:tracking-normal placeholder:text-base placeholder:font-medium`} />
        <Btn kind="green" disabled={code.length !== 5} onClick={() => onPick(code)}>Vào</Btn>
      </form>
      <h2 className="font-bold mt-5 mb-2 shrink-0">Phòng đang mở{rooms.length ? ` (${rooms.length})` : ""}</h2>
      {error && <Alert>{error}</Alert>}
      <div className="flex-1 min-h-0 overflow-y-auto noscroll flex flex-col gap-2" aria-live="polite">
        {rooms.map((x) => (
          <button key={x.code} type="button" data-testid="room" disabled={x.n >= seatsOf(x.game)} onClick={() => onPick(x.code)} className={`${GLASS} shrink-0 p-2 pr-4 flex items-center gap-3 text-left disabled:opacity-50`}>
            <Face i={x.avatar} className="w-14 h-14 shrink-0" />
            <span className="flex-1 min-w-0"><b className="block truncate">Phòng của {x.host}</b><span className="block text-[14px] text-slate-300"><b className="text-[#BBD9FA]">{gameName(x)}</b>, {x.n}/{seatsOf(x.game)} người, {x.n >= seatsOf(x.game) ? "đã đủ" : x.playing ? "đang chơi" : "đang chờ"}</span></span>
            <ChevronRight className="shrink-0 text-slate-400" />
          </button>
        ))}
        {!rooms.length && !error && (
          <div className="flex-1 grid place-content-center text-center gap-1 text-slate-300">
            {busy ? "Đang tìm phòng công khai…" : <><b className="text-white text-lg">Chưa có phòng nào đang mở</b><span>Tạo phòng mới, hoặc nhập mã bạn bè gửi.</span></>}
          </div>
        )}
      </div>
    </Screen>
  );
}

function OnlineSetup({ game, mode, onAccount, create, solo, code0, onBack, onCreate, onJoin, error, clearError, joining }) {
  const me = useProfile("guest");
  const mine = mode === "user" ? readProfile("user") : null;
  const [code, setCode] = useState(code0 || "");
  const [open, setOpen] = useState(() => local.get("open", true));
  const ok = mine ? !!mine.name : me.ok;
  const go = (fn) => fn(mine || me.save(), code);
  return (
    <Screen
      top={<TopBar onBack={onBack} title={create ? `Phòng ${GAMES[game].name}` : "Vào phòng"} />}
      foot={<>
        {error && <Alert onClose={clearError}>{error}</Alert>}
        {create ? (
          <Btn disabled={!ok || joining} onClick={() => go(onCreate)}>{joining ? <Loader2 className="animate-spin" /> : <Plus size={22} />}Mở phòng</Btn>
        ) : (
          <div className="flex gap-3">
            <input id="room-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Mã phòng" aria-label="Mã phòng" autoCapitalize="characters" autoComplete="off" className={`${FIELD} !h-[56px] flex-1 min-w-0 text-center !text-xl font-extrabold tracking-widest placeholder:tracking-normal placeholder:text-base placeholder:font-medium`} />
            <Btn kind="green" disabled={!ok || code.length !== 5 || joining} onClick={() => go(onJoin)}>{joining ? <Loader2 className="animate-spin" /> : null}Vào phòng</Btn>
          </div>
        )}
      </>}
    >
      <div className="flex-1 flex flex-col justify-center gap-4">
        {mine ? (
          <button type="button" onClick={onAccount} className="mx-auto max-w-full flex flex-col items-center">
            <Face i={mine.photo || mine.avatar} worn={mine.worn} className="w-40 h-40" />
            <b className="text-2xl mt-2 max-w-full truncate" data-testid="who">{mine.name}</b>
            <span className="min-h-[32px] inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#BBD9FA]"><Pencil size={15} />Sửa tài khoản</span>
          </button>
        ) : <>
          <ProfileEdit me={me} />
          <button type="button" onClick={onAccount} className="min-h-[44px] -my-2 font-bold text-[#BBD9FA]">{Accounts.any() ? "Đăng nhập" : "Tạo tài khoản để dùng ảnh riêng"}</button>
        </>}
        {create && !solo && <Switch id="open-room" label="Phòng công khai" note={open ? "Người lạ vào được, kể cả bằng Chơi nhanh" : "Chỉ vào được bằng mã"} on={open} onChange={(v) => { setOpen(v); local.set("open", v); }} />}
      </div>
    </Screen>
  );
}

function KeyField({ value, onChange }) {
  const [show, setShow] = useState(false);
  const kind = detectKey(value);
  return (
    <div className="shrink-0">
      <div className="relative">
        <KeyRound size={18} className="absolute left-3 top-[15px] text-slate-400" />
        <input id="api-key" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="Dán key vào đây" aria-label="API Key Groq hoặc Gemini" autoComplete="off" spellCheck={false} className={`${FIELD} pl-10 pr-28 ${value && !kind ? "!border-[#EF4444]" : kind ? "!border-[#10B981]" : ""}`} />
        <div className="absolute right-1 top-0.5 flex items-center">
          {value && <span className={`text-[13px] font-extrabold ${kind ? "text-[#34D399]" : "text-[#FF8A8A]"}`}>{kind === "groq" ? "Groq" : kind === "gemini" ? "Gemini" : "Sai loại"}</span>}
          <IconBtn label={show ? "Ẩn key" : "Hiện key"} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</IconBtn>
        </div>
      </div>
      <p className="text-[13px] text-slate-300 mt-1">
        Lấy key miễn phí tại <a className="underline font-bold text-[#8FC1F5]" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Groq</a> hoặc <a className="underline font-bold text-[#8FC1F5]" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>. Key chỉ lưu trên máy này.
      </p>
    </div>
  );
}

/** Lối phụ cho chủ phòng khi AI miễn phí không dùng được. Người chơi khác không thấy. */
function OwnKey({ value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full min-h-[44px] text-[14px] font-semibold text-slate-300 underline underline-offset-4">{detectKey(value) ? "Đang dùng key AI của bạn" : "Bạn có key AI riêng?"}</button>
      {open && (
        <Sheet title="Key AI riêng" onClose={() => setOpen(false)}>
          <p className="text-slate-200 mb-3">Không bắt buộc. Ai đã có key của Groq hoặc Gemini thì dán vào để cả phòng chơi tiếp ngay.</p>
          <KeyField value={value} onChange={onChange} />
          <Btn className="w-full mt-4" onClick={() => setOpen(false)}>Xong</Btn>
        </Sheet>
      )}
    </>
  );
}

/** Phần của Gián Điệp trong phòng chờ. Ma Sói có WolfSetup, Họa Sĩ Tay Mơ có DrawSetup cùng dạng. */
const SpySetup = {
  min: MIN_PLAYERS,
  nice: 6, // với bot thì mời đủ chừng này người cho vui
  summary({ s, n, isHost, hint }) {
    return { main: `${s.cheats} Kẻ Gian Lận${withWhite(s, n) ? `, 1 ${WHITE}` : ""}${withClown(s, n) ? `, 1 ${CLOWN}` : ""}`, more: [`${s.waves} đợt gợi ý, tranh luận ${s.minutes} phút, bỏ phiếu ${s.voteSec} giây`, isHost && `Chủ đề: ${hint.trim() || "AI tự nghĩ"}`, s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"] };
  },
  Form({ s, n, set, hint, setHint }) {
    const mi = MINUTES.indexOf(s.minutes);
    const vi = VOTE_SECONDS.indexOf(s.voteSec);
    return (<>
      <Stepper label="Kẻ Gian Lận" value={`${s.cheats} người`} canDown={s.cheats > 1} canUp={s.cheats < maxCheats(Math.max(3, n), s)} onDown={() => set({ cheats: s.cheats - 1 })} onUp={() => set({ cheats: s.cheats + 1 })} />
      <Switch id="white" label={WHITE} note={s.white && n < MIN_WHITE ? `Cần từ ${MIN_WHITE} người mới có vai này` : "Không có từ, đoán theo người khác"} on={s.white} onChange={(white) => set({ white })} />
      <Switch id="clown" label={CLOWN} note={s.clown && n < MIN_CLOWN ? `Cần từ ${MIN_CLOWN} người mới có vai này` : "Thắng nếu bị cả bàn bầu loại"} on={s.clown} onChange={(clown) => set({ clown })} />
      <Stepper label="Số đợt gợi ý" value={`${s.waves} đợt`} canDown={s.waves > 1} canUp={s.waves < MAX_WAVES} onDown={() => set({ waves: s.waves - 1 })} onUp={() => set({ waves: s.waves + 1 })} />
      <Stepper label="Tranh luận chung" value={`${s.minutes} phút`} canDown={mi > 0} canUp={mi < MINUTES.length - 1} onDown={() => set({ minutes: MINUTES[mi - 1] })} onUp={() => set({ minutes: MINUTES[mi + 1] })} />
      <Stepper label="Thời gian bỏ phiếu" value={`${s.voteSec} giây`} canDown={vi > 0} canUp={vi < VOTE_SECONDS.length - 1} onDown={() => set({ voteSec: VOTE_SECONDS[vi - 1] })} onUp={() => set({ voteSec: VOTE_SECONDS[vi + 1] })} />
      <input id="topic-hint" value={hint} maxLength={60} onChange={(e) => setHint(e.target.value)} placeholder="Chủ đề (để trống cho AI tự nghĩ)" aria-label="Chủ đề gợi ý" autoComplete="off" className={`${FIELD} shrink-0`} />
    </>);
  },
};

const KITS = { spy: SpySetup, wolf: WolfSetup, draw: DrawSetup, boom: BoomSetup, bit: BitSetup, vo: VoSetup };

/** Chat phòng chờ: dải nhỏ ở đáy luôn hiện hai tin mới nhất, chạm vào thì mở khung đầy đủ. */
function LobbyChat({ view, me, ctl }) {
  const { talk } = view;
  const last = talk.length ? talk[talk.length - 1].n : 0;
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(last); // tin có từ trước khi vào màn này thì không tính là mới
  const [msg, setMsg] = useState("");
  const [wait, setWait] = useState(false);
  useEffect(() => { if (open) setSeen(last); }, [open, last]);
  useEffect(() => { if (!wait) return undefined; const t = setTimeout(() => setWait(false), TALK_GAP); return () => clearTimeout(t); }, [wait]);
  const fresh = open ? 0 : talk.filter((c) => c.n > seen && c.id !== me).length;
  const nameOf = (c) => (c.id === me ? "Bạn" : view.players.find((p) => p.id === c.id)?.name || c.name);
  // Đang phải chờ thì giữ nguyên chữ trong ô, không để mất tin.
  const send = (e) => { e.preventDefault(); if (!msg.trim() || wait) return; ctl.act("TALK", msg); setMsg(""); setWait(true); };
  return (<>
    <button type="button" aria-label={`Mở trò chuyện${fresh ? `, ${fresh} tin mới` : ""}`} data-testid="talk-bar" onClick={() => { Sound.tap(); setOpen(true); }} className="w-full h-[60px] rounded-2xl bg-[#060A12] border-2 border-slate-600 px-3 flex items-center gap-3 text-left active:scale-[.98] transition-transform">
      <span className="relative shrink-0"><MessageCircle size={26} className="text-[#8FC1F5]" />
        {fresh > 0 && <span data-testid="talk-new" className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-[#EF4444] text-white text-[12px] font-bold leading-5 text-center tabular-nums">{fresh}</span>}
      </span>
      <span className="flex-1 min-w-0 text-[14px] leading-snug">
        {talk.length ? talk.slice(-2).map((c) => <span key={c.n} className="block truncate"><b className={c.id === me ? "text-[#F59E0B]" : "text-[#8FC1F5]"}>{nameOf(c)}:</b> {c.text}</span>)
          : <><b className="block">Trò chuyện</b><span className="block truncate text-slate-400">Nhắn với cả phòng trong lúc chờ</span></>}
      </span>
    </button>
    {open && (
      <Sheet title="Trò chuyện" onClose={() => setOpen(false)}>
        <Chat view={{ ...view, chat: talk, ghost: null, emotes: [] }} me={me} title="Cả phòng đều đọc được" empty="Chưa có tin nào. Chào mọi người một câu đi!" className="h-[min(46dvh,400px)]" />
        <form className="flex gap-2 mt-3" onSubmit={send}>
          <input id="talk" value={msg} maxLength={160} onChange={(e) => setMsg(e.target.value)} placeholder="Nhắn với cả phòng" aria-label="Tin nhắn" autoComplete="off" enterKeyHint="send" className={`${FIELD} flex-1 min-w-0`} />
          <button type="submit" aria-label="Gửi tin nhắn" disabled={!msg.trim() || wait} onPointerDown={(e) => e.preventDefault()} className="w-12 h-12 shrink-0 rounded-xl bg-[#0A56C2] grid place-items-center disabled:opacity-40 active:scale-95 transition-transform"><Send size={20} /></button>
        </form>
      </Sheet>
    )}
  </>);
}

function Lobby({ view, me, isHost, ctl, hint, setHint, apiKey, setApiKey, onFriends, onStyle, onLeave }) {
  const [copied, setCopied] = useState("");
  const n = view.players.length;
  const live = view.players.filter((p) => p.connected).length;
  const s = view.settings;
  const link = /^https?:/.test(window.location.protocol) ? `${window.location.origin}${window.location.pathname}#${view.code}` : "";
  const invite = async () => {
    const text = `Vào phòng ${view.code} chơi ${gameName(view)} nào!`;
    try {
      if (link && navigator.share) { await navigator.share({ title: "Kẻ Gian Lận", text, url: link }); return; }
      await navigator.clipboard.writeText(link ? `${text} ${link}` : view.code);
      setCopied("Đã chép lời mời");
    } catch (e) { if (e?.name !== "AbortError") setCopied("Đọc mã cho bạn bè nhé"); }
    setTimeout(() => setCopied(""), 2200);
  };
  const kit = KITS[view.game] || SpySetup;
  const min = kit.minFor?.(s) ?? kit.min;
  const max = kit.max || MAX_PLAYERS;
  const { main, more } = kit.summary({ s, n, isHost, hint });
  const practice = view.players.some((p) => p.bot) && view.players.filter((p) => !p.bot).length < COINS.people;
  const [swap, setSwap] = useState(false);
  const [setup, setSetup] = useState(false);
  const [ranks, setRanks] = useState(false);
  const [sure, setSure] = useState(false);
  const top = view.players.filter((p) => p.rank === 1);
  return (
    <Screen
      top={<TopBar title="Phòng chờ" onBack={onLeave}><span className="flex items-center gap-1.5 font-bold text-slate-200" aria-label={`${n} người chơi`}><Users size={18} />{n}</span></TopBar>}
      foot={<><LobbyChat view={view} me={me} ctl={ctl} />{isHost ? <>
        {(ctl.keyError || view.error) && <Alert onClose={() => ctl.clearError()}>{ctl.keyError || view.error}</Alert>}
        {view.needKey && <OwnKey value={apiKey} onChange={setApiKey} />}
        {live < min && kit.noBots ? <Btn disabled><Users size={22} />Cần thêm {min - live} người để bắt đầu</Btn>
          : live < min ? <Btn kind="green" onClick={() => ctl.act("BOTS", kit.nice - n)}><BotIcon size={22} />Thêm {kit.nice - n} bot để chơi luôn</Btn>
          : <Btn disabled={view.busy} onClick={() => ctl.start()}><Sparkles size={22} />Bắt đầu ván mới</Btn>}
      </> : <>
        {view.error && <Alert>{view.error}</Alert>}
        <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold text-slate-200`}>Chờ chủ phòng bắt đầu…</div>
      </>}</>}
    >
      <div className="flex-1 flex flex-col justify-center gap-4 pb-1">
        <button type="button" onClick={invite} className="sticker shrink-0 rounded-2xl bg-[#0A56C2] flex items-center px-4 py-2 mx-1 mt-1 active:scale-95 transition-transform text-left">
          <span className="flex-1"><span className="block text-[13px] font-semibold text-[#CFE4FC]">{copied || "Mã phòng, chạm để mời"}</span><span className="comic text-[34px] tracking-[.18em]" data-testid="code">{view.code}</span></span>
          {link ? <Share2 /> : <Copy />}
        </button>
        {s.open && live < min && <p className="shrink-0 -my-1 text-center text-[14px] text-slate-300" data-testid="waiting">Cần thêm {min - live} người. Ai bấm Chơi nhanh sẽ vào phòng này.</p>}
        <div className="shrink-0 flex gap-3 mx-1">
          <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={onFriends}><UserPlus size={20} />Mời bạn bè</Btn>
          {isHost && !kit.noBots && live >= min && n < max && <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" disabled={view.busy} onClick={() => ctl.act("BOTS", 1)}><BotIcon size={20} />Thêm bot</Btn>}
        </div>
        <div className="shrink-0 flex items-center justify-between gap-3 px-1 -mb-2" data-testid="game">
          <span className="comic text-[30px] leading-tight">{gameName(view)}</span>
          {isHost && <button type="button" onClick={() => setSwap(true)} className="min-h-[44px] font-bold text-[#F59E0B]">Đổi game</button>}
        </div>
        {kit.Mode && isHost && <kit.Mode s={s} set={ctl.settings} />}
        {kit.Teams && <kit.Teams view={view} me={me} isHost={isHost} act={ctl.act} />}
        {kit.Style && onStyle && <kit.Style mine={view.players.find((p) => p.id === me)} onOpen={() => { Sound.tap(); onStyle(); }} />}
        <Grid compact pic={kit.pic && ((p) => kit.pic(view, p))} players={view.players} me={me} onKick={isHost ? ctl.kick : null} tag={(p) => (p.score ? `${p.score} điểm` : "")} />
        {practice && <p className="shrink-0 -my-1 text-center text-[14px] text-slate-300" data-testid="practice">Ván có bot cần từ 3 người thật mới tính xếp hạng và xu.</p>}
        {view.games > 0 && (
          <button type="button" onClick={() => { setSure(false); setRanks(true); }} className={`${GLASS} shrink-0 px-4 min-h-[52px] py-2 flex items-center gap-3 text-left`}>
            <Trophy size={20} className="shrink-0 text-[#F59E0B]" />
            <span className="flex-1 min-w-0"><b className="block">Bảng xếp hạng</b><span className="block truncate text-[14px] text-slate-300">Sau {view.games} ván, {top.length > 1 ? `${top.length} người đồng hạng nhất` : `${top[0]?.name} dẫn đầu`}</span></span>
            <ChevronRight className="shrink-0 text-slate-400" />
          </button>
        )}
        <button type="button" disabled={!isHost} onClick={() => setSetup(true)} className={`${GLASS} shrink-0 px-4 py-3 flex items-center gap-3 text-left`}>
          <span className="flex-1 min-w-0"><b className="block">{main}</b>{more.filter(Boolean).map((t) => <span key={t} className="block text-[14px] text-slate-300">{t}</span>)}</span>
          {isHost && <span className="font-bold text-[#F59E0B]">Chỉnh</span>}
        </button>
      </div>
      {swap && <Sheet title="Đổi game" onClose={() => setSwap(false)}><GamePicker now={view.game || "spy"} onPick={(key) => { if (key !== (view.game || "spy")) ctl.act("GAME", key); setSwap(false); }} /><p className="mt-4 text-[14px] text-slate-300 text-center">Mọi người ở lại phòng, điểm giữ nguyên.{view.players.some((p) => p.bot) ? ` ${GAMES.draw.name} chưa có bot nên bot sẽ rời phòng.` : ""}</p></Sheet>}
      {ranks && (
        <Sheet title="Bảng xếp hạng" onClose={() => setRanks(false)}>
          <p className="text-[14px] text-slate-300 mb-3">Điểm cộng dồn sau {view.games} ván trong phòng này.</p>
          <Ranking view={view} me={me} />
          {isHost && <Btn kind={sure ? "red" : "ghost"} className="w-full mt-4" onClick={() => { if (sure) { ctl.resetScores(); setRanks(false); } else setSure(true); }}>{sure ? "Bấm lần nữa để xóa hết điểm" : "Tính lại từ 0"}</Btn>}
        </Sheet>
      )}
      {setup && (
        <Sheet title="Cài đặt ván" onClose={() => setSetup(false)}>
          <div className="flex flex-col gap-2.5">
            <kit.Form s={s} n={n} set={ctl.settings} hint={hint} setHint={setHint} />
            <Switch id="open-room" label="Phòng công khai" note={s.open ? "Người lạ vào được, kể cả bằng Chơi nhanh" : "Chỉ vào được bằng mã"} on={s.open} onChange={(open) => ctl.settings({ open })} />
            <Btn className="sticky bottom-0" onClick={() => setSetup(false)}>Xong</Btn>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}

function RoleReveal({ view, me, mine, word, clown, ctl }) {
  const inGame = view.players.filter((p) => p.inGame);
  const ready = inGame.filter((p) => p.ready).length;
  if (!mine?.inGame) return <Spectate view={view} me={me} text="Ván đang chạy. Bạn sẽ vào từ ván sau." />;
  return (
    <Screen
      top={<PhaseBar view={view} title="Nhận hồ sơ" sub={`Chủ đề: ${view.topic}`} />}
      foot={<Btn kind="green" disabled={mine.ready} onClick={() => ctl.act("READY")}><Check size={22} />{mine.ready ? `Chờ mọi người (${ready}/${inGame.length})` : "Đã ghi nhớ"}</Btn>}
    >
      {(view.white || view.clown) && <p className="shrink-0 text-center text-[15px] text-slate-200 mt-1">Ván này có <b>{[view.white && WHITE, view.clown && CLOWN].filter(Boolean).join(" và ")}</b>.</p>}
      <div className="flex-1 flex items-center py-2"><SecretCard key={mine.id} word={word} clown={clown} name={mine.name} avatar={mine.avatar} className="h-[min(400px,58vh)]" /></div>
    </Screen>
  );
}

/** Bảng gợi ý: mỗi đợt một trang, mỗi người một ô cố định. Bấm vào ô để xem mọi gợi ý của người đó. */
function Board({ view, me, onOpen }) {
  const [wave, setWave] = useState(view.wave);
  useEffect(() => setWave(view.wave), [view.wave]);
  const active = useRef(null);
  useEffect(() => { active.current?.scrollIntoView({ block: "nearest" }); }, [view.turn, wave]);
  const now = wave === view.wave;
  const ids = now ? view.order : view.clues.filter((c) => c.wave === wave).map((c) => c.id);
  return (
    <section aria-label="Bảng gợi ý" className="shrink-0 max-h-[60%] flex flex-col">
      {view.wave > 1 && (
        <div className="shrink-0 flex gap-1.5 mb-1.5 overflow-x-auto noscroll">
          {Array.from({ length: view.wave }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-pressed={n === wave} onClick={() => setWave(n)} className={`min-h-[36px] px-3 rounded-full text-[14px] font-bold whitespace-nowrap ${n === wave ? "bg-[#DCEBFC] text-[#0B0B0F]" : "bg-slate-800 text-slate-300"}`}>Đợt {n}</button>
          ))}
        </div>
      )}
      <ol className="grid grid-cols-2 gap-1.5 min-h-0 overflow-y-auto noscroll" data-testid="board">
        {ids.map((id, i) => {
          const p = view.players.find((x) => x.id === id);
          const c = view.clues.find((x) => x.wave === wave && x.id === id);
          const on = now && i === view.turn;
          return (
            <li key={id} data-who={id} ref={on ? active : null} aria-current={on || undefined}>
              <button type="button" onClick={() => { Sound.tap(); onOpen(id); }} className={`w-full h-full text-left rounded-xl border-[3px] pl-1 pr-2 py-1 flex items-center gap-1.5 min-h-[56px] active:scale-[.98] transition-transform ${on ? "border-[#F59E0B] bg-slate-800" : c ? "border-transparent bg-[#DCEBFC] text-[#0B0B0F]" : "border-dashed border-slate-700 text-slate-400"}`}>
                <Face i={p?.avatar} dead={p && !p.isAlive} className="w-9 h-9 shrink-0" />
                <span className="min-w-0 leading-tight">
                  <b className="block text-[13px] truncate">{id === me ? "Bạn" : p?.name || "Đã rời"}{p?.bot && <BotTag className="ml-1 align-[1px]" />}</b>
                  <span className="text-[14px] line-clamp-2 break-words">{c ? c.text || "Bỏ lượt" : on ? <span className="blink text-[#F59E0B]">{p && !p.connected ? "Mất mạng…" : "Đang nghĩ…"}</span> : `Lượt ${i + 1}`}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Hồ sơ một người: mọi gợi ý họ từng đưa ra, xếp theo đợt. */
function ClueFile({ view, me, id, onClose }) {
  const p = view.players.find((x) => x.id === id);
  const list = view.clues.filter((c) => c.id === id);
  return (
    <Sheet title={id === me ? "Gợi ý của bạn" : `Gợi ý của ${p?.name || "người đã rời"}`} onClose={onClose}>
      {id !== me && p && <div className="mb-4 -mt-1"><TossRow p={p} onDone={onClose} /></div>}
      <div className="flex gap-4 items-start" data-testid="file">
        <Face i={p?.avatar} dead={p && !p.isAlive} className="w-20 h-20 shrink-0" />
        {list.length ? (
          <ol className="flex-1 min-w-0 space-y-2">
            {list.map((c) => (
              <li key={c.wave} className="rounded-xl bg-[#DCEBFC] text-[#0B0B0F] px-3 py-2">
                <span className="block text-[13px] font-bold text-[#0B4AA8]">Đợt {c.wave}</span>
                <span className="text-[17px] font-semibold break-words">{c.text || "Bỏ lượt"}</span>
              </li>
            ))}
          </ol>
        ) : <p className="flex-1 self-center text-slate-300">Chưa đưa ra gợi ý nào.</p>}
      </div>
      {id !== me && <PlayerActions p={p} />}
    </Sheet>
  );
}

function Discussion({ view, me, mine, word, clown, ctl }) {
  const [sure, setSure] = useState(false);
  const [peek, setPeek] = useState(false);
  const [file, setFile] = useState(null);
  const [clue, setClue] = useState("");
  const [msg, setMsg] = useState("");
  const cur = view.players.find((p) => p.id === view.order[view.turn]);
  const myTurn = cur?.id === me;
  const canAct = mine?.isAlive;
  const spill = !!word && ` ${norm(myTurn ? clue : msg)} `.includes(` ${norm(word)} `);
  useEffect(() => { if (!sure) return undefined; const t = setTimeout(() => setSure(false), 3000); return () => clearTimeout(t); }, [sure]);
  // Sắp hết 60 giây mà đang gõ dở thì gửi luôn câu đó thay vì mất lượt.
  const left = useCountdown(view);
  const rush = myTurn && left != null && left < 0.8 && !!clue.trim() && !spill;
  useEffect(() => { if (rush) { ctl.act("END_TURN", clue); setClue(""); } }, [rush]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen
      top={<PhaseBar view={view} title={!cur ? "Ai đáng ngờ?" : myTurn ? "Tới lượt bạn" : `${cur.name} đang nói`} sub={cur && view.settings.waves > 1 ? `Đợt ${view.waveIn}/${view.settings.waves}, chủ đề ${view.topic}` : `Chủ đề ${view.topic}`} />}
      foot={canAct ? <>
        <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); if (spill) return; if (myTurn && clue.trim()) { ctl.act("END_TURN", clue); setClue(""); } else if (!myTurn && msg.trim()) { ctl.act("CHAT", msg); setMsg(""); } }}>
          {spill && <p className="text-[14px] font-semibold text-[#FF8A8A]">Câu này lộ thẳng từ khóa, hãy nói vòng hơn.</p>}
          {myTurn ? (
            <div className="flex gap-3">
              <input id="clue" value={clue} maxLength={60} onChange={(e) => setClue(e.target.value)} placeholder="Gợi ý về từ của bạn" aria-label="Gợi ý của bạn" autoComplete="off" className={`${FIELD} !h-[52px] !border-[#F59E0B] flex-1 min-w-0`} />
              <Btn type="submit" disabled={!clue.trim() || spill}>Lên bảng</Btn>
            </div>
          ) : (
            <div className="flex gap-2">
              <input id="chat" value={msg} maxLength={160} onChange={(e) => setMsg(e.target.value)} placeholder="Nhắn với cả bàn" aria-label="Tin nhắn" autoComplete="off" className={`${FIELD} flex-1 min-w-0`} />
              <button type="submit" aria-label="Gửi tin nhắn" disabled={!msg.trim() || spill} className="w-12 h-12 shrink-0 rounded-xl bg-[#0A56C2] grid place-items-center disabled:opacity-40 active:scale-95 transition-transform"><Send size={20} /></button>
            </div>
          )}
        </form>
        <div className="flex items-center justify-between gap-3 text-[15px] font-bold">
          <button type="button" onClick={() => setPeek(true)} className="min-h-[44px] px-1 inline-flex items-center gap-1.5 whitespace-nowrap text-slate-200"><Eye size={18} className="max-[340px]:hidden" />Xem lại từ</button>
          {cur ? (
            <button type="button" onClick={() => { Sound.tap(); if (sure) ctl.act("EMERGENCY"); else { setSure(true); buzz(30); } }} className="min-h-[44px] px-1 inline-flex items-center gap-1.5 whitespace-nowrap text-[#FF8A8A]"><Siren size={18} className="max-[340px]:hidden" />{sure ? "Bấm lần nữa" : "Bỏ phiếu khẩn cấp"}</button>
          ) : <Btn kind="red" className="flex-1" onClick={() => ctl.act("EMERGENCY")}><Siren size={20} />Bỏ phiếu</Btn>}
        </div>
      </> : view.ghost ? <GhostForm word={word} ctl={ctl} /> : <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold`}>{mine?.inGame ? "Bạn đã bị loại, hãy giữ bí mật" : "Bạn sẽ vào từ ván sau"}</div>}
    >
      <Board view={view} me={me} onOpen={setFile} />
      <Chat view={view} me={me} onEmote={cur && !myTurn && canAct ? (k) => ctl.act("EMOTE", k) : null} />
      {file && <ClueFile view={view} me={me} id={file} onClose={() => setFile(null)} />}
      {peek && <div className="absolute inset-0 z-40 bg-black/80 flex flex-col items-center justify-center p-6 gap-6">
        <SecretCard word={word} clown={clown} name={mine.name} avatar={mine.avatar} className="h-[min(380px,60vh)]" />
        <Btn kind="ghost" className="w-full max-w-[290px]" onClick={() => setPeek(false)}>Đóng</Btn>
      </div>}
    </Screen>
  );
}

function Voting({ view, mine, word, ctl }) {
  const [pick, setPick] = useState(null);
  const [sent, setSent] = useState(undefined);
  const round = view.candidates?.join() || "";
  useEffect(() => { setPick(null); setSent(undefined); }, [round, mine?.id]);
  const alive = view.players.filter((p) => p.inGame && p.isAlive);
  const can = mine?.inGame && mine.isAlive;
  const list = view.candidates ? alive.filter((p) => view.candidates.includes(p.id)) : alive;
  const done = alive.filter((p) => p.voted).length;
  const many = list.length > 8;
  const said = (id) => view.clues.filter((c) => c.round === view.round && c.id === id);
  const [file, setFile] = useState(null);
  const locked = sent !== undefined && sent === pick;
  const name = (id) => view.players.find((p) => p.id === id)?.name;
  const send = () => { ctl.act("VOTE", pick); setSent(pick); buzz(30); };
  return (
    <Screen
      top={<PhaseBar view={view} title={view.candidates ? "Bầu lại vì hòa phiếu" : "Ai là kẻ gian?"} sub={`${done}/${alive.length} người đã bỏ phiếu`} />}
            foot={can ? <Btn kind="red" disabled={locked || !pick} onClick={send}>
        {locked ? <><Check size={22} />Đã bầu {name(sent)}</> : pick ? `Loại ${name(pick)}` : "Chọn người đáng ngờ"}
      </Btn> : view.ghost ? <><Chat view={view} me={mine.id} only className="h-[150px]" /><GhostForm word={word} ctl={ctl} /></> : <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold`}>Chỉ người còn sống được bỏ phiếu</div>}
    >
      <div className={many ? "space-y-1" : "space-y-2"}>
        {list.filter((p) => p.id !== mine?.id || p.votes > 0 || view.candidates).map((p) => {
          const self = p.id === mine?.id;
          const on = pick === p.id;
          return (
            <div key={p.id} className={`rounded-2xl border-[3px] flex items-stretch ${on ? "bg-[#EF4444] border-white" : "bg-slate-900/75 border-white/10"} ${self ? "opacity-70" : ""}`}>
              <button type="button" aria-label={`Xem mọi gợi ý của ${self ? "bạn" : p.name}`} onClick={() => { Sound.tap(); setFile(p.id); }} className="relative shrink-0 pl-1.5 pr-1 grid place-items-center active:scale-95 transition-transform">
                <Face i={p.avatar} className={many ? "w-10 h-10" : "w-12 h-12"} />
                <span className="absolute bottom-0.5 right-0 w-5 h-5 rounded-full bg-[#F59E0B] text-[#0B0B0F] grid place-items-center"><Search size={12} strokeWidth={3} /></span>
              </button>
              <button type="button" disabled={!can || self} aria-pressed={on} onClick={() => { Sound.tap(); setPick(p.id); }} className={`flex-1 min-w-0 px-2 flex items-center gap-2 text-left ${many ? "min-h-[44px]" : "py-1.5 min-h-[58px]"}`}>
                <span className="flex-1 min-w-0"><b className={`block truncate ${many ? "text-[14px] leading-tight" : ""}`}>{self ? "Bạn" : p.name}{p.bot && <BotTag className="ml-1.5 align-[2px]" />}</b>
                  {many ? <span className={`block truncate text-[13px] leading-snug ${on ? "text-white" : "text-slate-300"}`}>{said(p.id).map((c) => c.text || "Bỏ lượt").join(" / ") || "Chưa gợi ý"}</span>
                    : said(p.id).length ? said(p.id).map((c) => <span key={c.wave} className={`block truncate text-[14px] leading-snug ${on ? "text-white" : "text-slate-300"}`}>{c.text || "Bỏ lượt"}</span>)
                      : <span className="block text-[14px] text-slate-400">Chưa gợi ý</span>}
                </span>
                <span key={p.votes} data-testid="count" aria-label={`${p.votes} phiếu`} className={`pop shrink-0 min-w-[34px] h-[34px] px-1.5 rounded-full grid place-items-center text-lg font-extrabold tabular-nums ${p.votes ? "bg-white text-[#D61F1F]" : "bg-slate-800 text-slate-500"}`}>{p.votes}</span>
              </button>
            </div>
          );
        })}
      </div>
      {locked && <p className="text-center text-slate-300 mt-3">Bạn có thể đổi phiếu tới khi hết giờ.</p>}
      {file && <ClueFile view={view} me={mine?.id} id={file} onClose={() => setFile(null)} />}
    </Screen>
  );
}

function Resolution({ view }) {
  const { outId, why, rows } = view.reso;
  const by = (id) => view.players.find((p) => p.id === id);
  const out = by(outId);
  return (
    <Screen top={<PhaseBar view={view} title="Kết quả" sub={`Vòng ${view.round}`} />} center>
      {out ? (
        <div className="text-center">
          <div className="relative w-52 mx-auto sticker rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] p-3">
            <Face i={out.avatar} dead className="w-32 h-32 mx-auto" /><div className="comic text-4xl truncate" data-testid="out">{out.name}</div>
            <div className="stamp absolute inset-x-[-14px] top-[34%] comic text-[44px] text-[#D61F1F] border-[6px] border-[#D61F1F] rounded-xl bg-[#DCEBFC]/80">Bị loại</div>
          </div>
          <div className="late mt-4 text-lg">Hóa ra là <RoleTag role={out.role} />{out.role === "white" && <span className="block text-base text-slate-200 mt-1">Được đoán từ khóa một lần.</span>}{out.role === "clown" && <span className="block text-base text-slate-200 mt-1">Cả bàn mắc bẫy rồi!</span>}</div>
        </div>
      ) : (
        <div className="text-center rise"><p className="comic title text-[46px]">Không ai bị loại</p><p className="text-slate-200">{why === "tie" ? "Bầu lại vẫn hòa phiếu." : "Không có phiếu hợp lệ nào."} Quay lại thảo luận.</p></div>
      )}
        <ul className="mt-6 space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className={`${GLASS} px-3 py-2 flex items-center gap-2 text-[14px]`}>
              <b className="w-24 truncate">{by(r.id)?.name}</b><b className="text-[#FF8A8A] tabular-nums whitespace-nowrap">{r.voters.length} phiếu</b><span className="flex-1 truncate text-right text-slate-300">{r.voters.map((v) => by(v)?.name).join(", ")}</span>
            </li>
          ))}
        </ul>
    </Screen>
  );
}

function Comeback({ view, me, ctl }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const mineTurn = !sent && view.guessers.includes(me);
  const bad = view.players.filter((p) => p.inGame && p.role === view.asker);
  const submit = (e) => { e.preventDefault(); if (!text.trim()) return; setSent(true); ctl.act("GUESS", text); };
  return (
    <Screen top={<PhaseBar view={view} title={view.asker === "white" ? `${WHITE} đoán từ` : "Cơ hội lật kèo"} sub={`Chủ đề: ${view.topic}`} />} center>
      <div className="text-center">
        <div className="flex justify-center">{bad.map((p) => <div key={p.id}><Face i={p.avatar} className="w-28 h-28" /><b>{p.name}</b></div>)}</div>
        <p className="mt-3 text-lg text-slate-100">{mineTurn ? "Từ khóa của Người Trung Thực là gì?" : sent ? "Đã gửi câu trả lời. Chờ kết quả…" : `${ROLE_NAME[view.asker]} đang đoán từ khóa của Người Trung Thực.`}</p>
        {mineTurn && (
          <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
            <input id="guess" autoFocus value={text} maxLength={40} onChange={(e) => setText(e.target.value)} placeholder="Chỉ được đoán một lần" aria-label="Từ khóa bạn đoán" autoComplete="off" className={`${FIELD} !h-14 text-center !text-xl font-bold`} />
            <Btn kind="red" type="submit" disabled={!text.trim()} onClick={() => {}}>Chốt đáp án</Btn>
          </form>
        )}
      </div>
    </Screen>
  );
}

function EndGame({ view, me, isHost, tierUp, ctl, apiKey, setApiKey, onLeave }) {
  const { winner, how, honest, cheat, guesses } = view.end;
  const [back, setBack] = useState(false);
  const hat = view.players.find((p) => p.role === "white");
  const reason = winner === "clown" ? "Lừa được cả bàn bầu loại mình." : winner === "white"
    ? { outnumber: "Không có từ khóa mà vẫn trụ tới cuối ván.", comeback: "Bị loại nhưng đoán trúng từ khóa." }[how]
    : { outnumber: `Số Kẻ Gian Lận đã ngang bằng phe Trung Thực.${hat?.won ? ` ${WHITE} còn sống nên thắng chung.` : ""}`, comeback: "Bị lộ tẩy nhưng đoán trúng từ khóa.", caught: hat ? `Mọi Kẻ Gian Lận và ${WHITE} đã bị lật mặt.` : "Mọi Kẻ Gian Lận đã bị lật mặt." }[how];
  return (<>
    <Confetti />
    <Screen
      top={<TopBar title="Tổng kết" onBack={onLeave} />}
      foot={isHost ? <>
        {(ctl.keyError || view.error) && <Alert onClose={() => ctl.clearError()}>{ctl.keyError || view.error}</Alert>}
        {view.needKey && <OwnKey value={apiKey} onChange={setApiKey} />}
        <div className="flex gap-3"><Btn kind="ghost" onClick={() => ctl.toLobby()}>Phòng chờ</Btn><Btn className="flex-1" disabled={view.busy} onClick={() => ctl.start()}><Sparkles size={22} />AI Tạo Ván Mới</Btn></div>
      </> : <>
        {view.error && <Alert>{view.error}</Alert>}
        <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold text-slate-200`}>Chờ chủ phòng mở ván mới…</div>
      </>}
    >
      <div className={`sticker rounded-3xl mx-1 mt-1 px-4 pt-3 pb-4 shrink-0 text-center ${ROLE_LOOK[winner]}`}>
        <div className="flex justify-center -mb-1">{view.players.filter((p) => p.won).slice(0, 5).map((p) => <Face key={p.id} i={p.avatar} className="w-16 h-16 -mx-1" />)}</div>
        <h2 className="comic text-[clamp(24px,7.5vw,34px)]" data-testid="winner">{ROLE_NAME[winner]} thắng!</h2><p className="font-semibold">{reason}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-5 shrink-0">
        {[["Từ của Trung Thực", honest, "#34D399"], ["Từ của Gian Lận", cheat, "#FF8A8A"]].map(([l, w, c]) => (
          <div key={l} className={`${GLASS} p-2.5 text-center min-w-0`}><div className="text-[13px] font-semibold text-slate-300">{l}</div><div className="comic text-[26px] break-words" style={{ color: c }}>{w}</div></div>
        ))}
      </div>
      {guesses.length > 0 && <p className="text-center text-[14px] text-slate-300 mt-2 shrink-0">Đã đoán: {guesses.map((g) => `${view.players.find((p) => p.id === g.id)?.name || "Đã rời"} "${g.text}"`).join(", ")}</p>}
      {tierUp && <TierUp name={tierUp} />}
      <TitleList view={view} me={me} titles={view.end.titles} names={TITLES} />
      <ReplayButton view={view} onOpen={() => setBack(true)} />
      <h3 className="font-bold mt-4 mb-2 shrink-0">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3>
      <Ranking tap view={view} me={me} />
    </Screen>
    {back && <Replay view={view} onClose={() => setBack(false)} />}
  </>);
}

/* ───────────────────────── Quản trị ─────────────────────────
 * Giao diện chỉ để tiện dùng: máy chủ tự kiểm quyền ở từng lệnh, nên sửa trang này cũng không có thêm quyền gì.
 */

const when = (t) => new Date(t).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const lockText = (t) => (t > 8e15 ? "Đang bị khóa vĩnh viễn" : `Đang bị khóa tới ${when(t)}`);
const LOG_KINDS = { register: "Tạo tài khoản", report: "Báo cáo", admin: "Xử lý", coins: "Tặng, trừ xu", admin_login: "Quản trị đăng nhập", block: "Chặn thử nhiều lần", password: "Đổi mật khẩu", reset: "Quên mật khẩu", delete: "Tự xóa tài khoản", error: "Lỗi máy chủ" };
const PUNISH = [["photo", "Xóa ảnh"], ["name", "Đổi tên"], ["points", "Xóa điểm"], ["ban", "Khóa 1 ngày", 1], ["ban", "Khóa 7 ngày", 7], ["ban", "Khóa vĩnh viễn", 0]];

/** Tải danh sách theo trang. */
function usePages(path) {
  const [state, set] = useState({ rows: null, more: false, error: "" });
  const now = useRef(path);
  now.current = path;
  const load = async (from) => {
    try {
      const d = await Cloud.call("GET", `${path}${from ? `${path.includes("?") ? "&" : "?"}before=${from}` : ""}`);
      if (now.current === path) set((s) => ({ ...d, rows: from ? [...(s.rows || []), ...d.rows] : d.rows, more: d.rows.length >= 20, error: "" }));
    } catch (e) { if (now.current === path) set((s) => ({ ...s, rows: s.rows || [], error: e.message })); }
  };
  useEffect(() => { set({ rows: null, more: false, error: "" }); const t = setTimeout(() => load(0), 200); return () => clearTimeout(t); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, load };
}
/** Các nút xử lý. Mỗi nút phải bấm hai lần, vì có việc không lấy lại được. */
function Punish({ target, locked, onDone }) {
  const [sure, setSure] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (action, label, days) => {
    if (sure !== label) { setSure(label); return; }
    setBusy(true); setError("");
    try { onDone((await Cloud.call("POST", "/admin/act", { ...target, action, days })).result); } catch (e) { setError(e.message); }
    setBusy(false); setSure("");
  };
  const list = locked ? [["unban", "Mở khóa"], ...PUNISH.slice(0, 3)] : PUNISH;
  return (
    <div className="mt-2">
      <div className="grid grid-cols-3 gap-1.5">
        {list.map(([a, label, days]) => <button key={label} type="button" disabled={busy} onClick={() => run(a, label, days)} className={`min-h-[44px] rounded-xl px-1 text-[13px] font-bold leading-tight ${sure === label ? "bg-[#EF4444] text-white" : "bg-slate-800 text-slate-100"}`}>{sure === label ? "Bấm lần nữa" : label}</button>)}
      </div>
      {error && <p className="text-[13px] font-semibold text-[#FF8A8A] mt-1" role="alert">{error}</p>}
    </div>
  );
}
const day = (t) => (t ? new Date(t).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "chưa có");
/** Tạo mã đặt lại mật khẩu, kèm lời nhắn soạn sẵn. target: { id } của yêu cầu hoặc { uid } của người chơi. Mã chỉ hiện một lần. */
function ResetCode({ target, label, children }) {
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const run = async () => {
    setBusy(true); setError(""); setCopied(false);
    try { setMade(await Cloud.call("POST", "/admin/reset", target)); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const text = made && `Chào ${made.name}, mã đặt lại mật khẩu Kẻ Gian Lận cho tài khoản ${made.user} là:\n${made.code}\nMở ${window.location.origin}, vào Cài đặt, Tài khoản, Đăng nhập, Quên mật khẩu, bấm Đã có mã (nếu thấy nút này), rồi nhập mã và mật khẩu mới.\nMã dùng một lần, hết hạn lúc ${when(made.until)}. Đừng gửi mã này cho ai khác.`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setError("Máy này không cho chép tự động. Hãy bấm giữ vào lời nhắn để chép."); } };
  return (
    <div className="mt-2">
      {made ? <>
        <p className="rounded-xl bg-[#060A12] px-3 py-2 text-[14px] whitespace-pre-line break-words select-text" data-testid="reset-text">{text}</p>
        <button type="button" onClick={copy} className="mt-2 w-full min-h-[44px] rounded-xl bg-[#DCEBFC] text-[#0B0B0F] font-bold flex items-center justify-center gap-2">{copied ? <Check size={18} /> : <Copy size={18} />}{copied ? "Đã chép" : "Chép lời nhắn"}</button>
      </> : (
        <div className="flex gap-2">
          {children}
          <button type="button" disabled={busy} onClick={run} className="flex-1 min-h-[44px] rounded-xl bg-[#DCEBFC] text-[#0B0B0F] font-bold">{label}</button>
        </div>
      )}
      {error && <p className="text-[13px] font-semibold text-[#FF8A8A] mt-1" role="alert">{error}</p>}
    </div>
  );
}
const CARD = "rounded-2xl bg-slate-900 border border-white/10 p-3";
function FlagCard({ f, onDone }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const gone = !f.uid ? "Khách, không có tài khoản" : !f.user ? "Tài khoản đã xóa" : "";
  const skip = async () => { try { onDone((await Cloud.call("POST", "/admin/act", { flag: f.id, action: "dismiss" })).result); } catch (e) { setError(e.message); } };
  return (
    <li className={CARD} data-testid="flag">
      <div className="flex gap-3">
        <Face i={f.photo || f.face || f.avatar || 0} className="w-16 h-16 shrink-0" />
        <div className="flex-1 min-w-0 leading-snug">
          <b className="block text-[#F59E0B]">{(REPORT_REASONS.find((x) => x[0] === f.reason) || ["", f.reason])[1]}</b>
          <b className="block truncate">{f.name}</b>
          <span className="block text-[13px] text-slate-300 truncate">{gone || `${f.user}${f.total > 1 ? `, bị báo ${f.total} lần` : ""}`}</span>
          <span className="block text-[13px] text-slate-400">{when(f.at)}, {f.by_user ? `${f.by_user} báo` : "khách báo"}</span>
        </div>
      </div>
      {f.note && <p className="mt-2 text-[14px] break-words">Ghi chú: {f.note}</p>}
      {f.lines.length > 0 && <ul className="mt-2 rounded-xl bg-[#060A12] px-3 py-2 text-[14px] space-y-0.5 break-words select-text">{f.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {f.banned > Date.now() && <p className="mt-2 text-[13px] font-semibold text-[#FF8A8A]">{lockText(f.banned)}</p>}
      {error && <p className="text-[13px] font-semibold text-[#FF8A8A] mt-1" role="alert">{error}</p>}
      {f.done ? <p className="mt-2 text-[14px] font-semibold text-[#34D399]">{f.result}, {f.closed_by} xử lý {when(f.closed_at)}</p> : <>
        <div className="flex gap-2 mt-2">
          <button type="button" onClick={skip} className="flex-1 min-h-[44px] rounded-xl bg-slate-800 font-bold">Bỏ qua</button>
          {!gone && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex-1 min-h-[44px] rounded-xl bg-[#DCEBFC] text-[#0B0B0F] font-bold">Xử lý</button>}
        </div>
        {open && <Punish target={{ flag: f.id }} locked={f.banned > Date.now()} onDone={onDone} />}
      </>}
    </li>
  );
}
function AdminFlags() {
  const [done, setDone] = useState("0");
  const list = usePages(`/admin/flags?done=${done}`);
  return <>
    <Segment label="Trạng thái" value={done} options={[["0", `Chờ xử lý${list.open ? ` (${list.open})` : ""}`], ["1", "Đã xong"]]} onChange={setDone} />
    <Pages list={list} empty={done === "0" ? "Không có báo cáo nào đang chờ." : "Chưa xử lý báo cáo nào."}>{(f) => <FlagCard key={f.id} f={f} onDone={() => list.load(0)} />}</Pages>
  </>;
}
function ResetCard({ r, onDone }) {
  const [error, setError] = useState("");
  const phone = r.contact.replace(/[\s.\-()]/g, "").replace(/^\+?84(?=\d{9}$)/, "0");
  const skip = async () => { try { await Cloud.call("POST", "/admin/reset", { id: r.id, drop: true }); onDone(); } catch (e) { setError(e.message); } };
  return (
    <li className={CARD} data-testid="reset">
      <div className="flex gap-3">
        <Face i={r.photo || r.avatar} className="w-14 h-14 shrink-0" />
        <div className="flex-1 min-w-0 leading-snug">
          <b className="block truncate">{r.name}</b>
          <span className="block text-[13px] text-slate-300 truncate">{r.user}</span>
          <span className="block text-[13px] text-slate-400">Gửi lúc {when(r.at)}</span>
        </div>
      </div>
      {r.contact && <p className="mt-2 break-words select-text">Liên lạc: <b>{r.contact}</b>{/^0\d{9}$/.test(phone) && <a href={`https://zalo.me/${phone}`} target="_blank" rel="noopener noreferrer" className="ml-3 inline-flex min-h-[44px] items-center font-bold text-[#BBD9FA]">Mở Zalo</a>}</p>}
      {r.proven ? <p className="mt-2 text-[14px] font-semibold text-[#34D399]">Đúng chủ: gửi từ máy đang đăng nhập tài khoản này.</p> : (
        <div className="mt-2 rounded-xl bg-[#060A12] px-3 py-2 text-[14px]">
          <b className="block">Hỏi lại trước khi gửi mã</b>
          <span className="block">Tạo ngày: {day(r.made)}</span>
          <span className="block">Chơi gần nhất: {day(r.last_game)}, tổng {r.games} ván</span>
          <span className="block break-words">Bạn bè: {r.pals.length ? r.pals.join(", ") : "chưa có"}</span>
        </div>
      )}
      {r.total > 1 && <p className="mt-2 text-[14px] font-semibold text-[#FF8A8A]">Có {r.total} yêu cầu cho tài khoản này, cách liên lạc khác nhau. Hãy hỏi kỹ.</p>}
      {r.banned > Date.now() && <p className="mt-2 text-[13px] font-semibold text-[#FF8A8A]">{lockText(r.banned)}</p>}
      {r.until > 0 && <p className="mt-2 text-[14px] font-semibold text-[#34D399]">Đã tạo mã, hết hạn {when(r.until)}</p>}
      <ResetCode target={{ id: r.id }} label={r.until ? "Tạo mã khác" : "Tạo mã"}><button type="button" onClick={skip} className="flex-1 min-h-[44px] rounded-xl bg-slate-800 font-bold">Bỏ qua</button></ResetCode>
      {error && <p className="text-[13px] font-semibold text-[#FF8A8A] mt-1" role="alert">{error}</p>}
    </li>
  );
}
function AdminResets() {
  const list = usePages("/admin/resets");
  return <Pages list={list} empty="Không có ai xin đặt lại mật khẩu.">{(r) => <ResetCard key={r.id} r={r} onDone={() => list.load(0)} />}</Pages>;
}
const xu = (n) => `${Math.abs(n).toLocaleString("vi-VN")} xu`;
/** Tặng hoặc trừ xu: gõ số, xem lại câu xác nhận, rồi mới gửi. Vừa xong thì hoàn tác được. */
function GiveCoins({ u, onDone }) {
  const [text, setText] = useState("");
  const [ask, setAsk] = useState(0); // số xu đang chờ xác nhận, âm là trừ
  const [last, setLast] = useState(null); // lần vừa xong: { n, coins, undo }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const asked = useRef(0);
  const key = useRef(""); // giữ nguyên tới khi máy chủ trả lời xong, để mạng chập chờn mà bấm lại cũng không cộng hai lần
  const n = Number(text);
  const pick = (sign) => { setError(""); setLast(null); asked.current = Date.now(); setAsk(sign * n); };
  const send = async (amount, undo) => {
    if (busy || (!undo && Date.now() - asked.current < 400)) return; // chạm đúp vào nút Tặng không được lọt sang nút xác nhận
    setBusy(true); setError("");
    key.current = key.current || crypto.randomUUID();
    try {
      const r = await Cloud.call("POST", "/admin/coins", { id: key.current, uid: u.id, n: amount });
      key.current = "";
      setLast({ ...r, undo }); setAsk(0); setText("");
      onDone();
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  return (
    <div className="mt-3 mb-3 rounded-xl bg-[#060A12] p-3" data-testid="give-coins">
      <p className="flex items-center gap-2 font-bold mb-2"><Coin size={22} />Đang có {xu(u.coins)}</p>
      {ask ? <>
        <p className="mb-2 text-[15px] break-words" data-testid="coins-ask">{ask > 0 ? "Tặng" : "Trừ"} <b className="text-[#F59E0B]">{xu(ask)}</b> {ask > 0 ? "cho" : "của"} {u.name}. Sau đó {ask > 0 ? "có" : "còn"} {xu(Math.max(0, u.coins + ask))}.</p>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => { setAsk(0); setError(""); }} className="flex-1 min-h-[44px] rounded-xl bg-slate-800 font-bold">Sửa lại</button>
          <button type="button" disabled={busy} onClick={() => send(ask)} className={`flex-1 min-h-[44px] rounded-xl font-bold ${ask > 0 ? "bg-[#DCEBFC] text-[#0B0B0F]" : "bg-[#EF4444] text-white"}`}>Xác nhận</button>
        </div>
      </> : (
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="Số xu" aria-label="Số xu" className={`${FIELD} !h-11 flex-1 min-w-0`} />
          <button type="button" disabled={!n || busy} onClick={() => pick(-1)} className="min-h-[44px] px-4 rounded-xl bg-slate-800 font-bold disabled:opacity-50">Trừ</button>
          <button type="button" disabled={!n || busy} onClick={() => pick(1)} className="min-h-[44px] px-4 rounded-xl bg-[#DCEBFC] text-[#0B0B0F] font-bold disabled:opacity-50">Tặng</button>
        </div>
      )}
      {last && !ask && <p className="mt-2 flex items-center gap-3 text-[14px] font-semibold text-[#34D399]" role="status"><span className="flex-1">{last.undo ? "Đã hoàn tác" : last.n > 0 ? "Đã tặng" : "Đã trừ"} {xu(last.n)}, hiện có {xu(last.coins)}.</span>{!last.undo && <button type="button" disabled={busy} onClick={() => send(-last.n, true)} className="min-h-[44px] px-2 font-bold text-[#BBD9FA] underline">Hoàn tác</button>}</p>}
      {error && <p className="text-[13px] font-semibold text-[#FF8A8A] mt-1" role="alert">{error}</p>}
    </div>
  );
}
function AdminUsers() {
  const [q, setQ] = useState("");
  const [locked, setLocked] = useState(false);
  const [open, setOpen] = useState("");
  const list = usePages(`/admin/users?q=${encodeURIComponent(q.trim())}${locked ? "&locked=1" : ""}`);
  return <>
    <input id="find-user" value={q} maxLength={20} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên hoặc tên đăng nhập" aria-label="Tìm người chơi" autoCapitalize="none" autoComplete="off" className={FIELD} />
    <Switch id="locked" label="Chỉ hiện tài khoản bị khóa" on={locked} onChange={setLocked} />
    <Pages list={{ ...list, more: false }} empty="Không tìm thấy ai.">{(u) => (
      <li key={u.id} className={CARD} data-testid="user-row">
        <button type="button" aria-expanded={open === u.id} onClick={() => setOpen(open === u.id ? "" : u.id)} className="w-full flex items-center gap-3 text-left">
          <Face i={u.photo || u.avatar} className="w-12 h-12 shrink-0" />
          <span className="flex-1 min-w-0 leading-snug"><b className="block truncate">{u.name}</b><span className="block text-[13px] text-slate-300 truncate">{u.user}, {u.points} điểm, {u.games} ván</span>{u.banned > Date.now() && <span className="block text-[13px] font-semibold text-[#FF8A8A]">{lockText(u.banned)}</span>}</span>
          {!!u.admin && <ShieldCheck size={20} className="shrink-0 text-[#F59E0B]" aria-label="Quản trị viên" />}
          <ChevronRight className={`shrink-0 text-slate-400 ${open === u.id ? "rotate-90" : ""}`} />
        </button>
        {open === u.id && <GiveCoins u={u} onDone={() => list.load(0)} />}
        {open === u.id && !u.admin && <><Punish target={{ uid: u.id }} locked={u.banned > Date.now()} onDone={() => list.load(0)} /><ResetCode target={{ uid: u.id }} label="Tạo mã đặt lại mật khẩu" /></>}
      </li>
    )}</Pages>
  </>;
}
function AdminLogs() {
  const [kind, setKind] = useState("");
  const list = usePages(`/admin/logs?kind=${kind}`);
  return <>
    <select id="log-kind" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại nhật ký" className={FIELD}>
      <option value="">Tất cả</option>{Object.entries(LOG_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
    <Pages list={list} empty="Chưa có gì.">{(l) => (
      <li key={l.id} className="border-b border-white/10 py-2 leading-snug" data-testid="log">
        <div className="flex justify-between gap-3"><b className="text-[15px]">{LOG_KINDS[l.kind] || l.kind}</b><span className="text-[13px] text-slate-400 whitespace-nowrap">{when(l.at)}</span></div>
        <p className="text-[14px] text-slate-300 break-words">{[l.who, l.target, l.detail].filter(Boolean).join(" · ")}</p>
      </li>
    )}</Pages>
  </>;
}
const usd = (n) => `${n.toLocaleString("vi-VN", { maximumFractionDigits: n < 0.1 ? 4 : 2 })} đô la`;
/** Claude: đang chạy hay không, hôm nay tốn bao nhiêu, chọn loại, mức tiêu, bấm thử. Khóa chỉ đặt được trên Cloudflare, ở đây không xem được. */
function AdminAi() {
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [tried, setTried] = useState(null); // { text } hoặc { error } của lần bấm thử
  const call = async (what, method, path, body) => {
    if (busy) return;
    setBusy(what); setError("");
    try { const r = await Cloud.call(method, path, body); setAi(r); if (what === "try") setTried(r); } catch (e) { setError(e.message); }
    setBusy("");
  };
  useEffect(() => { call("load", "GET", "/admin/ai"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (body) => { setTried(null); call("set", "POST", "/admin/ai", body); };
  if (!ai) return error ? <p className="text-center font-semibold text-[#FF8A8A] py-3" role="alert">{error}</p> : <Loader2 className="animate-spin mx-auto my-6 text-[#F59E0B]" aria-label="Đang tải" />;
  const now = !ai.key ? ["Chưa có khóa Claude", "Game đang dùng AI miễn phí của Cloudflare. Muốn dùng Claude thì thêm Secret tên ANTHROPIC_API_KEY trong Cloudflare."]
    : !ai.on ? ["Claude đang tắt", "Game đang dùng AI miễn phí của Cloudflare."]
    : ai.last?.why ? ["Lần gọi Claude gần nhất bị lỗi", `${ai.last.why} Trong lúc đó game tự dùng AI miễn phí của Cloudflare.`]
    : ["Claude đang bật", ai.last ? `Lần gọi gần nhất lúc ${when(ai.last.at)}, chạy tốt.` : "Chưa gọi lần nào. Bấm Thử Claude để kiểm tra."];
  const good = ai.key && ai.on && !ai.last?.why;
  return (
    <div className="flex flex-col gap-4" data-testid="admin-ai">
      <div className={CARD}>
        <b className={`block text-lg ${good ? "text-[#34D399]" : "text-[#F59E0B]"}`} data-testid="ai-now">{now[0]}</b>
        <p className="text-[14px] text-slate-300 break-words">{now[1]}</p>
        {ai.key && <p className="mt-2 text-[15px]" data-testid="ai-used">Hôm nay đã dùng <b>{usd(ai.used)}</b> trên {usd(ai.limit)}</p>}
      </div>
      {ai.key && <>
        <Switch id="ai-on" label="Dùng Claude" note="Tắt thì game dùng AI miễn phí của Cloudflare" on={ai.on} onChange={(on) => set({ on })} />
        <div><b className="block mb-2">Loại Claude</b><Segment label="Loại Claude" value={ai.model} options={ai.models} onChange={(model) => set({ model })} />
          <p className="mt-2 text-[13px] text-slate-300">Haiku rẻ nhất. Sonnet đắt hơn khoảng 20 lần, Opus khoảng 40 lần.</p></div>
        <div><b className="block mb-2">Tiêu tối đa mỗi ngày (đô la)</b><Segment label="Tiêu tối đa mỗi ngày" value={ai.limit} options={ai.limits.map((n) => [n, n.toLocaleString("vi-VN")])} onChange={(limit) => set({ limit })} />
          <p className="mt-2 text-[13px] text-slate-300">Hết mức này thì game dùng AI miễn phí tới 7 giờ sáng hôm sau.</p></div>
        <Btn kind="ghost" disabled={!!busy} onClick={() => { setTried(null); call("try", "POST", "/admin/ai/try", {}); }}>{busy === "try" ? <Loader2 className="animate-spin" aria-label="Đang thử" /> : "Thử Claude"}</Btn>
      </>}
      {tried && <p role="status" className={`text-[15px] font-semibold break-words ${tried.error ? "text-[#FF8A8A]" : "text-[#34D399]"}`}>{tried.error || `Claude trả lời: ${tried.text}`}</p>}
      {error && <p className="font-semibold text-[#FF8A8A]" role="alert">{error}</p>}
    </div>
  );
}
function Pages({ list, empty, children }) {
  return (
    <>
      {list.error && <p className="text-center font-semibold text-[#FF8A8A] py-3" role="alert">{list.error}</p>}
      {list.rows === null ? <Loader2 className="animate-spin mx-auto my-6 text-[#F59E0B]" aria-label="Đang tải" /> : list.rows.length ? <ul className="space-y-2">{list.rows.map(children)}</ul> : !list.error && <p className="text-center text-slate-300 py-6">{empty}</p>}
      {list.more && <Btn kind="ghost" onClick={() => list.load(list.rows[list.rows.length - 1].id)}>Xem thêm</Btn>}
    </>
  );
}
function Admin({ onClose }) {
  const [tab, setTab] = useState("flags");
  return (
    <div className="absolute inset-0 z-40 bg-[#090D16]" role="dialog" aria-label="Quản trị">
      <Screen top={<TopBar title="Quản trị" onBack={onClose} />}>
        <div className="flex flex-col gap-3 pb-4">
          <Segment label="Mục" value={tab} options={[["flags", "Báo cáo"], ["resets", "Mật khẩu"], ["users", "Người chơi"], ["ai", "AI"], ["logs", "Nhật ký"]]} onChange={setTab} />
          {tab === "flags" ? <AdminFlags /> : tab === "resets" ? <AdminResets /> : tab === "users" ? <AdminUsers /> : tab === "ai" ? <AdminAi /> : <AdminLogs />}
        </div>
      </Screen>
    </div>
  );
}

/** Bảng xếp hạng chung, lấy từ máy chủ. */
function Hall({ onAccount, onClose }) {
  const [by, setBy] = useState("points");
  const [span, setSpan] = useState("week"); // week: từ thứ Hai tuần này | all: mọi lúc
  const [top, setTop] = useState(null); // bảng chung từ máy chủ
  const [fail, setFail] = useState("");
  useEffect(() => {
    let live = true;
    setFail("");
    Cloud.call("GET", `/top?by=${by}${span === "week" ? "&in=week" : ""}`).then((t) => { if (live) setTop({ ...t, by, span }); }, (e) => { if (live) setFail(e.message); });
    return () => { live = false; };
  }, [by, span]);
  const me = myPid();
  const self = readProfile();
  const user = accountMode() === "user";
  const mine = (top?.me || own.get("stats", null)) || { games: 0, wins: 0, points: 0 };
  const tier = tierOf(mine.points);
  const next = TIERS[tier + 1];
  const loaded = top?.by === by && top.span === span;
  const week = span === "week";
  const rows = (loaded ? top.rows : []).slice().sort((a, b) => b[by] - a[by] || b.wins - a.wins || b.points - a.points);
  const place = (x) => 1 + rows.filter((y) => y[by] > x[by]).length;
  return (
    <Sheet title="Xếp hạng" onClose={onClose}>
      {user ? (
        <div className="mt-3 rounded-2xl bg-[#060A12] border border-white/10 p-3 flex items-center gap-3" data-testid="mytier">
          <Medal tier={tier} className="w-16 h-16 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2"><b className="comic text-2xl">{TIERS[tier][0]}</b><b className="tabular-nums whitespace-nowrap">{mine.points} điểm</b></div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden my-1.5"><div className="h-full bg-[#F59E0B]" style={{ width: `${next ? ((mine.points - TIERS[tier][1]) / (next[1] - TIERS[tier][1])) * 100 : 100}%` }} /></div>
            <p className="text-[14px] text-slate-300">{next ? `Còn ${next[1] - mine.points} điểm lên ${next[0]}` : "Bậc cao nhất"}</p>
            <p className="text-[14px] text-slate-300">Đã chơi {mine.games} ván, thắng {mine.wins}</p>
            {loaded && week && <p className="text-[14px] font-bold text-[#F59E0B]" data-testid="myweek">Tuần này {top.me?.week.points || 0} điểm{top.me?.place ? `, hạng ${top.me.place}` : ""}</p>}
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-2xl bg-[#060A12] border border-white/10 p-3 text-center">
          <p className="mb-3 font-semibold">Chơi khách thì điểm không được tính hạng.</p>
          <Btn className="w-full" onClick={onAccount}>{Accounts.any() ? <><LogIn size={20} />Đăng nhập</> : <><UserPlus size={20} />Tạo tài khoản</>}</Btn>
        </div>
      )}
        <>
          <div className="mt-4"><Segment label="Khoảng thời gian" value={span} options={[["week", "Tuần này"], ["all", "Mọi lúc"]]} onChange={setSpan} /></div>
          <div className="my-2"><Segment label="Xếp theo" value={by} options={[["points", "Điểm cao nhất"], ["games", "Chơi nhiều nhất"]]} onChange={setBy} /></div>
          {rows.length ? (
            <ol className="space-y-1.5" data-testid="hall">
              {rows.slice(0, 50).map((x) => (
                <li key={x.id} className={`${GLASS} pl-2 pr-3 py-1 flex items-center gap-2 ${x.id === me ? "!border-[#F59E0B]" : ""}`}>
                  <span className="w-7 text-center font-extrabold">{place(x) === 1 ? <Trophy size={18} className="text-[#F59E0B] mx-auto" aria-label="Hạng nhất" /> : place(x)}</span>
                  <Face i={x.id === me ? self.photo || self.avatar : x.avatar} worn={x.id === me ? self.worn : undefined} className="w-10 h-10 shrink-0" />
                  <span className="flex-1 min-w-0 leading-tight"><b className="block truncate text-[15px]">{x.id === me ? self.name || x.name : x.name}{x.id === me ? " (bạn)" : ""}</b><span className="block text-[13px] text-slate-300">{TIERS[tierOf(week ? x.total : x.points)][0]}</span></span>
                  <b className="tabular-nums whitespace-nowrap">{by === "points" ? `${x.points} điểm` : `${x.games} ván`}</b>
                </li>
              ))}
            </ol>
          ) : <p className="py-5 text-center text-slate-300" role="status">{fail || (!loaded ? "Đang tải…" : week ? "Tuần này chưa ai có điểm. Chơi một ván là lên đầu bảng!" : "Chưa có ván nào.")}</p>}
          {loaded && week && top.last && <p className="mt-3 flex items-center justify-center gap-2 font-semibold text-slate-200"><Trophy size={18} className="text-[#F59E0B] shrink-0" /><span className="min-w-0 truncate">Đứng đầu tuần trước: {top.last.name}, {by === "points" ? `${top.last.points} điểm` : `${top.last.games} ván`}</span></p>}
          <p className="mt-3 text-[13px] text-slate-400">{week ? "Bảng tuần bắt đầu lại từ 0 vào 0 giờ thứ Hai. " : ""}{`50 người đứng đầu trong mọi người chơi.${loaded && top.me?.place > 50 ? ` Bạn đang hạng ${top.me.place}.` : ""} Ván được tính khi có từ 2 tài khoản cùng chơi.`}</p>
        </>
    </Sheet>
  );
}

const INTRO_MS = 9400;

/**
 * Lớp phủ của intro. Hình, chữ và nút là của chính màn hình chính (chỉ gắn thêm chuyển động),
 * nên khung cuối luôn trùng khít với màn hình chính.
 * step "gate": chờ một lần chạm. step "run": đang diễn.
 */
function Intro({ step, zoom, onStart, onEnd }) {
  const box = useRef(null);
  const [at, setAt] = useState(null);
  useEffect(() => {
    const wrap = box.current.parentElement;
    const hero = wrap.querySelector(".hero");
    const measure = () => {
      const w = wrap.getBoundingClientRect();
      const h = hero.getBoundingClientRect();
      const k = Math.min(h.width / 390, h.height / 300) / zoom; // tỉ lệ hình trong khung svg
      const H = { x: (h.left - w.left) / zoom, y: (h.top - w.top) / zoom, w: h.width / zoom, h: h.height / zoom };
      const ox = (H.w - 390 * k) / 2;
      const oy = (H.h - 300 * k) / 2;
      const v = { "--gx": ox + 262 * k, "--gy": oy + 118 * k, "--mx": ox + 185 * k, "--ly": oy + 175 * k, "--bx": ox + 98 * k, "--by": oy + 118 * k, "--b2": ox + 118 * k, "--r": 70 * k };
      Object.entries(v).forEach(([n, x]) => wrap.style.setProperty(n, `${x}px`));
      setAt({ ...H, r: 70 * k });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(hero);
    return () => ro.disconnect();
  }, [zoom]);
  useEffect(() => {
    if (step !== "run") return undefined;
    const t = setTimeout(onEnd, INTRO_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const eye = (x, y, r, look) => (
    <g key={`${x}`}><circle cx={x} cy={y} r={r} fill="#fff" /><g className={look}><circle cx={x} cy={y} r={r * 0.52} fill="#0B0B0F" /><circle cx={x - r * 0.18} cy={y - r * 0.2} r={r * 0.18} fill="#fff" /></g></g>
  );
  return (
    <button ref={box} type="button" data-testid="intro" aria-label={step === "gate" ? "Chạm để bắt đầu" : "Bỏ qua phần mở đầu"} onClick={step === "gate" ? onStart : onEnd} className="absolute inset-0 z-30 overflow-hidden cursor-pointer w-full h-full">
      {at && (
        <span className="absolute block" style={{ left: at.x, top: at.y, width: at.w, height: at.h }}>
          <span className="i-ring absolute block rounded-full border-[4px] border-[#FFE9A8] bg-[#FFE9A8]/10 opacity-0" style={{ width: at.r * 2, height: at.r * 2, left: -at.r, top: -at.r, boxShadow: "0 0 34px rgba(255,233,168,.45)" }} />
          <svg viewBox="0 0 390 300" className="i-eyes absolute inset-0 w-full h-full" aria-hidden="true">
            <g className="i-blink">{eye(82, 117, 11.6, "i-lookr")}{eye(111, 115.4, 11.6, "i-lookr")}</g>
            <g className="i-blink b">{eye(241.4, 119.2, 19.4, "i-lookl")}{eye(286.7, 101.4, 11.4, "i-lookl")}</g>
          </svg>
          <svg viewBox="-200 -200 400 400" className="i-burst absolute left-1/2 top-1/2 w-[150%] aspect-square -ml-[75%] opacity-0" style={{ marginTop: "-75%" }} aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => <path key={i} transform={`rotate(${i * 20})`} d={`M0 -${i % 2 ? 118 : 100} L5 -190 L-5 -190 Z`} fill={i % 3 ? "#fff" : "#F59E0B"} />)}
          </svg>
        </span>
      )}
      <span className="i-flash absolute inset-0 bg-white opacity-0 pointer-events-none" />
      <span className="absolute inset-x-0 text-center font-bold" style={{ bottom: "max(28px,env(safe-area-inset-bottom))" }}>
        {step === "gate" ? <span className="late inline-block"><span className="blink inline-block text-xl" style={{ animationDuration: "1.8s" }}>Chạm để bắt đầu</span></span> : <span className="text-[14px] text-slate-500">Chạm để bỏ qua</span>}
      </span>
    </button>
  );
}

/* ───────────────────────── Ứng dụng ───────────────────────── */

const NOTHING = { word: "", clown: false };

export default function KeGianLan() {
  const [linkCode] = useState(() => { try { const c = cleanCode(window.location.hash.slice(1)); return c.length === 5 ? c : ""; } catch { return ""; } });
  // Intro chỉ chạy khi mở game mới: không chạy khi khôi phục ván hoặc vào bằng link mời.
  // Luôn chờ một lần chạm: có chạm mới chắc chắn có tiếng, và intro không diễn mất lúc trang còn chưa hiện ra.
  const [intro, setIntro] = useState(() => (Seat.get()?.code || linkCode ? null : "gate"));
  const [screen, setScreen] = useState("home"); // home | quick | pick | create | find | join | room
  const [view, setView] = useState(null);
  const [me, setMe] = useState(null);
  const [secret, setSecret] = useState(NOTHING); // gói riêng của mình: từ khóa, vai
  const { word, clown } = secret;
  const [solo, setSolo] = useState(false); // tạo phòng riêng có sẵn bot
  const [game, setGame] = useState("spy"); // game chọn lúc tạo phòng
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [offline, setOffline] = useState(false);
  const [prefs, setPrefs] = useState({ ...PREFS });
  const [settings, setSettings] = useState(false);
  const setPref = (patch) => { Object.assign(PREFS, patch); setPrefs({ ...PREFS }); local.set("prefs", PREFS); Music.sync(); Voice.sync(); };
  const [rules, setRules] = useState(false);
  const [dev, setDev] = useState(false);
  const [install, setInstall] = useState(false);
  const [picked, setPicked] = useState(""); // mã phòng chọn ở màn Tìm phòng
  const [editing, setEditing] = useState(""); // bảng Tài khoản đang mở ở bước nào
  const [acct, setAcct] = useState(accountMode);
  const [needWeb, setNeedWeb] = useState(false);
  const [hall, setHall] = useState(false);
  const [tierUp, setTierUp] = useState(null); // { game, name }
  const [leaving, setLeaving] = useState(false);
  const [apiKey, setApiKeyState] = useState(() => local.get("apiKey", ""));
  const [hint, setHint] = useState("");
  const link = useRef(null); // RoomLink khi đang ở trong phòng
  const [keyError, setKeyError] = useState("");
  const thinking = useRef(false); // máy này đang nhờ AI bằng key riêng
  const [toast, setToast] = useState("");

  Ink.send = (d) => link.current?.live(d);
  Boom.send = Bit.send = Vo.send = Ink.send;
  const setApiKey = (k) => { setApiKeyState(k); local.set("apiKey", k); };
  /* Người bị ẩn: chỉ ẩn trên máy này, tới khi đóng trang. */
  const [muted, setMuted] = useState(() => session.get("muted", []));
  const hidden = useRef(muted);
  const blocked = useRef([]); // tài khoản đã chặn: ẩn ở mọi phòng
  const raw = useRef(null);
  const [report, setReport] = useState(null);
  const [admin, setAdmin] = useState(false);
  const receive = (v) => {
    raw.current = v;
    const off = v.players.filter((p) => hidden.current.includes(muteKey(p)) || blocked.current.includes(p.pid)).map((p) => p.id);
    setView({
      ...v, at: Date.now(),
      players: v.players.map((p) => ({ ...p, off: off.includes(p.id), avatar: off.includes(p.id) ? parseInt(p.avatar, 10) : p.avatar })),
      chat: v.chat.filter((c) => c.sys || !off.includes(c.id)),
      talk: (v.talk || []).filter((c) => !hidden.current.includes(muteKey({ id: c.id, pid: c.pid })) && !blocked.current.includes(c.pid)),
      emotes: v.emotes.filter((x) => !off.includes(x.id)),
      enters: (v.enters || []).filter((x) => !off.includes(x.id)),
      throws: (v.throws || []).filter((x) => !off.includes(x.by)),
      ghost: v.ghost ? v.ghost.filter((c) => !off.includes(c.id)) : null,
    });
  };
  const mute = (p, only) => {
    const k = muteKey(p);
    const on = hidden.current.includes(k);
    if (on && only) return;
    hidden.current = on ? hidden.current.filter((x) => x !== k) : [...hidden.current, k];
    session.set("muted", hidden.current);
    setMuted(hidden.current);
    if (raw.current) receive(raw.current);
  };
  const people = { muted, mute, report: setReport, crown: null };
  const flash = (text) => { setToast(text); setTimeout(() => setToast((t) => (t === text ? "" : t)), 4000); };

  /* Xu và kho đồ ném. Con số thật ở máy chủ, đây là bản để hiện. */
  const [purse, setPurseState] = useState(null);
  const setPurse = (next) => setPurseState((old) => {
    const p = typeof next === "function" ? next(old) : next;
    if (p && p.worn !== undefined && Accounts.who()) own.set("worn", p.worn); // để hồ sơ của mình hiện đúng đồ ngay khi mở game
    return p;
  });
  const [gift, setGift] = useState(0); // xu quản trị vừa tặng, chờ lúc rảnh màn hình thì báo
  const [shop, setShop] = useState(""); // gian hàng đang mở: "deo" | "boom" | "nem"
  const [daily, setDaily] = useState(false);
  const owner = CLOUD && acct === "user" ? Accounts.who() : "";
  useEffect(() => {
    let live = true;
    setPurse(null);
    if (owner) Cloud.call("GET", "/shop").then((p) => { if (Accounts.who() === owner && p.gift) setGift(p.gift); if (live) setPurse(p); }, () => {});
    return () => { live = false; };
  }, [owner, screen === "room", admin]); // eslint-disable-line react-hooks/exhaustive-deps
  // Máy chủ báo vừa trừ kho xong, hoặc kho đã hết. Lần đầu nhìn thấy (vừa vào, vừa tải lại trang) là chuyện cũ nên bỏ qua.
  const bagNo = useRef(null);
  const bag = view?.bag;
  useEffect(() => {
    if (!view) { bagNo.current = null; return; }
    const old = bagNo.current;
    bagNo.current = bag?.no || 0;
    if (old === null || !bag || bag.no === old) return;
    if (bag.n !== null) setPurse((p) => p && { ...p, items: { ...p.items, [bag.k]: bag.n } });
    if (!bag.ok) flash(bag.n === 0 ? `Bạn đã hết ${TOSSES[bag.k].name.toLowerCase()}` : "Chưa gửi được, thử lại nhé");
  }, [!!view, bag?.no]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Bạn bè */
  const [pals, setPals] = useState(false);
  const running = screen === "room" && view?.phase !== "LOBBY" && view?.phase !== "END_GAME";
  const friends = useFriends({ user: CLOUD && acct === "user" ? Accounts.who() : "", quiet: running, onInvite: () => { Sound.turn(); buzz([80, 50, 80]); } });
  const showGift = gift > 0 && !running && !admin && !(intro && screen === "home");
  useEffect(() => { if (!showGift) return undefined; Sound.win(); const t = setTimeout(() => setGift(0), 7000); return () => clearTimeout(t); }, [showGift]);
  const blockKey = friends.list.blocked.map((x) => x.id).join();
  useEffect(() => { blocked.current = blockKey ? blockKey.split(",") : []; if (raw.current) receive(raw.current); }, [blockKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (CLOUD) {
    people.tie = friends.tie;
    people.befriend = (p) => { if (acct !== "user") { setPals(true); return; } friends.ask({ id: p.pid }).then((r) => flash(r.state === "friend" ? `Bạn và ${r.name} đã là bạn` : `Đã gửi lời mời tới ${r.name}`), (e) => flash(e.message)); };
    people.block = acct === "user" ? (p, on) => friends.act(p.pid, on ? "block" : "unblock").then(() => flash(on ? `Đã chặn ${p.name}` : `Đã bỏ chặn ${p.name}`), (e) => flash(e.message)) : null;
  }
  const invite = running || (intro && screen === "home") || joining ? null : friends.invites.find((x) => x.code !== view?.code);
  const takeInvite = (x) => {
    asking.current++; quick.current = 0;
    friends.done(x.id);
    setPals(false); setHall(false); setError("");
    if (link.current) closeRoom();
    setPicked(x.code); setScreen("join");
    joinRoom(readProfile(), x.code);
  };

  /** Mở một chức năng cần máy chủ. Trang mở ở nơi không có máy chủ thì chỉ xem được giao diện. */
  const online = (open) => { setError(""); if (!CLOUD) setNeedWeb(true); else if (typeof open === "string") setScreen(open); else open(); };

  /* Vào phòng, giữ kết nối, rời phòng */
  const joinRoom = (who, code, seat = newSeat(), joined = false) => {
    setError("");
    setJoining(true);
    Seat.set({ code, seat, name: who.name, avatar: who.avatar });
    link.current?.close(false);
    link.current = new RoomLink({
      api: CLOUD, code, seat, joined,
      who: { name: who.name, avatar: who.avatar },
      on: {
        welcome: (id) => {
          setMe(id); setJoining(false); quick.current = 0;
          if (withBots.current === code) { withBots.current = ""; link.current.act("BOTS", KITS[game].nice - 1); }
        },
        state: (v, mine) => { setSecret(mine); receive(v); setScreen("room"); },
        photo: (k, data) => { if (cleanPhoto(data)) { Photos.set(k, data); if (raw.current) receive(raw.current); } },
        live: (d) => ({ boom: Boom, bit: Bit, vo: Vo }[raw.current?.game] || Ink).receive(d),
        score: (s) => {
          const before = tierOf(own.get("stats", null)?.points || 0);
          own.set("stats", { points: s.points, games: s.games, wins: s.wins });
          const after = tierOf(s.points);
          if (after > before) setTierUp({ game: s.game, name: TIERS[after][0] });
          if (Number.isInteger(s.coins)) setPurse((p) => p && { ...p, coins: s.coins });
          const done = (s.quests || []).filter((k) => QUESTS[k]);
          const sum = (s.got || 0) + done.reduce((n, k) => n + QUESTS[k].coins, 0);
          if (sum > 0) flash(`${done.length ? `Xong ${done.length > 1 ? `${done.length} nhiệm vụ` : "nhiệm vụ"}, bạn` : "Bạn"} được ${sum} xu`);
        },
        offline: setOffline,
        reject: (why, gone) => {
          skip.current.push(code);
          closeRoom();
          // Chơi nhanh mà phòng vừa kín hoặc vừa đóng: tìm phòng khác, vài lần rồi mới báo.
          if (quick.current > 0) { findQuick(quick.current - 1); return; } setError(why); setScreen(joined && gone ? "home" : "join");
        },
        build: upgrade,
      },
    });
  };
  const closeRoom = () => {
    link.current?.close();
    link.current = null;
    raw.current = null;
    Seat.del();
    setView(null); setSecret(NOTHING); setMe(null); setOffline(false); setJoining(false);
  };
  /* Chơi nhanh. quick: còn thử lại được mấy lần, 0 là không phải đang Chơi nhanh. skip: các phòng vừa rời hoặc vào hụt, không xếp lại vào đó. */
  const quick = useRef(0);
  const withBots = useRef(""); // phòng vừa mở để chơi với bot: vào xong thì gọi bot tới
  const skip = useRef([]);
  const asking = useRef(0); // bấm Quay lại giữa chừng thì bỏ câu trả lời cũ
  const findQuick = async (tries = 3) => {
    const no = ++asking.current;
    quick.current = tries;
    try {
      if (tries < 1) throw new FriendlyError("Chưa vào được phòng nào. Hãy thử lại.");
      const { code } = await Cloud.call("POST", "/quick", { skip: skip.current.slice(-20) });
      if (no === asking.current) joinRoom(readProfile(), code);
    } catch (e) { if (no === asking.current) { quick.current = 0; setError(e.message); setScreen("home"); } }
  };
  const stopQuick = () => { asking.current++; quick.current = 0; closeRoom(); setScreen("home"); };
  // Lần đầu phải chọn tài khoản hay chơi khách trước đã, chọn xong thì tìm phòng luôn.
  useEffect(() => { if (screen === "quick" && acct && !editing) findQuick(); }, [screen, acct, !!editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const createRoom = async (who) => {
    setError("");
    setJoining(true);
    try {
      const saved = game !== "spy" ? { ...local.get(game, {}), open: local.get("open", true) }
        : Object.fromEntries(["open", "white", "clown", "minutes", "waves", "voteSec"].map((k) => [k, local.get(k, null)]));
      if (solo) saved.open = false; // chơi với bot thì không để người lạ vào giữa chừng
      const { code } = await Cloud.call("POST", "/rooms", { game, settings: saved });
      withBots.current = solo ? code : "";
      joinRoom(who, code);
    } catch (e) { setError(e.message); setJoining(false); }
  };
  const leave = (end) => {
    setLeaving(false);
    if (end === "end") link.current?.act("CLOSE");
    if (raw.current) skip.current.push(raw.current.code);
    closeRoom();
    setScreen("home");
  };
  /** Máy chủ đã chạy bản mới hơn trang này: tải lại trang rồi về đúng chỗ cũ. Không chen ngang lúc tới lượt mình. */
  const upgrade = async (build) => {
    const page = window.KGL_BUILD;
    if (!build || !page || build === page || upgrade.busy || session.get("build") === build) return;
    const v = raw.current;
    if ((v?.phase === "DISCUSSION" && v.order[v.turn] === link.current?.id) || (v?.drawer && v.drawer === link.current?.id && v.phase !== "SHOW") || v?.phase === "FIGHT") return;
    upgrade.busy = true;
    // Phòng có thể đang chạy nốt bản cũ, nên hỏi lại máy chủ xem bản nào mới nhất.
    const latest = await Cloud.call("GET", "/build").then((r) => r.build, () => "");
    upgrade.busy = false;
    if (latest !== build || session.get("build") === build) return;
    session.set("build", build);
    window.location.reload();
  };

  /* Khôi phục sau khi lỡ F5 */
  useEffect(() => {
    const s = Seat.get();
    if (CLOUD && s?.code) { joinRoom(s, s.code, s.seat, true); setScreen("room"); }
    else if (linkCode) online("join");
    // Đóng trang không phải là rời phòng: chỗ ngồi vẫn được giữ.
    return () => { link.current?.close(false); link.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Intro và nhạc mở đầu */
  const runIntro = async () => {
    Sound.unlock();
    // Chờ nhạc sẵn sàng một chút để hình khớp nhịp, nhưng không để người chơi đợi lâu.
    await Promise.race([Promise.all([Music.load(), Sound.ctx?.resume()]), new Promise((ok) => setTimeout(ok, 900))]).catch(() => {});
    Music.restart();
    setIntro((v) => (v === "gate" ? "run" : v));
  };
  useEffect(() => {
    Music.load();
  }, []);
  const tune = intro === "gate" ? ""
    : screen !== "room" || (view?.phase === "LOBBY" && !view.busy) ? "home"
      : !view || view.phase === "LOBBY" || view.phase === "END_GAME" ? ""
        : view.phase === "VOTING" ? "vote" : "game";
  const tuneGame = tune === "game" || tune === "vote" ? `${view.rid}|${view.gid}` : "";
  useEffect(() => { Music.set(tune, tuneGame, view?.game); }, [tune, tuneGame]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => Music.set(""), []);

  /* Còn ở trong phòng thì chỗ ngồi còn mới: xem Seat ở chung.jsx */
  useEffect(() => {
    if (screen !== "room") return undefined;
    const t = setInterval(Seat.touch, 15000);
    document.addEventListener("visibilitychange", Seat.touch);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", Seat.touch); };
  }, [screen]);

  /* Giữ màn hình sáng trong phòng */
  useEffect(() => {
    if (screen !== "room") return undefined;
    let lock = null;
    const get = () => { if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => { lock = l; }, () => {}); };
    get();
    document.addEventListener("visibilitychange", get);
    return () => { document.removeEventListener("visibilitychange", get); lock?.release?.().catch(() => {}); };
  }, [screen]);

  /** Lưu xong thì cập nhật luôn cho cả phòng nếu đang ngồi trong phòng. */
  useEffect(() => { Accounts.adopt().then(() => Cloud.refresh()).then(() => setAcct(accountMode())); }, []);
  const openAccount = () => online(() => setEditing(accountMode() === "user" ? "user" : Accounts.any() ? "login" : "register"));
  const saveProfile = async (who) => {
    setAcct(accountMode());
    if (screen !== "room" || !link.current) return;
    Seat.set({ ...Seat.get(), name: who.name, avatar: who.avatar });
    await Cloud.saved;
    link.current?.update({ name: who.name, avatar: who.avatar });
  };

  const phase = view?.phase;
  /* Báo cho cả phòng khi có chủ mới */
  const boss = view?.players.find((p) => p.host);
  const isHost = !!boss && boss.id === me;
  const heirName = isHost ? view.players.find((p) => p.connected && !p.bot && p !== boss)?.name || "" : "";
  const lastBoss = useRef(null);
  useEffect(() => {
    const old = lastBoss.current;
    lastBoss.current = boss ? { rid: view.rid, id: boss.id } : null;
    if (!boss || !old || old.rid !== view.rid || old.id === boss.id) return undefined;
    setToast(boss.id === me ? "Bạn là chủ phòng mới" : `${boss.name} là chủ phòng mới`);
    const t = setTimeout(() => setToast(""), 4000);
    return () => { clearTimeout(t); setToast(""); };
  }, [boss?.id, view?.rid]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctl = useMemo(() => {
    const act = (type, data) => link.current?.act(type, data);
    return {
      act,
      settings(patch) {
        // Nhớ cho lần mở phòng sau. Số Kẻ Gian Lận và số Sói tùy số người nên không nhớ.
        const { cheats, wolves, open, ...keep } = patch;
        if (open !== undefined) local.set("open", open);
        const at = raw.current?.game || "spy";
        if (at !== "spy") local.set(at, { ...local.get(at, {}), ...keep });
        else Object.entries(keep).forEach(([k, v]) => local.set(k, v));
        act("SETTINGS", patch); },
      clearError: () => { setKeyError(""); act("BUSY", {}); },
      toLobby: () => act("LOBBY"),
      resetScores: () => act("RESET"),
      kick: (id) => act("KICK", id),
    };
  }, []);
  people.crown = isHost && phase === "LOBBY" ? (id) => ctl.act("CROWN", id) : null;
  people.kick = isHost && ["draw", "boom", "bit", "vo"].includes(view.game) && phase !== "LOBBY" ? (id) => ctl.kick(id) : null;
  ctl.keyError = keyError;
  ctl.start = async () => {
    if (!isHost || view.busy || thinking.current) return;
    if (["wolf", "boom", "bit", "vo"].includes(view.game)) { ctl.act("START"); return; }
    // Bình thường máy chủ tự nhờ AI. Chỉ khi hết lượt miễn phí và chủ phòng có key riêng thì mới dùng key đó.
    setKeyError("");
    if (!view.needKey || !detectKey(apiKey)) { ctl.act("THINK", hint.trim()); return; }
    thinking.current = true;
    ctl.act("BUSY", { on: true });
    try {
      if (view.game === "draw") {
        const need = (view.settings.mode === "rate" ? 1 : view.players.filter((p) => p.connected).length) * view.settings.rounds + 2;
        const used = local.get("usedDraw", []);
        const list = await generateWords({ key: apiKey, hint: hint.trim(), fast: view.settings.drawSec <= FAST, used, need, n: Math.min(60, Math.max(12, need * 2)) });
        local.set("usedDraw", [...used, ...list].slice(-300));
        ctl.act("DEAL", { hint: hint.trim(), words: list });
      } else ctl.act("DEAL", await generatePair({ key: apiKey, hint: hint.trim(), used: local.get("usedWords", []), remember: (list) => local.set("usedWords", list) }));
    } catch (err) {
      setKeyError(err instanceof FriendlyError ? err.message : "Có lỗi bất ngờ. Thử lại nhé."); // chỉ chủ phòng cần biết
      ctl.act("BUSY", {});
    }
    thinking.current = false;
  };
  // Chủ phòng tải lại trang giữa lúc AI đang nghĩ: bỏ lần đó để bấm lại được ngay.
  useEffect(() => { if (view?.busy && !view.thinking && isHost && !thinking.current) ctl.act("BUSY", {}); }, [view?.busy, isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  const arcade = ["boom", "bit", "vo"].includes(view?.game);
  // Khung cảnh của Đặt Boom, BitParty và Võ Đài Loạn Đả là một tệp riêng: tải sẵn từ phòng chờ.
  useEffect(() => { if (arcade) { loadBoom().catch(() => {}); Clip.load(...BASIC); } }, [view?.game]);
  const hunting = view?.game === "boom" && view.settings.mode === "boss";
  useEffect(() => { if (hunting) Clip.load(...BOSSY); }, [hunting]);

  /* Âm thanh và rung theo diễn biến */
  const ended = phase === "END_GAME" ? `${view.rid}|${view.gid}` : "";
  const speaker = phase === "DISCUSSION" && view.game !== "wolf" ? view.order[view.turn] : null;
  const phaseKey = `${phase}|${view?.round}|${view?.candidates ? 1 : 0}|${view?.asker || view?.news?.kind || ""}`;
  useEffect(() => {
    if (!phase) return;
    if (phase !== "NIGHT") Voice.stop();
    if (phase === "ROLE_REVEAL") { Sound.radar(); if (view.game === "wolf") Voice.load("night"); }
    else if (phase === "NIGHT") { Sound.howl(PREFS.voice); Voice.say("night", view); buzz([80, 60, 80]); }
    else if (phase === "DAWN") { if (view.news.kind !== "shot") Sound.dawn(); else if (view.news.dead.length) { Sound.shot(); buzz([0, 450, 120]); } }
    else if (phase === "HUNT") Sound.alarm();
    else if (phase === "VOTING") { Sound.alarm(); buzz([120, 60, 120]); }
    else if (phase === "RESOLUTION") { if (view.reso.outId) setTimeout(() => { Sound.stamp(); buzz(90); }, 950); }
    else if (phase === "COMEBACK") Sound.alarm();
    else if (phase === "END_GAME") {
      const mine = view.players.find((p) => p.id === me);
      if (mine?.won || (!mine?.role && !arcade)) (arcade && Clip.play("thang")) || Sound.win(); else (arcade && Clip.play("thua")) || Sound.lose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey]);
  useEffect(() => () => Voice.stop(), []);
  useEffect(() => {
    if (!speaker) return;
    if (speaker === me) { Sound.turn(); buzz([80, 50, 80]); } else Sound.radar();
  }, [speaker, me]);

  const mine = view?.players.find((p) => p.id === me);
  // Lúc này được chạm vào ai để ném cà chua, vỗ tay, nghi ngờ. Máy chủ kiểm tra lại y như vậy.
  people.toss = screen === "room" && tossable(phase, mine) ? (to, k) => ctl.act("THROW", { to, k }) : null;
  people.tossable = (p) => tossable(phase, p);
  people.purse = mine?.pid && owner ? purse : null; // vào phòng bằng tài khoản thì mới dùng được kho
  people.shop = CLOUD ? (tab) => setShop(tab) : null;
  // Vừa mua, đeo hoặc tháo đồ lúc đang ngồi trong phòng: báo cho cả phòng khi không có ván đang chạy.
  const wears = typeof mine?.avatar === "string" ? mine.avatar.split(":")[2] || "" : "";
  const told = useRef(null);
  useEffect(() => {
    if (!link.current || !mine?.pid || !owner || purse?.worn === undefined || (phase !== "LOBBY" && phase !== "END_GAME")) return;
    if (wears === purse.worn) { told.current = null; return; }
    if (told.current === purse.worn) return; // đã báo rồi, đang đợi máy chủ
    told.current = purse.worn;
    const who = readProfile();
    link.current.update({ name: who.name, avatar: who.avatar });
  }, [purse?.worn, wears, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const askLeave = () => (view?.phase === "LOBBY" && view.players.length < 2 ? leave() : setLeaving(true));
  const common = { view, me, mine, word, clown, ctl, isHost, onLeave: askLeave };

  let body = null;
  if (screen === "find") body = <FindRoom onBack={() => setScreen("home")} onPick={(c) => { setError(""); setPicked(c); setScreen("join"); }} />;
  else if (screen === "home") body = <Home onQuick={() => online("quick")} onBots={() => { setSolo(true); online("pick"); }} onCreate={() => { setSolo(false); online("pick"); }} onFind={() => online("find")} onRules={() => setRules(true)} onDev={() => setDev(true)} onInstall={CAN_INSTALL ? () => setInstall(true) : null} error={error} clearError={() => setError("")} />;
  else if (screen === "pick") body = <Screen top={<TopBar onBack={() => setScreen("home")} title={solo ? "Chơi với bot" : "Chọn game"} />}><GamePicker solo={solo} onPick={(key) => { setGame(key); setScreen("create"); }} /></Screen>;
  else if (screen === "quick" && acct) body = (
    <Screen top={<TopBar onBack={stopQuick} title="Chơi nhanh" />} center>
      <div className="text-center" role="status"><Face i={10} className="w-36 h-36 mx-auto bob" /><p className="comic text-3xl mt-4">Đang tìm phòng…</p><Loader2 className="animate-spin mx-auto mt-4 text-[#F59E0B]" size={34} /></div>
    </Screen>
  );
  else if (["create", "join", "quick"].includes(screen) && !acct) body = <AccountGate onBack={() => setScreen(screen === "create" ? "pick" : "home")} onCreate={() => setEditing("register")} onLogin={() => setEditing("login")} onGuest={() => { local.set("acct", "guest"); setAcct("guest"); }} />;
  else if (["create", "join"].includes(screen)) body = <OnlineSetup game={game} mode={acct} onAccount={openAccount} key={screen} create={screen !== "join"} solo={solo} code0={picked || linkCode} onBack={() => { if (joining) closeRoom(); setError(""); setScreen(screen === "join" && picked ? "find" : screen === "create" ? "pick" : "home"); setPicked(""); }} onCreate={createRoom} onJoin={joinRoom} error={error} clearError={() => setError("")} joining={joining} />;
  else if (!view) body = null;
  else if (phase === "LOBBY") body = <Lobby {...common} hint={hint} setHint={setHint} apiKey={apiKey} setApiKey={setApiKey} onFriends={() => online(() => setPals(true))} onStyle={CLOUD ? () => setShop("boom") : null} />;
  else if (view.game === "wolf") body = <WolfGame {...common} secret={secret} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;
  else if (view.game === "boom") body = <BoomGame {...common} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;
  else if (view.game === "bit") body = <BitGame {...common} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;
  else if (view.game === "vo") body = <VoGame {...common} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;
  else if (view.game === "draw") body = <DrawGame {...common} secret={secret} own={view.needKey ? <OwnKey value={apiKey} onChange={setApiKey} /> : null} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;
  else if (phase === "ROLE_REVEAL") body = <RoleReveal {...common} />;
  else if (phase === "DISCUSSION") body = <Discussion {...common} />;
  else if (phase === "VOTING") body = <Voting {...common} />;
  else if (phase === "RESOLUTION") body = <Resolution {...common} />;
  else if (phase === "COMEBACK") body = <Comeback key={view.asker} {...common} />;
  else if (phase === "END_GAME") body = <EndGame {...common} apiKey={apiKey} setApiKey={setApiKey} tierUp={tierUp?.game === ended ? tierUp.name : ""} />;

  return (
    <div className="kgl fixed inset-0 h-[100dvh] overflow-hidden bg-[#090D16] text-white select-none flex items-center justify-center" onPointerDown={() => Sound.unlock()}>
      <style>{CSS}</style>
      <div className="radar absolute inset-0" aria-hidden="true" />
      {/* Điện thoại: tràn màn hình. Máy tính: một khung gọn ở giữa. */}
      <div className="stage relative w-full h-full max-w-md overflow-hidden">
      <OpenSettings.Provider value={() => setSettings(true)}>
      <People.Provider value={people}>
      <div className={`relative w-full h-full ${intro && screen === "home" ? `intro ${intro}` : ""}`} style={prefs.big ? { zoom: 1.14 } : undefined}>
      {screen === "home" ? <div className="i-shake h-full">{body}</div> : body}
      {intro && screen === "home" && <Intro step={intro} zoom={prefs.big ? 1.14 : 1} onStart={runIntro} onEnd={() => setIntro(null)} />}
      {screen === "home" && <div className="i-gear absolute right-2 z-20" style={{ top: "max(8px,env(safe-area-inset-top))" }}><Gear /></div>}
      {screen === "home" && (
        <div className="i-gear absolute left-2 right-14 z-20 flex gap-x-1" style={{ top: "max(8px,env(safe-area-inset-top))" }}>
          {[["Xếp hạng", Trophy, () => setHall(true)], ["Bạn bè", Users, () => setPals(true)], ["Nhiệm vụ", ScrollText, () => setDaily(true)], ["Cửa hàng", Coin, () => setShop("deo")]].map(([label, Icon, open]) => (
            <button key={label} type="button" onClick={() => { Sound.unlock(); Sound.tap(); online(open); }} className="relative flex-1 max-w-[72px] min-h-[48px] flex flex-col items-center justify-center gap-1 text-[12px] font-bold text-slate-200 whitespace-nowrap">
              <Icon size={24} className="text-[#F59E0B]" />{label}
              {Icon === ScrollText && purse?.checkin && <span className="absolute top-0 right-[calc(50%-20px)] w-3 h-3 rounded-full bg-[#EF4444] border-2 border-[#090D16]" data-testid="checkin-dot" aria-label="Chưa điểm danh hôm nay" />}
              {Icon === Users && friends.asks > 0 && <span className="absolute -top-1 right-[calc(50%-26px)] min-w-[20px] h-5 px-1 rounded-full bg-[#EF4444] text-white text-[12px] leading-5 text-center" data-testid="asks" aria-label={`${friends.asks} lời mời kết bạn`}>{friends.asks}</span>}
            </button>
          ))}
        </div>
      )}
      {screen === "room" && view && <TossLayer key={`${view.rid}|${view.gid}|${phase}`} view={view} me={me} />}
      {screen === "room" && view?.phase === "LOBBY" && <EnterLayer key={view.rid} view={view} me={me} />}
      {invite && <InviteBar x={invite} game={gameName({ game: invite.game })} leaving={screen === "room"} onTake={() => takeInvite(invite)} onSkip={() => friends.done(invite.id)} />}
      {pals && <FriendsSheet friends={friends} user={acct === "user" ? Accounts.who() : ""} room={screen === "room" && phase === "LOBBY" ? view : null} onAccount={() => { setPals(false); openAccount(); }} onClose={() => setPals(false)} />}
      {shop && <Shop start={shop} onFace={(i) => { if (accountMode() === "user") { own.set("avatar", i); Cloud.push().catch(() => {}); } else local.set("gavatar", i); saveProfile(readProfile()); }} user={owner} purse={purse} setPurse={(p) => { if (p.gift) setGift(p.gift); setPurse(p); }} onDaily={screen === "home" ? () => { setShop(""); setDaily(true); } : null} onAccount={() => { setShop(""); openAccount(); }} onClose={() => setShop("")} />}
      {daily && <DailySheet user={owner} onCoins={(coins, checked) => setPurse((p) => p && { ...p, coins, checkin: !checked })} onAccount={() => { setDaily(false); openAccount(); }} onClose={() => setDaily(false)} />}
      {hall && <Hall onAccount={() => { setHall(false); openAccount(); }} onClose={() => setHall(false)} />}
      {view?.busy && (
        <div className="absolute inset-0 z-30 bg-[#090D16]/90 grid place-items-center text-center p-6" role="status">
          <div><Face i={10} className="w-36 h-36 mx-auto bob" /><p className="comic title text-4xl mt-4">{view.game === "draw" ? "AI đang nghĩ đề" : "AI đang soạn hồ sơ"}</p><p className="text-slate-200 mt-1">{view.game === "draw" ? "Đang tìm những thứ khó vẽ nhất…" : "Đang tìm cặp từ chưa ai từng chơi…"}</p><Loader2 className="animate-spin mx-auto mt-4 text-[#F59E0B]" size={34} /></div>
        </div>
      )}
      {offline && screen === "room" && (
        <div className="absolute inset-0 z-50 bg-[#090D16]/90 grid place-items-center text-center p-6" role="alert">
          <div><WifiOff size={56} className="mx-auto text-[#F59E0B]" /><p className="comic text-4xl mt-3">Đang nối lại phòng</p><p className="text-slate-200 mt-1 mb-5">Giữ nguyên màn hình này. Chỗ của bạn được giữ thêm một phút.</p><Btn kind="ghost" onClick={() => leave()}>Thoát ra ngoài</Btn></div>
        </div>
      )}
      {showGift && <div className="absolute inset-x-0 top-16 z-40 flex justify-center pointer-events-none px-4" role="status"><button type="button" onClick={() => setGift(0)} className="rise sticker pointer-events-auto rounded-full bg-[#DCEBFC] text-[#0B0B0F] font-extrabold px-4 min-h-[44px] inline-flex items-center gap-2" data-testid="gift"><Coin size={24} />Quản trị tặng bạn {xu(gift)}</button></div>}
      {toast && <div className="absolute inset-x-0 top-16 z-40 flex justify-center pointer-events-none" role="status"><span className="rise sticker rounded-full bg-[#DCEBFC] text-[#0B0B0F] font-extrabold px-4 py-2 inline-flex items-center gap-2">{/chủ phòng/.test(toast) ? <Crown size={18} className="text-[#B45309]" /> : /xu$/.test(toast) ? <Coin size={22} /> : /^(Bạn đã hết|Chưa)/.test(toast) ? null : <Check size={18} />}{toast}</span></div>}
      {editing && <AccountSheet start={editing} onClose={() => setEditing("")} onSave={saveProfile} />}
      {report && view && <ReportSheet p={report} view={raw.current || view} onClose={() => setReport(null)} onSent={() => { mute(report, true); setReport(null); setToast("Đã gửi báo cáo và ẩn người này"); setTimeout(() => setToast(""), 4000); }} />}
      {admin && <Admin onClose={() => { setAdmin(false); Cloud.refresh(); }} />}
      {settings && <SettingsSheet onAdmin={CLOUD && screen !== "room" && own.get("admin", false) ? () => { setSettings(false); setAdmin(true); } : null} playing={screen === "room" && phase !== "LOBBY" && phase !== "END_GAME"} onProfile={() => { setSettings(false); if (acct === "guest") online(() => setEditing("guest")); else openAccount(); }} prefs={prefs} setPref={setPref} onClose={() => setSettings(false)} onRules={() => { setSettings(false); setRules(true); }} onLeave={screen === "room" ? () => { setSettings(false); askLeave(); } : null} onIntro={screen === "home" ? () => { setSettings(false); setIntro("gate"); runIntro(); } : null} />}
      {rules && <Rules game={view?.game} onClose={() => setRules(false)} />}
      {dev && <Developer onClose={() => setDev(false)} />}
      {install && <InstallSheet onClose={() => setInstall(false)} />}
      {needWeb && (
        <Sheet title="Chơi online" onClose={() => setNeedWeb(false)}>
          <p className="text-base leading-relaxed text-slate-200 mb-5">Trang này chỉ để xem giao diện. Tạo phòng, tài khoản và xếp hạng dùng được ở địa chỉ web chính thức của game.</p>
          <Btn className="w-full" onClick={() => setNeedWeb(false)}>Đã hiểu</Btn>
        </Sheet>
      )}
      {leaving && (
        <Sheet title={heirName ? "Rời phòng?" : isHost ? "Giải tán phòng?" : "Rời ván?"} onClose={() => setLeaving(false)}>
          <p className="text-slate-200 mb-5">{heirName ? `${heirName} sẽ lên làm chủ phòng, mọi người chơi tiếp.` : isHost ? "Chưa có ai khác đang nối nên phòng sẽ đóng." : "Rời giữa ván thì bạn bị loại khỏi ván này."}</p>
          <div className="flex gap-3"><Btn kind="ghost" className="flex-1" onClick={() => setLeaving(false)}>Ở lại</Btn><Btn kind="red" className="flex-1" onClick={() => leave()}>Rời đi</Btn></div>
          {heirName && <button type="button" onClick={() => leave("end")} className="w-full min-h-[44px] mt-2 font-bold text-[#FF8A8A]">Giải tán phòng</button>}
        </Sheet>
      )}
      </div>
      </People.Provider>
      </OpenSettings.Provider>
      </div>
    </div>
  );
}
