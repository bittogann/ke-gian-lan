/*
 * KẺ GIAN LẬN: "Ai đang nói dối giữa chúng ta?"
 * Giao diện. Chỉ đọc "view" công khai và từ khóa của chính mình do máy chủ gửi về.
 *   Luật chơi        ../game/engine.js (chạy trên máy chủ)
 *   AI tạo từ khóa   ../game/ai.js (chạy trên máy chủ; hết lượt miễn phí thì chạy trên máy chủ phòng với key riêng của họ)
 *   Nền online       ../online/ (thêm tính năng thì không cần đụng tới)
 */
import React, { useId, useState, useEffect, useRef, useMemo } from "react";
import { LogIn, Flag, ShieldCheck, AlertTriangle, ArrowLeft, BookOpen, Check, ChevronRight, Camera, UserPlus, Pencil, CodeXml, Copy, Crown, Eye, EyeOff, Facebook, Fingerprint, KeyRound,
  Loader2, LogOut, Minus, Play, Plus, Search, Send, Settings, Share2, Siren, Sparkles, Trophy, Users, Volume2, VolumeX,
  WifiOff, X,
} from "lucide-react";

import { CLOWN, EMOTES, EMOTE_GAP, MAX_PLAYERS, MAX_WAVES, MINUTES, MIN_CLOWN, MIN_PLAYERS, MIN_WHITE, NAME_MAX, NAME_WORDS, TITLES, VOTE_SECONDS, WHITE,
  cleanCode, cleanName, faceIndex, maxCheats, norm, rnd, shuffle, tellsWord, withClown, withWhite, words } from "../game/config.js";
import { hasBad } from "../game/filter.js";
import { FriendlyError, detectKey, generatePair } from "../game/ai.js";
import { RoomLink, newSeat } from "../online/link.js";

const DEV_FACEBOOK = "https://www.facebook.com/Bittogan";

/* ───────────────────────── Tiện ích ───────────────────────── */

const box = (kind) => ({
  get(k, d = null) {
    try { const v = window[kind].getItem("kgl:" + k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) { try { window[kind].setItem("kgl:" + k, JSON.stringify(v)); } catch { /* bộ nhớ bị chặn */ } },
  del(k) { try { window[kind].removeItem("kgl:" + k); } catch { /* bộ nhớ bị chặn */ } },
});
const local = box("localStorage");
const session = box("sessionStorage");

/* ───────────────────────── Tài khoản: tên đăng nhập và mật khẩu ───────────────────────── */

const cleanUser = (s) => String(s || "").trim().toLowerCase();
const USER_OK = /^[a-z0-9._]{3,20}$/;
const PASS_MIN = 6;
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
/** Băm chậm mật khẩu. Không bao giờ lưu hay gửi mật khẩu gốc. */
async function hashPass(pass, salt) {
  if (!window.crypto?.subtle) throw new FriendlyError("Trình duyệt này không bảo vệ được mật khẩu. Hãy mở game bằng đường dẫn https.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const salted = Uint8Array.from(salt.match(/../g), (h) => parseInt(h, 16));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salted, iterations: 300000 }, key, 256));
}
/** Có khi game mở từ trang của máy chủ. Mở tệp ở nơi khác thì chỉ xem được giao diện, không chơi được. */
const CLOUD = (typeof window !== "undefined" && window.KGL_API) || "";
const Cloud = {
  async call(method, path, body) {
    let res;
    try {
      res = await fetch(CLOUD + path, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined });
    } catch { throw new FriendlyError("Không nối được máy chủ. Hãy kiểm tra mạng rồi thử lại."); }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    throw Object.assign(new FriendlyError(data.error || "Máy chủ đang bận. Hãy thử lại sau."), { status: res.status, setup: !!data.setup });
  },
  /** Băm chậm ngay trên máy: mật khẩu gốc không bao giờ gửi đi. */
  key: (user, pass) => hashPass(pass, hex(new TextEncoder().encode(`kgl|${user}`))),
  /** Ghi bản sao hồ sơ vào máy để các màn khác đọc ngay, không phải chờ mạng. */
  keep(u) {
    local.set("users", { ...Accounts.all(), [u.user]: { cloud: 1 } });
    const put = (k, v) => local.set(`u.${u.user}.${k}`, v);
    put("name", u.name); put("avatar", u.avatar); put("photo", u.photo); put("pid", u.id); put("admin", !!u.admin);
    put("stats", { points: u.points, games: u.games, wins: u.wins });
  },
  forget(user) { ["name", "avatar", "photo", "pid", "stats", "dirty", "admin"].forEach((k) => local.del(`u.${user}.${k}`)); },
  /** Gửi tên và ảnh lên; mất mạng thì nhớ lại để gửi lần sau. */
  push() { const job = Cloud.send(); Cloud.saved = job.catch(() => {}); return job; },
  saved: null, // lần gửi gần nhất, để đợi xong rồi mới báo cho phòng
  async send() {
    if (!CLOUD || !Accounts.who()) return;
    const at = slot("dirty");
    local.set(at, true);
    const { name, avatar, photo } = readProfile("user");
    await Cloud.call("PUT", "/me", { name, avatar, photo });
    local.del(at);
  },
  /** Lúc mở game: lấy hồ sơ mới nhất. Trả về false nếu phiên đã hết. */
  async refresh() {
    const user = Accounts.who();
    if (!CLOUD || !user) return true;
    try {
      if (own.get("dirty", false)) await Cloud.push();
      const u = await Cloud.call("GET", "/me");
      if (Accounts.who() === user && u.user === user) Cloud.keep(u);
      return true;
    } catch (e) {
      if (e.status !== 401 || Accounts.who() !== user) return true;
      Cloud.forget(user);
      Accounts.leave();
      return false;
    }
  },
};
/** Tài khoản đang dùng. Mật khẩu và hồ sơ nằm trên máy chủ; máy này chỉ giữ bản sao để hiện ngay. */
const Accounts = {
  all: () => local.get("users", null) || {},
  any: () => Object.keys(Accounts.all()).length > 0,
  who: () => { const w = local.get("who", ""); return w && Accounts.all()[w]?.cloud ? w : ""; },
  enter(u) { Cloud.keep(u); local.set("who", u.user); local.set("acct", "user"); },
  async register(user, pass) { Accounts.enter(await Cloud.call("POST", "/register", { user, key: await Cloud.key(user, pass), name: user, avatar: rnd(12) })); },
  async login(user, pass) {
    const key = await Cloud.key(user, pass);
    const u = await Cloud.call("POST", "/login", { user, key }).catch(async (e) => {
      if (!e.setup) throw e;
      // Lần đầu của quản trị: chứng minh biết khóa ADMIN_PASSWORD đặt trên máy chủ.
      const proof = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kgl-setup|${user}|${pass.normalize("NFC")}`)));
      return Cloud.call("POST", "/login", { user, key, proof });
    });
    Accounts.enter(u);
  },
  async change(old, pass) { const user = Accounts.who(); await Cloud.call("POST", "/password", { old: await Cloud.key(user, old), key: await Cloud.key(user, pass) }); },
  /** Xóa hẳn tài khoản cùng tên, ảnh và điểm. */
  async remove(pass) {
    const user = Accounts.who();
    await Cloud.call("POST", "/delete", { key: await Cloud.key(user, pass) });
    const rest = Accounts.all();
    delete rest[user];
    local.set("users", rest);
    Cloud.forget(user);
    Accounts.leave();
  },
  leave() { local.del("who"); local.set("acct", "guest"); },
  async logout() {
    const user = Accounts.who();
    Cloud.forget(user);
    Accounts.leave();
    await Cloud.call("POST", "/logout", {}).catch(() => {});
  },
};
/** Ngăn dữ liệu của tài khoản đang đăng nhập; khách dùng ngăn chung của máy. */
const slot = (k) => { const w = Accounts.who(); return w ? `u.${w}.${k}` : k; };
const own = { get: (k, d) => local.get(slot(k), d), set: (k, v) => local.set(slot(k), v) };

/* ───────────────────────── Ảnh đại diện riêng ───────────────────────── */

const PHOTO_FILE_MAX = 10 * 1024 * 1024;
const PHOTO_SIDE = 192;
const PHOTO_CHARS = 32000; // ảnh sau khi thu nhỏ, dạng data URI
const cleanPhoto = (v) => (typeof v === "string" && v.length <= PHOTO_CHARS && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : "");
/** Ảnh của người trong phòng. Người có ảnh thì avatar có dạng "3:abc": số nhân vật dự phòng, rồi mã ảnh dùng làm khóa ở đây. */
const Photos = new Map();

/** Đọc tệp ảnh, cắt vuông ở giữa và thu nhỏ ngay trên máy. Ảnh gốc không gửi đi đâu; bản thu nhỏ cũng không còn vị trí chụp. */
async function shrinkPhoto(file) {
  if (file.size > PHOTO_FILE_MAX) throw new FriendlyError("Ảnh lớn hơn 10MB. Hãy chọn ảnh nhỏ hơn.");
  try {
    const url = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(file); });
    const img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("rỗng");
    const cv = document.createElement("canvas");
    cv.width = cv.height = PHOTO_SIDE;
    const c = cv.getContext("2d");
    c.fillStyle = "#DCEBFC"; // nền cho ảnh trong suốt
    c.fillRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
    c.imageSmoothingQuality = "high";
    // Ảnh dọc: lấy hơi lệch lên trên vì khuôn mặt thường ở đó.
    c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * 0.35, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
    for (let q = 0.85; q > 0.2; q -= 0.15) {
      const out = cleanPhoto(cv.toDataURL("image/jpeg", q));
      if (out) return out;
    }
    throw new Error("nặng");
  } catch {
    throw new FriendlyError("Không đọc được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP.");
  }
}

/* ───────────────────────── Xếp hạng chung ───────────────────────── */

const myPid = () => own.get("pid", "");
const TIERS = [["Tân Binh", 0, "#94A3B8"], ["Đồng", 10, "#D08B5B"], ["Bạc", 30, "#DDE6F2"], ["Vàng", 80, "#F2C230"], ["Bạch Kim", 160, "#5EEAD4"], ["Kim Cương", 300, "#7DD3FC"]];
const tierOf = (points) => TIERS.reduce((best, t, i) => (points >= t[1] ? i : best), 0);
/* ───────────────────────── Cài đặt cá nhân: lưu riêng từng máy, không gửi cho ai ───────────────────────── */

// Nhạc mở đầu nằm sẵn trong trang (window.KGL_MUSIC). Nhạc trong ván để thành tệp riêng cạnh trang, chỉ tải khi vào ván.
const MUSIC_SRC = (typeof window !== "undefined" && window.KGL_MUSIC) || "";
const GAME_TRACKS = ["van-1", "van-2", "van-3", "van-4", "van-5"];
const trackUrl = (key) => (key === "home" ? MUSIC_SRC : `nhac/${key}.mp3`);
const PREFS = { vol: local.get("muted", false) ? 0 : 80, music: true, buzz: true, big: false, ...local.get("prefs", {}) };
/** Nhạc phát qua Web Audio để thanh âm lượng có tác dụng cả trên iPhone, và để lặp không bị hở tiếng. */
const Music = {
  mode: "", // "home": mở đầu và phòng chờ, "game": trong ván, "vote": bỏ phiếu, "": im lặng
  game: "", // ván đang phát, đổi ván thì xáo lại thứ tự bài
  queue: [], // các bài sắp phát, bài đầu là bài hiện tại
  bufs: {}, // bài đã giải mã, chỉ giữ những bài sắp cần
  loads: {},
  offsets: {}, // chỗ dừng của từng bài, để phát tiếp
  fails: 0,
  node: null,
  load(key = "home") {
    if (!trackUrl(key)) return Promise.resolve(null);
    if (this.bufs[key]) return Promise.resolve(this.bufs[key]);
    this.loads[key] = this.loads[key] || (async () => {
      const url = trackUrl(key);
      let bytes;
      if (url.startsWith("data:")) bytes = Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0)).buffer;
      else {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        bytes = await res.arrayBuffer();
      }
      this.bufs[key] = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100).decodeAudioData(bytes);
      return this.bufs[key];
    })().catch(() => null).finally(() => { delete this.loads[key]; });
    return this.loads[key];
  },
  /** Đổi loại nhạc theo màn hình. Nhạc trong ván tạm dừng khi bỏ phiếu rồi phát tiếp đúng chỗ. */
  set(mode, game = "") {
    if (game && game !== this.game) {
      this.game = game;
      this.queue = this.mix(this.queue[0]);
      this.offsets = { home: this.offsets.home };
    }
    if (mode !== this.mode) {
      this.fails = 0;
      if (mode === "vote") this.offsets["bo-phieu"] = 0;
    }
    this.mode = mode;
    this.sync();
    this.trim();
  },
  /** Xáo 5 bài, bài đầu không trùng bài vừa phát. */
  mix(last) {
    const list = shuffle(GAME_TRACKS);
    if (list[0] === last) list.push(list.shift());
    return list;
  },
  /** Sang bài kế tiếp, luôn có sẵn ít nhất hai bài trong hàng. */
  next() {
    delete this.offsets[this.queue.shift()];
    if (this.queue.length < 2) this.queue.push(...this.mix(this.queue[0]));
  },
  key() {
    if (this.mode === "home") return MUSIC_SRC ? "home" : "";
    if (this.mode === "vote") return this.fails ? "" : "bo-phieu";
    return this.mode === "game" && this.fails < GAME_TRACKS.length ? this.queue[0] : "";
  },
  /** Bỏ các bài không còn cần khỏi bộ nhớ. */
  trim() {
    const inGame = this.mode === "game" || this.mode === "vote";
    const keep = ["home", this.node?.key, ...(inGame ? ["bo-phieu", ...this.queue.slice(0, 2)] : [])];
    Object.keys(this.bufs).forEach((k) => { if (!keep.includes(k)) delete this.bufs[k]; });
  },
  level() { return Math.max(0.0001, (PREFS.vol / 100) * 0.55); },
  sync() {
    const ctx = Sound.ctx;
    if (!ctx) return;
    if (!this.watch) { this.watch = true; document.addEventListener("visibilitychange", () => this.sync()); }
    const on = PREFS.music && PREFS.vol > 0 && !document.hidden && ctx.state === "running";
    const key = on ? this.key() : "";
    if (this.node && this.node.key !== key) this.halt();
    if (!key) return;
    if (this.node) this.node.gain.gain.setTargetAtTime(this.level(), ctx.currentTime, 0.05);
    else if (this.bufs[key]) this.play(key);
    else this.load(key).then((buf) => {
      if (this.key() !== key) return this.trim();
      if (!buf) { // thiếu tệp hoặc rớt mạng: thử bài khác, hết bài thì im lặng
        this.fails += 1;
        if (this.mode === "game") this.next();
        if (!this.key()) return undefined;
      }
      return this.sync();
    });
  },
  play(key) {
    const ctx = Sound.ctx;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const from = this.offsets[key] || 0;
    // Nhạc bỏ phiếu vào sau tiếng còi báo một nhịp cho khỏi chồng tiếng.
    const at = ctx.currentTime + (key === "bo-phieu" && !from ? 1 : 0);
    src.buffer = this.bufs[key];
    src.loop = this.mode !== "game";
    gain.gain.value = this.level();
    src.connect(gain).connect(ctx.destination);
    const node = { key, src, gain, at: at - from };
    src.onended = () => {
      if (this.node !== node) return;
      this.node = null;
      this.next();
      this.sync();
    };
    src.start(at, from);
    this.node = node;
    if (this.mode !== "game") return;
    this.fails = 0;
    this.trim();
    // Chuẩn bị sẵn bài kế tiếp và bài bỏ phiếu để chuyển bài không bị hở.
    this.load(this.queue[1]).then(() => this.load("bo-phieu")).then(() => this.trim());
  },
  halt() {
    const ctx = Sound.ctx;
    const { key, src, gain, at } = this.node;
    this.node = null;
    this.offsets[key] = Math.max(0, ctx.currentTime - at) % src.buffer.duration;
    gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.18); // nhỏ dần thay vì tắt phụt
    src.stop(ctx.currentTime + 0.9);
  },
  /** Phát lại từ đầu, dùng cho intro để hình khớp nhịp. */
  restart() {
    this.set("");
    this.offsets.home = 0;
    this.set("home");
  },
};

/* ───────────────────────── Âm thanh (Web Audio thuần) ───────────────────────── */

const Sound = {
  ctx: null,
  unlock() {
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state !== "running") this.ctx.resume().then(() => Music.sync(), () => {});
      Music.sync();
    } catch { /* máy không hỗ trợ */ }
  },
  tone(freq, at = 0, dur = 0.12, type = "sine", vol = 0.18, to = 0) {
    const loud = vol * (PREFS.vol / 80);
    if (loud <= 0 || !this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  },
  tap() { this.tone(520, 0, 0.05, "triangle", 0.1); },
  radar() { this.tone(1180, 0, 0.35, "sine", 0.16, 820); this.tone(1180, 0.18, 0.3, "sine", 0.05, 820); },
  tick(hot) { this.tone(hot ? 1500 : 1000, 0, 0.04, "square", hot ? 0.09 : 0.05); },
  scan() { this.tone(260, 0, 0.5, "sawtooth", 0.05, 900); },
  open() { this.tone(880, 0, 0.09); this.tone(1320, 0.08, 0.14); },
  turn() { [660, 880, 1175].forEach((f, i) => this.tone(f, i * 0.1, 0.14, "triangle", 0.2)); },
  alarm() { for (let i = 0; i < 3; i++) { this.tone(740, i * 0.36, 0.17, "sawtooth", 0.1); this.tone(520, i * 0.36 + 0.18, 0.17, "sawtooth", 0.1); } },
  stamp() { this.tone(150, 0, 0.28, "square", 0.3, 45); },
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.12, 0.24, "triangle", 0.2)); },
  lose() { [440, 370, 311, 220].forEach((f, i) => this.tone(f, i * 0.16, 0.28, "sawtooth", 0.08)); },
};
const buzz = (p) => { if (!PREFS.buzz) return; try { navigator.vibrate?.(p); } catch { /* máy không rung được */ } };

/* ───────────────────────── Nhân vật hoạt hình (SVG tự vẽ) ───────────────────────── */

const SKIN = { a: ["#F7C9A3", "#E3A67C"], b: ["#B9713F", "#955629"], c: ["#E0A06C", "#BF7F4C"], d: ["#7C4A2D", "#5E3520"] };
const AVATARS = [
  { skin: "a", hair: "quiff", hc: "#4A2406", hs: "#331803", shirt: "#0A56C2", mouth: "grin" },
  { skin: "b", hair: "long", hc: "#111318", hs: "#1C62D1", shirt: "#4A90E2", mouth: "smirk", band: "#1C62D1" },
  { skin: "c", hair: "bun", hc: "#23160F", hs: "#3B251A", shirt: "#F59E0B", mouth: "smile", glasses: true },
  { skin: "d", hair: "curly", hc: "#15100D", hs: "#2C211B", shirt: "#10B981", mouth: "grin" },
  { skin: "a", hair: "bob", hc: "#B8431C", hs: "#8E2F10", shirt: "#143B82", mouth: "flat" },
  { skin: "c", hair: "cap", hc: "#1B1512", hs: "#0D0A08", cap: "#EF4444", shirt: "#DDE6F2", mouth: "smirk" },
  { skin: "b", hair: "buzz", hc: "#1A1310", hs: "#1A1310", shirt: "#0A56C2", mouth: "smile", beard: true },
  { skin: "a", hair: "spike", hc: "#12151C", hs: "#2A3346", shirt: "#8FC1F5", mouth: "grin" },
  { skin: "d", hair: "long", hc: "#1B120E", hs: "#4A2C1B", shirt: "#F2C230", mouth: "smile", glasses: true },
  { skin: "c", hair: "quiff", hc: "#15171D", hs: "#2A2F3A", shirt: "#7A2E8E", mouth: "flat", beard: true },
  { skin: "a", hair: "hood", hc: "#0A56C2", hs: "#083F90", shirt: "#0A56C2", mouth: "smirk" },
  { skin: "b", hair: "bob", hc: "#1F2A44", hs: "#121A2D", shirt: "#E86A4A", mouth: "grin", band: "#F59E0B" },
];
const HAIR = {
  quiff: { front: "M27 42 L25 33 Q18 37 10 46 Q13 24 35 15 L31 9 Q43 10 48 14 L49 6 Q57 12 62 16 L77 21 Q79 34 73 47 L69 47 L66 34 Q52 36 47 30 Q38 37 27 42 Z", shine: "M40 20 Q54 18 70 26 L69 31 Q54 24 38 27 Z" },
  long: { back: "M24 34 Q24 10 50 10 Q80 11 81 42 L85 88 Q72 96 60 88 L30 84 Q24 60 24 34 Z", front: "M28 43 Q24 17 48 12 Q76 10 78 40 L79 70 Q71 62 70 46 Q66 30 52 25 Q42 38 28 43 Z", shine: "M55 17 Q68 20 72 36 L69 38 Q64 25 53 22 Z" },
  bun: { back: "M56 14 a12 11 0 1 1 20 6 L70 28 Z", front: "M27 44 Q22 17 48 14 Q75 13 76 47 L70 48 Q70 31 58 26 Q42 27 27 44 Z", shine: "M44 19 Q58 16 68 27 L65 29 Q56 21 43 23 Z" },
  curly: { front: "M27 43 Q18 38 22 30 Q17 20 28 18 Q31 8 42 12 Q50 4 58 11 Q70 7 72 18 Q82 22 78 32 Q83 42 74 49 L69 47 Q71 36 64 31 Q58 35 52 30 Q46 36 40 32 Q34 40 27 43 Z", shine: "M44 17 Q50 12 56 17 Q50 16 46 21 Z" },
  bob: { back: "M22 38 Q20 10 50 10 Q82 10 81 44 L82 74 Q70 80 62 70 L30 72 Q22 68 22 38 Z", front: "M26 44 Q20 13 49 11 Q80 11 80 46 L80 72 Q71 70 70 50 L69 35 L27 37 Z", shine: "M34 19 Q50 12 68 21 L67 26 Q50 18 33 25 Z" },
  buzz: { front: "M28 38 Q26 17 48 15 Q74 14 74 46 L69 47 Q69 33 62 28 Q44 25 28 38 Z" },
  spike: { front: "M27 43 L17 34 L26 31 L18 20 L32 22 L31 8 L44 17 L51 4 L57 16 L70 8 L69 20 L82 21 L75 31 L81 41 L73 48 L68 45 L66 33 L56 30 L51 36 L45 30 L38 38 L34 34 Z", shine: "M43 21 L52 12 L56 21 Z" },
  cap: { back: "M66 30 Q80 40 76 56 L68 58 Z", front: "M28 35 Q27 12 50 11 Q76 11 77 36 L77 42 Q64 35 46 38 L12 43 Q8 38 14 35 Z", shine: "M52 14 Q70 16 73 33 L67 33 Q65 20 52 14 Z" },
  hood: { back: "M17 48 Q16 6 50 5 Q88 7 87 52 Q88 84 72 92 L28 92 Q15 76 17 48 Z", front: "M29 46 Q25 21 48 17 Q74 17 75 46 L77 68 Q86 58 83 40 Q79 9 49 8 Q19 10 21 46 Q21 62 29 72 Z", shine: "M54 11 Q76 14 80 38 L77 40 Q73 20 54 11 Z" },
};
const MOUTH = {
  grin: (<g><path d="M38 65 Q50 67 61 59 Q60 74 49 75 Q41 74 38 65 Z" fill="#7A1620" /><path d="M43 72 Q48 67 56 69 Q53 75 48 75 Z" fill="#F08A97" stroke="none" /></g>),
  smile: <path d="M39 66 Q50 74 60 63" fill="none" />,
  smirk: <path d="M39 68 Q51 71 60 62 M58 60 L62 63" fill="none" />,
  flat: <path d="M41 68 L57 66" fill="none" />,
};
const HEAD = "M28 34 Q30 24 48 22 Q70 22 72 38 L70 62 Q64 74 52 80 Q42 82 34 75 Q28 68 28 56 Z";

/** Phần đầu và vai, hệ toạ độ 100x100, vẽ được trong SVG lớn. */
function Bust({ a, dead, wink, body = true }) {
  const [skin, shade] = SKIN[a.skin];
  const h = HAIR[a.hair];
  const shoulders = "M12 104 Q13 91 30 87 L44 83 L64 81 L78 86 Q93 91 94 104 Z";
  const line = { stroke: "#0B0B0F", strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" };
  return (
    <g>
      <g fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round">
        {h.back && <path d={h.back} />}{body && <path d={shoulders} />}<path d={HEAD} /><path d={h.front} /><circle cx="73" cy="52" r="6" />
      </g>
      <g {...line}>
        {h.back && <path d={h.back} fill={a.hair === "hood" ? a.hs : a.hc} />}
        {body && <path d={shoulders} fill={a.shirt} />}
        {body && <path d="M78 86 Q93 91 94 104 L76 104 Q80 94 72 84 Z" fill="#000" opacity=".22" stroke="none" />}
        <path d="M44 70 L43 86 Q54 95 65 83 L66 62 Z" fill={shade} />
        <path d={HEAD} fill={skin} />
        <path d="M71 40 L69 61 Q63 72 52 78.5 Q60 68 62 56 Z" fill={shade} stroke="none" />
        {a.beard && <path d="M29 58 Q36 63 40 61 Q50 57 61 58 L70 52 L69 62 Q63 73 52 79 Q42 81 35 74 Q29 68 29 58 Z" fill={a.hc} strokeWidth="1.6" />}
        {a.beard && <path d="M40 66 Q50 62 60 64 Q56 71 49 71 Q43 71 40 66 Z" fill={skin} stroke="none" />}
        <circle cx="73" cy="52" r="6" fill={skin} /><path d="M72 50 Q76 51 73 55" fill="none" strokeWidth="1.6" />
        <path d={h.front} fill={a.cap || a.hc} />
        {h.shine && <path d={h.shine} fill={a.cap ? "#fff" : a.hs} opacity={a.cap ? 0.35 : 1} stroke="none" />}
        {a.band && <path d="M52 12 Q62 11 68 16 Q61 24 60 32 Q56 27 47 27 Q48 18 52 12 Z" fill={a.band} strokeWidth="1.8" />}
        {dead ? (
          <path d="M33 45 L43 54 M43 45 L33 54 M51 44 L61 53 M61 44 L51 53" fill="none" strokeWidth="3.4" />
        ) : (
          <g>
            <circle cx="38" cy="50" r="7" fill="#fff" strokeWidth="2.2" /><circle cx="38.6" cy="50.4" r="3.6" fill="#0B0B0F" stroke="none" /><circle cx="37.4" cy="49" r="1.3" fill="#fff" stroke="none" />
            {wink ? <path d="M49 50 Q56 45 63 50" fill="none" strokeWidth="3" /> : (
              <g><circle cx="56" cy="49" r="7" fill="#fff" strokeWidth="2.2" /><circle cx="56.6" cy="49.4" r="3.6" fill="#0B0B0F" stroke="none" /><circle cx="55.4" cy="48" r="1.3" fill="#fff" stroke="none" /></g>
            )}
          </g>
        )}
        {a.hair !== "cap" && <path d="M31 41 Q37 36 43 39 M51 37 Q58 33 64 38" fill="none" strokeWidth="3.4" />}
        {a.glasses && <path d="M29 43 h18 v13 h-18 Z M48.500 42 h18 v13 h-18 Z M47 47 h2 M66 46 L72 49" fill="none" strokeWidth="2.4" />}
        <path d="M47 53 L43 61 L48 62" fill="none" strokeWidth="2" />
        <g strokeWidth="2.4">{dead ? <path d="M41 70 Q50 63 58 68" fill="none" /> : MOUTH[a.mouth]}</g>
      </g>
    </g>
  );
}

/** i là số nhân vật, hoặc khóa ảnh trong Photos, hoặc chính ảnh dạng data URI. */
function Face({ i, dead, className = "" }) {
  const photo = typeof i === "string" ? cleanPhoto(i) || Photos.get(i.split(":")[1]) : "";
  const clip = useId();
  if (!photo) return <svg viewBox="0 -4 100 104" className={className} aria-hidden="true"><Bust a={AVATARS[faceIndex(i)]} dead={dead} /></svg>;
  return (
    <svg viewBox="0 -4 100 104" className={className} aria-hidden="true">
      <clipPath id={clip}><rect x="9" y="7" width="82" height="82" rx="24" /></clipPath>
      <rect x="4" y="2" width="92" height="92" rx="29" fill="#fff" />
      <image href={photo} x="9" y="7" width="82" height="82" clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" style={dead ? { filter: "grayscale(1)" } : undefined} />
      <rect x="9" y="7" width="82" height="82" rx="24" fill="none" stroke="#0B0B0F" strokeWidth="3" />
      {dead && <path d="M30 28 L70 68 M70 28 L30 68" stroke="#EF4444" strokeWidth="9" strokeLinecap="round" />}
    </svg>
  );
}

/** Hai nhân vật màn hình chính: gã gian lận giấu mặt nạ và cô thám tử cầm kính lúp. */
function Hero({ className }) {
  const L = { stroke: "#0B0B0F", strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" };
  const torsoL = "M22 90 L43 82 L66 80 L88 90 L104 128 L92 152 L96 190 L18 190 L20 140 L4 128 Z";
  const torsoR = "M20 92 L42 84 L66 82 L86 90 L92 128 L82 136 L84 190 L24 190 L26 136 Z";
  return (
    <svg viewBox="0 0 390 300" className={`hero ${className}`} role="img" aria-label="Kẻ gian lận nháy mắt cầm mặt nạ, đứng cạnh thám tử soi kính lúp">
      <g className="h-girl"><g transform="translate(196 22) scale(1.62)">
        <g fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round"><path d={torsoR} /><path d="M84 92 L102 122 L84 150 L74 140 L84 122 L76 104 Z" /></g>
        <g {...L}>
          <path d="M30 134 L18 156 L24 190 L84 190 L82 134 Z" fill="#0B4AA8" />
          <path d={torsoR} fill="#4A90E2" /><path d="M86 90 L92 128 L82 136 L84 190 L70 190 Q74 130 68 84 Z" fill="#2F74C8" stroke="none" />
          <path d="M42 84 Q54 98 67 82" fill="none" stroke="#0B4AA8" strokeWidth="5" />
          <path d="M91 108 L103 122 L86 150 L74 143 L87 123 L82 112 Z" fill="#B9713F" />
          <path d="M80 87 Q92 92 98 109 L82 118 L75 102 Z" fill="#4A90E2" />
        </g>
        <Bust a={AVATARS[1]} body={false} />
        <g fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round"><path d="M22 92 L4 88 L-1 103 L11 114 L26 122 L36 104 Z" /><circle cx="26" cy="62" r="18" /><path d="M18 78 L8 100" strokeWidth="18" /></g>
        <g {...L}>
          <path d="M22 92 Q12 98 9 112 L26 122 L36 104 Z" fill="#4A90E2" />
          <path d="M11 112 L-1 103 L6 92 L20 104 L25 118 Z" fill="#B9713F" />
          <path d="M19 78 L8 102" stroke="#0B0B0F" strokeWidth="9" /><path d="M19 78 L8 102" stroke="#F59E0B" strokeWidth="4.500" />
          <circle cx="27" cy="60" r="18" fill="#D8ECFF" strokeWidth="6" /><circle cx="27" cy="60" r="18" fill="none" stroke="#F59E0B" strokeWidth="2" />
          <circle cx="28" cy="60" r="12" fill="#fff" strokeWidth="2.4" /><circle cx="29" cy="61" r="6.500" fill="#0B0B0F" stroke="none" /><circle cx="26.500" cy="58" r="2.300" fill="#fff" stroke="none" />
          <path d="M15 52 Q19 45 26 45" fill="none" stroke="#fff" strokeWidth="3" />
          <path d="M2 92 Q-2 88 2 85 Q6 82 14 85 Q20 88 18 94 L14 101 Q8 105 2 100 Z" fill="#B9713F" />
          <path d="M3 90 L13 92 M2 95 L12 97" fill="none" strokeWidth="1.800" />
        </g>
      </g></g>
      <g className="h-boy"><g transform="translate(18 34) scale(1.66)">
        <g fill="#fff" stroke="#fff" strokeWidth="9" strokeLinejoin="round"><path d={torsoL} /><path d="M10 122 L2 90 L16 84 L32 118 Z" /><path className="h-maskbg" d="M-6 58 Q8 52 30 58 Q30 78 18 78 L12 72 L6 78 Q-6 78 -6 58 Z" /></g>
        <g {...L}>
          <path d={torsoL} fill="#0A56C2" />
          <path d="M66 80 L88 90 L104 128 L92 152 L96 190 L76 190 Q82 130 66 80 Z" fill="#083F90" stroke="none" />
          <path d="M43 82 L56 112 L66 80 Z" fill="#fff" /><path d="M56 112 L57 190" fill="none" />
          <path d="M43 82 L30 90 L50 122 L56 112 Z M66 80 L78 88 L64 122 L56 112 Z" fill="#0B4AA8" />
          <path d="M66 156 L84 150 L88 158 L70 166 Z" fill="#083F90" />
        </g>
        <Bust a={AVATARS[0]} body={false} wink />
        <g {...L}>
          <path d="M22 90 L4 128 Q10 142 24 136 L38 108 Z" fill="#0A56C2" /><path d="M8 130 L0 94 L16 90 L30 122 Z" fill="#0A56C2" />
          <path d="M0 97 L17 93 L15 86 L-1 90 Z" fill="#083F90" />
          <g className="h-mask">
            <path d="M-6 58 Q8 52 30 58 Q30 78 18 78 L12 72 L6 78 Q-6 78 -6 58 Z" fill="#EF4444" />
            <path d="M20 57 Q30 58 30 58 Q30 78 18 78 Q24 70 20 57 Z" fill="#B42525" stroke="none" />
            <path d="M-1 65 Q4 61 9 66 Q4 71 -1 65 Z M15 66 Q20 61 26 65 Q21 71 15 66 Z" fill="#fff" strokeWidth="2" />
          </g>
          <path d="M1 88 Q-3 82 2 77 L14 75 Q19 78 17 88 Z" fill="#F7C9A3" /><path d="M6 77 L7 84 M11 76 L12 83" fill="none" strokeWidth="1.800" />
        </g>
      </g></g>
    </svg>
  );
}

/* ───────────────────────── Mảnh giao diện ───────────────────────── */

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bangers&family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap');
.kgl{font-family:'Be Vietnam Pro',system-ui,sans-serif;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
.kgl .comic{font-family:'Bangers','Be Vietnam Pro',Impact,sans-serif;font-weight:400;letter-spacing:.03em;line-height:1.34}
@media (min-width:640px) and (min-height:700px){.kgl .stage{height:min(94%,800px);border:3px solid #26364f;border-radius:32px;background:#0B111D}}
.kgl .noscroll{scrollbar-width:none}.kgl .noscroll::-webkit-scrollbar{display:none}
.kgl .radar{background-image:repeating-radial-gradient(circle at 50% 34%,transparent 0 62px,rgba(74,144,226,.13) 62px 63px),linear-gradient(rgba(74,144,226,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(74,144,226,.055) 1px,transparent 1px);background-size:auto,32px 32px,32px 32px}
.kgl .sticker{border:3px solid #0B0B0F;box-shadow:0 0 0 3px #fff,0 9px 14px rgba(0,0,0,.5)}
.kgl .title{color:#fff;text-shadow:-3px -3px 0 #0B0B0F,3px -3px 0 #0B0B0F,-3px 3px 0 #0B0B0F,3px 3px 0 #0B0B0F,0 -4px 0 #0B0B0F,4px 0 0 #0B0B0F,-4px 0 0 #0B0B0F,0 4px 0 #0B0B0F,0 9px 0 #0A56C2,3px 9px 0 #0A56C2,-3px 9px 0 #0A56C2}
.kgl .p3d{perspective:1100px}.kgl .flip{transform-style:preserve-3d;transition:transform .42s cubic-bezier(.3,1.3,.5,1)}
.kgl .flip.on{transform:rotateY(180deg)}.kgl .side{backface-visibility:hidden;-webkit-backface-visibility:hidden}
.kgl .hold{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.kgl button:focus-visible,.kgl input:focus-visible,.kgl a:focus-visible,.kgl [tabindex]:focus-visible{outline:3px solid #8FC1F5;outline-offset:3px}
@keyframes kglrise{from{opacity:0;transform:translateY(14px)}}.kgl .rise{animation:kglrise .3s ease-out}
@keyframes kglstamp{0%{opacity:0;transform:rotate(-14deg) scale(3.2)}60%{opacity:1;transform:rotate(-14deg) scale(.92)}100%{transform:rotate(-14deg)}}.kgl .stamp{transform:rotate(-14deg);animation:kglstamp .45s .7s both ease-in}
@keyframes kgllate{from{opacity:0}}.kgl .late{animation:kgllate .4s 1.5s both}
@keyframes kglblink{50%{opacity:.35}}.kgl .blink{animation:kglblink .7s infinite}
@keyframes kglbob{50%{transform:translateY(-5px)}}.kgl .bob{animation:kglbob 2.8s ease-in-out infinite}
.kgl .emo{animation:emo 2.4s both ease-out}
@keyframes emo{0%{opacity:0;transform:translateY(24px) scale(.3)}10%{opacity:1;transform:scale(1.2)}18%{transform:none}70%{opacity:1;transform:translateY(-26px)}100%{opacity:0;transform:translateY(-56px)}}
/* Intro: mốc giờ khớp các phách mạnh của bài nhạc (1,94s bật đèn, 5,8s sáng hẳn, 6,3s gỡ mặt nạ, 8,0s đóng chữ). */
.kgl .intro .i-w1,.kgl .intro .i-w2,.kgl .intro .i-w3,.kgl .intro .i-tag,.kgl .intro footer,.kgl .intro .i-gear{opacity:0}
.kgl .intro .hero{clip-path:circle(0 at 0 0)}
.kgl .intro .h-mask,.kgl .intro .h-girl,.kgl .intro .h-boy{transform-box:fill-box}
.kgl .intro .h-mask{transform-origin:center;transform:translate(35px,-17px) scale(1.42)}
.kgl .intro .h-maskbg{opacity:0}
.kgl .intro .h-girl,.kgl .intro .h-boy{transform-origin:50% 100%}
.kgl .intro.run .hero{animation:ibeam 5s 1.94s both cubic-bezier(.5,0,.3,1)}
@keyframes ibeam{0%{clip-path:circle(0 at var(--gx) var(--gy))}3%,18%{clip-path:circle(var(--r) at var(--gx) var(--gy))}30%{clip-path:circle(var(--r) at var(--mx) var(--ly))}42%{clip-path:circle(var(--r) at var(--bx) var(--by))}50%{clip-path:circle(var(--r) at var(--b2) var(--by))}58%,77%{clip-path:circle(var(--r) at var(--bx) var(--by))}84%,100%{clip-path:circle(150% at var(--bx) var(--by))}}
.kgl .intro.run .i-ring{animation:iring 5s 1.94s both cubic-bezier(.5,0,.3,1)}
@keyframes iring{0%{opacity:0;transform:translate(var(--gx),var(--gy)) scale(.1)}3%,18%{opacity:1;transform:translate(var(--gx),var(--gy))}30%{transform:translate(var(--mx),var(--ly))}42%{transform:translate(var(--bx),var(--by))}50%{transform:translate(var(--b2),var(--by))}58%{transform:translate(var(--bx),var(--by))}77%{opacity:1;transform:translate(var(--bx),var(--by))}84%,100%{opacity:0;transform:translate(var(--bx),var(--by)) scale(5)}}
.kgl .intro.run .h-girl,.kgl .intro.run .h-boy{animation:ipop .55s 5.8s both cubic-bezier(.3,1.6,.5,1)}.kgl .intro.run .h-boy{animation-delay:5.86s}
@keyframes ipop{0%{transform:scale(1)}35%{transform:scale(1.07,.93)}65%{transform:scale(.97,1.05)}100%{transform:none}}
.kgl .intro.run .h-mask{animation:imask .62s 6.3s both cubic-bezier(.4,0,.3,1)}
@keyframes imask{0%{transform:translate(35px,-17px) scale(1.42)}45%{transform:translate(8px,-50px) scale(1.25) rotate(-150deg)}85%{transform:translate(0,5px) scale(1) rotate(-368deg)}100%{transform:translate(0,0) scale(1) rotate(-360deg)}}
.kgl .intro.run .h-maskbg{animation:iin .1s 6.86s both}
.kgl .intro .i-eyes g{transform-box:fill-box;transform-origin:center}
.kgl .intro .i-blink{animation:iblink 2.6s infinite}.kgl .intro .i-blink.b{animation-delay:.35s}
@keyframes iblink{0%,8%{transform:scaleY(.06)}12%,50%{transform:none}54%{transform:scaleY(.06)}58%,100%{transform:none}}
.kgl .intro.run .i-lookr{animation:ilookr 1.9s both}.kgl .intro.run .i-lookl{animation:ilookl 1.9s both}
@keyframes ilookr{0%,30%{transform:none}42%,100%{transform:translate(5px,0)}}@keyframes ilookl{0%,48%{transform:none}60%,100%{transform:translate(-5px,0)}}
.kgl .intro.run .i-eyes{animation:iout .08s 5.8s both}
.kgl .intro.run .i-flash{animation:iflash .5s 5.78s both}@keyframes iflash{0%{opacity:0}18%{opacity:.9}100%{opacity:0}}
.kgl .intro.run .i-burst{animation:iburst .7s 5.8s both ease-out}@keyframes iburst{0%{opacity:0;transform:scale(.5)}15%{opacity:1}100%{opacity:0;transform:scale(1.7)}}
.kgl .intro.run .i-w1{animation:islam .3s 7.9s both ease-in}.kgl .intro.run .i-w2{animation:islam .3s 8.06s both ease-in}.kgl .intro.run .i-w3{animation:islam .3s 8.22s both ease-in}
@keyframes islam{0%{opacity:0;transform:scale(2.1) rotate(8deg)}40%{opacity:1}72%{transform:scale(.9)}100%{opacity:1;transform:none}}
.kgl .intro.run .i-shake{animation:ishake .3s 8.44s}@keyframes ishake{20%{transform:translate(-5px,3px)}40%{transform:translate(5px,-3px)}60%{transform:translate(-3px,-2px)}80%{transform:translate(2px,2px)}}
.kgl .intro.run .i-tag{animation:itag .4s 8.6s both}.kgl .intro.run footer{animation:iup .45s 8.85s both cubic-bezier(.3,1.4,.5,1)}.kgl .intro.run .i-gear{animation:iin .3s 9s both}
@keyframes itag{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes iup{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}@keyframes iin{from{opacity:0}to{opacity:1}}@keyframes iout{from{opacity:1}to{opacity:0}}
@media (prefers-reduced-motion:reduce){.kgl .intro.run .i-shake,.kgl .intro.run .i-flash{animation:none}.kgl .emos .emo.emo{animation:none!important}.kgl *:not(.intro.run *){animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

const GLASS = "bg-slate-900/75 backdrop-blur-xl border border-white/10 rounded-2xl";
const FIELD = "w-full h-12 rounded-xl bg-[#060A12] border-2 border-slate-600 px-3 text-base text-white placeholder:text-slate-500";

function Btn({ kind = "main", className = "", children, onClick, ...rest }) {
  const look = {
    main: "sticker bg-[#F59E0B] text-[#0B0B0F]",
    red: "sticker bg-[#EF4444] text-white",
    green: "sticker bg-[#10B981] text-[#0B0B0F]",
    blue: "sticker bg-[#0A56C2] text-white",
    ghost: "bg-slate-800 text-slate-100 border border-white/15",
  }[kind];
  return (
    <button
      type="button"
      onClick={(e) => { Sound.unlock(); Sound.tap(); onClick?.(e); }}
      className={`min-h-[52px] rounded-2xl active:scale-95 transition-transform px-4 text-[17px] font-extrabold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:active:scale-100 ${look} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

const IconBtn = ({ label, children, className = "", ...rest }) => (
  <button type="button" aria-label={label} title={label} className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center text-slate-200 active:scale-95 transition-transform ${className}`} {...rest}>{children}</button>
);

const ROLE_NAME = { honest: "Người Trung Thực", cheat: "Kẻ Gian Lận", white: WHITE, clown: CLOWN };
const OpenSettings = React.createContext(() => {});
const Gear = ({ className = "" }) => {
  const open = React.useContext(OpenSettings);
  return <IconBtn label="Cài đặt" className={className} onClick={() => { Sound.unlock(); Sound.tap(); open(); }}><Settings size={22} /></IconBtn>;
};

/** Khung một màn hình: đầu, thân co giãn, nút bấm luôn ở đáy trong tầm ngón cái. */
const Screen = ({ top, children, foot, center }) => (
  <div className="relative z-10 h-full flex flex-col max-w-md mx-auto w-full px-4" style={{ paddingTop: "max(10px,env(safe-area-inset-top))", paddingBottom: "max(16px,env(safe-area-inset-bottom))" }}>
    {top}
    <main className={`noscroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden -mx-4 px-4 py-2 flex flex-col ${center ? "justify-center" : ""}`}>{children}</main>
    {foot && <footer className="shrink-0 pt-3 flex flex-col gap-3.5">{foot}</footer>}
  </div>
);

/** Việc làm được với một người chơi khác: ẩn, báo cáo, trao quyền chủ phòng. */
const People = React.createContext(null);
const muteKey = (p) => p.pid || p.id;
function PlayerActions({ p, crown }) {
  const people = React.useContext(People);
  if (!people || !p) return null;
  const off = people.muted.includes(muteKey(p));
  return (
    <div className="mt-4 flex flex-col gap-2">
      {crown && people.crown && p.connected && !p.host && <Btn onClick={() => people.crown(p.id)}><Crown size={20} />Trao quyền chủ phòng</Btn>}
      <div className="flex gap-2">
        <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={() => people.mute(p)}>{off ? <Eye size={18} /> : <EyeOff size={18} />}{off ? "Hiện lại" : "Ẩn chat và ảnh"}</Btn>
        <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={() => people.report(p)}><Flag size={18} />Báo cáo</Btn>
      </div>
    </div>
  );
}

const REPORT_REASONS = [["chat", "Lời lẽ xúc phạm"], ["photo", "Ảnh không phù hợp"], ["name", "Tên không phù hợp"], ["cheat", "Phá ván hoặc gian lận"], ["other", "Lý do khác"]];
function ReportSheet({ p, view, onSent, onClose }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    setBusy(true); setError("");
    try {
      const lines = [...view.clues, ...view.chat, ...(view.ghost || [])].filter((c) => c.id === p.id && c.text).map((c) => c.text).slice(-10);
      await Cloud.call("POST", "/report", { room: view.rid, pid: p.pid, name: p.name, reason, note, lines });
      onSent();
    } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <Sheet title={`Báo cáo ${p.name}`} onClose={onClose}>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Lý do">
        {REPORT_REASONS.map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={reason === k} onClick={() => setReason(k)} className={`min-h-[48px] px-4 rounded-xl text-left font-semibold border-2 ${reason === k ? "border-[#F59E0B] bg-slate-800" : "border-transparent bg-slate-800/60"}`}>{label}</button>
        ))}
        <input id="note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Ghi thêm (không bắt buộc)" aria-label="Ghi thêm" autoComplete="off" className={`${FIELD} shrink-0 mt-1`} />
        <p className="text-[13px] text-slate-400">Quản trị viên sẽ thấy tên, lý do và 10 câu gần nhất của người này.</p>
        {error && <Alert onClose={() => setError("")}>{error}</Alert>}
        <Btn kind="red" disabled={!reason || busy} onClick={send}>{busy ? <Loader2 className="animate-spin" /> : <Flag size={20} />}Gửi báo cáo</Btn>
      </div>
    </Sheet>
  );
}

const Sheet = ({ title, onClose, children }) => (
  <div className="absolute inset-0 z-40 bg-black/70 flex items-end justify-center" onClick={onClose}>
    <div role="dialog" aria-label={title} className="rise w-full max-w-md max-h-[88%] overflow-y-auto noscroll bg-slate-900 border-t-[3px] border-white rounded-t-3xl p-5 pb-8" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-3"><h2 className="comic text-2xl">{title}</h2><IconBtn label="Đóng" onClick={onClose}><X /></IconBtn></div>
      {children}
    </div>
  </div>
);

function useCountdown(view) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  if (view.remain == null) return null;
  return Math.max(0, Math.min(view.total * 1000, view.at + view.remain - now)) / 1000;
}

/** Vòng cung đếm ngược phát sáng: xanh, vàng, rồi đỏ nhấp nháy dưới 10 giây. */
function Ring({ view, size = 64 }) {
  const left = useCountdown(view);
  const sec = left == null ? null : Math.ceil(left);
  const hotAt = view.total > 10 ? 10 : 4;
  const hot = left != null && left < hotAt;
  useEffect(() => { if (sec && sec <= hotAt) Sound.tick(sec <= 3); }, [sec, hotAt]);
  if (left == null) return null;
  const part = left / view.total;
  const color = hot ? "#EF4444" : part > 0.5 ? "#10B981" : "#F59E0B";
  const C = 2 * Math.PI * 42;
  const label = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : sec;
  return (
    <div className={`relative shrink-0 ${hot ? "blink" : ""}`} style={{ width: size, height: size }} role="timer" aria-label={`Còn ${sec} giây`}>
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" style={{ filter: `drop-shadow(0 0 5px ${color})` }}>
        <circle cx="50" cy="50" r="42" fill="#0B0F1A" stroke="#1E293B" strokeWidth="10" />
        <circle cx="50" cy="50" r="42" fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - part)} style={{ transition: "stroke-dashoffset .2s linear, stroke .3s" }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-extrabold tabular-nums text-white" style={{ fontSize: size * (sec >= 60 ? 0.25 : 0.34) }}>{label}</span>
    </div>
  );
}

/** Thẻ Hồ Sơ Mật: nhấn giữ 0,5 giây để quét vân tay, thả tay là úp lại ngay. */
function SecretCard({ word, clown, name, avatar, className = "" }) {
  const [holding, setHolding] = useState(false);
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  const start = (e) => {
    if (e.button) return;
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* bàn phím */ }
    if (holding || !word) return;
    Sound.unlock();
    Sound.scan();
    setHolding(true);
    timer.current = setTimeout(() => { setOpen(true); Sound.open(); buzz(40); }, 500);
  };
  const stop = () => { clearTimeout(timer.current); setHolding(false); setOpen(false); };
  useEffect(() => {
    const hide = () => document.hidden && stop();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", stop);
    return () => { stop(); document.removeEventListener("visibilitychange", hide); window.removeEventListener("blur", stop); };
  }, []);
  const white = word === WHITE;
  const isKey = (e) => e.key === " " || e.key === "Enter";
  return (
    <div className={`p3d w-full max-w-[290px] mx-auto ${className}`}>
      <div
        role="button" tabIndex={0} aria-label="Nhấn giữ để xem từ khóa bí mật" data-testid="secret"
        className={`hold flip relative w-full h-full cursor-pointer rounded-3xl ${open ? "on" : ""}`}
        onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(e); } }} onKeyUp={(e) => isKey(e) && stop()} onBlur={stop}
      >
        <div className="side sticker absolute inset-0 rounded-3xl bg-[#0A56C2] overflow-hidden flex flex-col items-center justify-between p-4">
          <div className="absolute inset-y-0 right-0 w-1/4 bg-[#083F90]" />
          <div className="relative w-full flex items-center gap-2">
            <Face i={avatar} className="w-12 h-12" /><b className="truncate text-lg">{name}</b>
          </div>
          <div className="relative comic text-[34px] title">Hồ sơ mật</div>
          <div className="relative w-28 h-28 rounded-2xl bg-[#090D16] border-[3px] border-[#0B0B0F] grid place-items-center overflow-hidden">
            <Fingerprint size={84} strokeWidth={1.4} className="text-slate-600" />
            <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ height: holding ? "100%" : "0%", transition: holding ? "height .5s linear" : "height .12s" }}>
              <div className="absolute bottom-0 inset-x-0 h-28 grid place-items-center bg-[#F59E0B]/20 border-t-2 border-[#F59E0B]"><Fingerprint size={84} strokeWidth={1.4} className="text-[#F59E0B]" /></div>
            </div>
          </div>
          <div className="relative w-full">
            <div className="h-2.5 rounded-full bg-[#090D16] overflow-hidden"><div className="h-full bg-[#F59E0B]" style={{ width: holding ? "100%" : "0%", transition: holding ? "width .5s linear" : "width .12s" }} /></div>
            <p className="text-center font-bold mt-2 text-[15px]">{holding ? "Đang quét vân tay…" : "Nhấn giữ để mở"}</p>
          </div>
        </div>
        <div className="side sticker absolute inset-0 rounded-3xl bg-[#DCEBFC] text-[#0B0B0F] flex flex-col items-center justify-center gap-3 p-5 text-center" style={{ transform: "rotateY(180deg)" }}>
          <p className="font-bold text-[#0B4AA8]">{open && white ? "Vai của bạn" : "Từ khóa của bạn"}</p>
          <p className="comic text-[42px] break-words max-w-full" data-testid="word">{open ? word : ""}</p>
          <p className="text-sm font-medium text-slate-700">{open && white ? "Bạn không có từ khóa. Nghe mọi người gợi ý rồi nói như thể bạn cũng có. Bị loại thì được đoán từ một lần, trúng là thắng." : open && clown ? <><b className="block text-base text-[#6B21A8]">Bạn là {CLOWN}</b>Đây là từ của Người Trung Thực. Hãy làm cả bàn nghi ngờ, bị bầu loại là bạn thắng.</> : "Không ai biết mình ở phe nào. Nghe kỹ rồi tự suy ra."}</p>
        </div>
      </div>
    </div>
  );
}

const ROLE_LOOK = { cheat: "bg-[#EF4444] text-white", honest: "bg-[#10B981] text-[#0B0B0F]", white: "bg-white text-[#0B0B0F]", clown: "bg-[#C084FC] text-[#0B0B0F]" };
const ROLE_TEXT = { cheat: "text-[#FF8A8A]", honest: "text-[#34D399]", white: "text-white", clown: "text-[#D3A6FF]" };
const RoleTag = ({ role }) => <span className={`inline-block rounded-lg px-2 py-0.5 text-[13px] font-extrabold ${ROLE_LOOK[role]}`}>{ROLE_NAME[role]}</span>;

/** Lưới người chơi dùng chung cho phòng chờ, thảo luận và bỏ phiếu. */
function Grid({ players, me, tag, onKick, compact }) {
  const [who, setWho] = useState(null);
  const picked = players.find((p) => p.id === who);
  const many = compact || players.length > 9;
  return (<>
    {picked && (
      <Sheet title={picked.name} onClose={() => setWho(null)}>
        <Face i={picked.avatar} className="w-32 h-32 mx-auto" />
        <PlayerActions p={picked} crown />
      </Sheet>
    )}
    <div className={`grid gap-2 ${many ? "grid-cols-4" : "grid-cols-3"}`}>
      {players.map((p) => {
        const out = p.inGame && !p.isAlive;
        return (
          <div key={p.id} className="relative rounded-2xl border-[3px] px-1 pt-1 pb-1.5 text-center bg-slate-900/75 border-white/10">
            {p.id !== me && <button type="button" aria-label={`Xem ${p.name}`} onClick={() => { Sound.tap(); setWho(p.id); }} className="absolute inset-0 rounded-2xl" />}
            <Face i={p.avatar} dead={out} className={`mx-auto ${compact ? "w-11 h-11" : many ? "w-14 h-14" : "w-16 h-16"} ${out || !p.connected ? "grayscale opacity-60" : ""}`} />
            <div className="font-bold text-[13px] leading-tight truncate">{p.name}</div>
            <div className="text-[12px] leading-tight h-4 truncate text-slate-300">{!p.connected ? "Mất mạng" : tag?.(p) || (p.id === me ? "Bạn" : "")}</div>
            {p.host && <Crown size={18} className="absolute top-1 left-1 text-[#F59E0B] fill-[#F59E0B]" aria-label="Chủ phòng" />}
            {onKick && !p.host && <button type="button" aria-label={`Xóa ${p.name}`} onClick={() => onKick(p.id)} className="absolute -top-1 -right-1 w-9 h-9 grid place-items-center"><span className="w-6 h-6 rounded-full bg-slate-700 grid place-items-center"><X size={14} /></span></button>}
          </div>
        );
      })}
    </div>
  </>);
}

const Stepper = ({ label, value, onDown, onUp, canDown, canUp }) => (
  <div className="flex items-center justify-between">
    <div className="font-semibold">{label}</div>
    <div className="flex items-center rounded-xl bg-slate-800">
      <IconBtn label={`Giảm ${label}`} disabled={!canDown} onClick={onDown} className="disabled:opacity-30"><Minus size={20} /></IconBtn>
      <b className="w-[76px] text-center whitespace-nowrap">{value}</b>
      <IconBtn label={`Tăng ${label}`} disabled={!canUp} onClick={onUp} className="disabled:opacity-30"><Plus size={20} /></IconBtn>
    </div>
  </div>
);

const Alert = ({ children, onClose }) => (
  <div role="alert" className="rise shrink-0 rounded-2xl bg-[#3A1015] border-2 border-[#EF4444] p-3 flex gap-2 items-start text-[15px] font-medium">
    <AlertTriangle size={20} className="shrink-0 mt-0.5 text-[#FF8A8A]" /><span className="flex-1">{children}</span>
    {onClose && <button type="button" aria-label="Đóng thông báo" className="p-1 -m-1" onClick={onClose}><X size={18} /></button>}
  </div>
);

const Switch = ({ id, label, note, on, onChange }) => (
  <button type="button" id={id} role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full min-h-[48px] flex items-center gap-3 text-left">
    <span className="flex-1"><b className="block font-semibold">{label}</b>{note && <span className="block text-[13px] text-slate-400">{note}</span>}</span>
    <span className={`w-14 h-8 rounded-full p-1 transition-colors ${on ? "bg-[#10B981]" : "bg-slate-700"}`}><span className={`block w-6 h-6 rounded-full bg-white transition-transform ${on ? "translate-x-6" : ""}`} /></span>
  </button>
);

/** Cài đặt cá nhân, mở được cả giữa ván. Ván vẫn chạy trong lúc mở. */
function SettingsSheet({ onAdmin, onProfile, playing, prefs, setPref, onRules, onLeave, onIntro, onClose }) {
  const mode = accountMode();
  const mine = readProfile();
  const canBuzz = typeof navigator !== "undefined" && !!navigator.vibrate;
  return (
    <Sheet title="Cài đặt" onClose={onClose}>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={onProfile} disabled={playing} className="min-h-[60px] rounded-2xl bg-slate-800 px-3 py-1.5 flex items-center gap-3 text-left disabled:opacity-60">
          <Face i={mine.photo || mine.avatar} className="w-12 h-12 shrink-0" />
          <span className="flex-1 min-w-0"><b className="block">Tài khoản</b><span className="block text-[13px] text-slate-300 truncate">{playing ? "Đổi được khi hết ván" : !mode ? "Đăng nhập hoặc tạo tài khoản" : mode === "user" ? mine.name : `${mine.name}, đang chơi khách`}</span></span>
          {!playing && <ChevronRight className="shrink-0 text-slate-400" />}
        </button>
        {onAdmin && <Btn kind="blue" onClick={onAdmin}><ShieldCheck size={20} />Quản trị</Btn>}
        <label htmlFor="volume" className="min-h-[48px] flex items-center gap-3">
          <span className="font-semibold w-[84px] shrink-0">Âm lượng</span>
          {prefs.vol > 0 ? <Volume2 size={20} className="shrink-0" /> : <VolumeX size={20} className="shrink-0 text-slate-400" />}
          <input id="volume" type="range" min="0" max="100" step="5" value={prefs.vol} onChange={(e) => setPref({ vol: Number(e.target.value) })} onPointerUp={() => Sound.open()} onKeyUp={() => Sound.open()} className="flex-1 min-w-0 h-11 accent-[#F59E0B]" />
          <span className="w-9 text-right font-bold tabular-nums">{prefs.vol}</span>
        </label>
        <Switch id="music" label="Nhạc nền" note="Mở đầu, trong ván và lúc bỏ phiếu" on={prefs.music} onChange={(music) => setPref({ music })} />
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

const Rules = ({ onClose }) => (
  <Sheet title="Cách chơi" onClose={onClose}>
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
  </Sheet>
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

function Home({ onCreate, onFind, onRules, onDev, error, clearError }) {
  return (
    <Screen
      foot={<>
        {error && <Alert onClose={clearError}>{error}</Alert>}
        <Btn onClick={onCreate}><Plus size={22} />Tạo phòng</Btn>
        <Btn kind="blue" onClick={onFind}><Search size={22} />Tìm phòng</Btn>
        <div className="flex flex-wrap justify-center gap-x-7">
          {[["Cách chơi", BookOpen, onRules], ["Người phát triển", CodeXml, onDev]].map(([label, Icon, open]) => (
            <button key={label} type="button" onClick={open} className="min-h-[44px] font-bold text-slate-200 whitespace-nowrap inline-flex items-center justify-center gap-2"><Icon size={18} className="max-[340px]:hidden" />{label}</button>
          ))}
        </div>
      </>}
    >
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center pt-8">
        <h1 className="comic title text-center -rotate-3 text-[clamp(58px,19vw,84px)] max-[340px]:text-[44px] max-[340px]:mt-3 shrink-0" style={{ lineHeight: 1.05 }}><span className="i-w1 inline-block">Kẻ</span> <span className="i-w2 inline-block">Gian</span> <span className="i-w3 inline-block">Lận</span></h1>
        <p className="i-tag text-lg font-semibold text-[#BBD9FA] text-center mt-1 shrink-0">Ai đang nói dối giữa chúng ta?</p>
        <Hero className="w-full flex-1 min-h-[160px] max-h-[380px] mt-2" />
      </div>
    </Screen>
  );
}

const TopBar = ({ onBack, title, children }) => (
  <header className="shrink-0 h-12 flex items-center gap-1">
    {onBack && <IconBtn label="Quay lại" onClick={onBack} className="-ml-2"><ArrowLeft /></IconBtn>}
    <h1 className="comic text-2xl flex-1 truncate">{title}</h1>{children}<Gear className="-mr-2" />
  </header>
);

/* ───────────────────────── Tài khoản, hoặc chơi khách ───────────────────────── */

/** "user": đang đăng nhập, có ảnh riêng và được xếp hạng. "guest": chơi khách. "": chưa chọn. */
const accountMode = () => { const m = local.get("acct", ""); return m === "user" && !Accounts.who() ? "" : m; };
const guestName = () => { let n = cleanName(local.get("gname", "")); if (!n) { n = `Khách ${100 + rnd(900)}`; local.set("gname", n); local.set("gavatar", rnd(12)); } return n; };
const readProfile = (mode = accountMode()) => (mode === "user"
  ? { name: cleanName(own.get("name", "")), avatar: faceIndex(own.get("avatar", 0)), photo: cleanPhoto(own.get("photo", "")), pid: myPid() }
  : { name: guestName(), avatar: faceIndex(local.get("gavatar", 0)), photo: "", pid: "" });
function useProfile(mode) {
  const user = mode === "user";
  const [start] = useState(() => readProfile(mode));
  const [name, setName] = useState(start.name);
  const [avatar, setAvatar] = useState(start.avatar);
  const [photo, setPhoto] = useState(start.photo);
  const long = words(name).length > NAME_WORDS;
  const rude = hasBad(name);
  return {
    user, rude, name, setName, avatar, photo, setPhoto, long, ok: !!cleanName(name) && !long && !rude,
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
          <Face i={me.photo || me.avatar} className={`${small ? "w-28 h-28" : "w-36 h-36"} mx-auto`} />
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
        <Hero className="w-full flex-1 min-h-[120px] max-h-[340px]" />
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
        {fresh && <p className="text-center text-[13px] text-slate-400">Quên mật khẩu thì không lấy lại được.</p>}
      </form>
    </Sheet>
  );
}

/** Cài đặt, mục Tài khoản. start: "login" | "register" | "user" | "guest". */
function AccountSheet({ start, onSave, onClose }) {
  const [step, go] = useState(start);
  if (step === "user" || step === "guest") return <ProfileForm key={step} mode={step} go={go} onSave={onSave} onClose={onClose} />;
  const done = (kind) => {
    if (kind !== "password") onSave(readProfile());
    if (kind === "login" || kind === "delete") onClose(); else go("user");
  };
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
          <button key={x.code} type="button" data-testid="room" disabled={x.n >= MAX_PLAYERS} onClick={() => onPick(x.code)} className={`${GLASS} shrink-0 p-2 pr-4 flex items-center gap-3 text-left disabled:opacity-50`}>
            <Face i={x.avatar} className="w-14 h-14 shrink-0" />
            <span className="flex-1 min-w-0"><b className="block truncate">Phòng của {x.host}</b><span className="block text-[14px] text-slate-300">{x.n}/{MAX_PLAYERS} người, {x.n >= MAX_PLAYERS ? "đã đủ" : x.playing ? "đang chơi" : "đang chờ"}</span></span>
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

function OnlineSetup({ mode, onAccount, create, code0, onBack, onCreate, onJoin, error, clearError, joining }) {
  const me = useProfile("guest");
  const mine = mode === "user" ? readProfile("user") : null;
  const [code, setCode] = useState(code0 || "");
  const [open, setOpen] = useState(() => local.get("open", true));
  const ok = mine ? !!mine.name : me.ok;
  const go = (fn) => fn(mine || me.save(), code);
  return (
    <Screen
      top={<TopBar onBack={onBack} title={create ? "Tạo phòng" : "Vào phòng"} />}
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
            <Face i={mine.photo || mine.avatar} className="w-40 h-40" />
            <b className="text-2xl mt-2 max-w-full truncate" data-testid="who">{mine.name}</b>
            <span className="min-h-[32px] inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#BBD9FA]"><Pencil size={15} />Sửa tài khoản</span>
          </button>
        ) : <>
          <ProfileEdit me={me} />
          <button type="button" onClick={onAccount} className="min-h-[44px] -my-2 font-bold text-[#BBD9FA]">{Accounts.any() ? "Đăng nhập" : "Tạo tài khoản để dùng ảnh riêng"}</button>
        </>}
        {create && <Switch id="open-room" label="Hiện trong Tìm phòng" note={open ? "Ai cũng thấy và vào được" : "Chỉ vào được bằng mã"} on={open} onChange={(v) => { setOpen(v); local.set("open", v); }} />}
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

function Lobby({ view, me, isHost, ctl, hint, setHint, apiKey, setApiKey, onLeave }) {
  const [copied, setCopied] = useState("");
  const n = view.players.length;
  const live = view.players.filter((p) => p.connected).length;
  const s = view.settings;
  const link = /^https?:/.test(window.location.protocol) ? `${window.location.origin}${window.location.pathname}#${view.code}` : "";
  const invite = async () => {
    const text = `Vào phòng ${view.code} chơi Kẻ Gian Lận nào!`;
    try {
      if (link && navigator.share) { await navigator.share({ title: "Kẻ Gian Lận", text, url: link }); return; }
      await navigator.clipboard.writeText(link ? `${text} ${link}` : view.code);
      setCopied("Đã chép lời mời");
    } catch (e) { if (e?.name !== "AbortError") setCopied("Đọc mã cho bạn bè nhé"); }
    setTimeout(() => setCopied(""), 2200);
  };
  const mi = MINUTES.indexOf(s.minutes);
  const vi = VOTE_SECONDS.indexOf(s.voteSec);
  const [setup, setSetup] = useState(false);
  const [ranks, setRanks] = useState(false);
  const [sure, setSure] = useState(false);
  const top = view.players.filter((p) => p.rank === 1);
  return (
    <Screen
      top={<TopBar title="Phòng chờ" onBack={onLeave}><span className="flex items-center gap-1.5 font-bold text-slate-200" aria-label={`${n} người chơi`}><Users size={18} />{n}</span></TopBar>}
      foot={isHost ? <>
        {(ctl.keyError || view.error) && <Alert onClose={() => ctl.clearError()}>{ctl.keyError || view.error}</Alert>}
        {view.needKey && <OwnKey value={apiKey} onChange={setApiKey} />}
        <Btn disabled={live < MIN_PLAYERS || view.busy} onClick={() => ctl.start()}>
          {live < MIN_PLAYERS ? `Cần thêm ${MIN_PLAYERS - live} người` : <><Sparkles size={22} />Bắt đầu ván mới</>}
        </Btn>
      </> : <>
        {view.error && <Alert>{view.error}</Alert>}
        <div className={`${GLASS} min-h-[52px] grid place-items-center font-bold text-slate-200`}>Chờ chủ phòng bắt đầu…</div>
      </>}
    >
      <div className="flex-1 flex flex-col justify-center gap-5 pb-1">
        <button type="button" onClick={invite} className="sticker shrink-0 rounded-2xl bg-[#0A56C2] flex items-center px-4 py-2 mx-1 mt-1 active:scale-95 transition-transform text-left">
          <span className="flex-1"><span className="block text-[13px] font-semibold text-[#CFE4FC]">{copied || "Mã phòng, chạm để mời"}</span><span className="comic text-[34px] tracking-[.18em]" data-testid="code">{view.code}</span></span>
          {link ? <Share2 /> : <Copy />}
        </button>
        <Grid compact players={view.players} me={me} onKick={isHost ? ctl.kick : null} tag={(p) => (p.score ? `${p.score} điểm` : "")} />
        {view.games > 0 && (
          <button type="button" onClick={() => { setSure(false); setRanks(true); }} className={`${GLASS} shrink-0 px-4 min-h-[52px] py-2 flex items-center gap-3 text-left`}>
            <Trophy size={20} className="shrink-0 text-[#F59E0B]" />
            <span className="flex-1 min-w-0"><b className="block">Bảng xếp hạng</b><span className="block truncate text-[14px] text-slate-300">Sau {view.games} ván, {top.length > 1 ? `${top.length} người đồng hạng nhất` : `${top[0]?.name} dẫn đầu`}</span></span>
            <ChevronRight className="shrink-0 text-slate-400" />
          </button>
        )}
        <button type="button" disabled={!isHost} onClick={() => setSetup(true)} className={`${GLASS} shrink-0 px-4 py-3 flex items-center gap-3 text-left`}>
          <span className="flex-1 min-w-0"><b className="block">{s.cheats} Kẻ Gian Lận{withWhite(s, n) ? `, 1 ${WHITE}` : ""}{withClown(s, n) ? `, 1 ${CLOWN}` : ""}</b><span className="block text-[14px] text-slate-300">{s.waves} đợt gợi ý, tranh luận {s.minutes} phút, bỏ phiếu {s.voteSec} giây</span>{isHost && <span className="block text-[14px] text-slate-300 truncate">Chủ đề: {hint.trim() || "AI tự nghĩ"}</span>}<span className="block text-[14px] text-slate-300">{s.open ? "Phòng công khai" : "Phòng riêng, vào bằng mã"}</span></span>
          {isHost && <span className="font-bold text-[#F59E0B]">Chỉnh</span>}
        </button>
      </div>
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
            <Stepper label="Kẻ Gian Lận" value={`${s.cheats} người`} canDown={s.cheats > 1} canUp={s.cheats < maxCheats(Math.max(3, n), s)} onDown={() => ctl.settings({ cheats: s.cheats - 1 })} onUp={() => ctl.settings({ cheats: s.cheats + 1 })} />
            <Switch id="white" label={WHITE} note={s.white && n < MIN_WHITE ? `Cần từ ${MIN_WHITE} người mới có vai này` : "Không có từ, đoán theo người khác"} on={s.white} onChange={(white) => ctl.settings({ white })} />
            <Switch id="clown" label={CLOWN} note={s.clown && n < MIN_CLOWN ? `Cần từ ${MIN_CLOWN} người mới có vai này` : "Thắng nếu bị cả bàn bầu loại"} on={s.clown} onChange={(clown) => ctl.settings({ clown })} />
            <Stepper label="Số đợt gợi ý" value={`${s.waves} đợt`} canDown={s.waves > 1} canUp={s.waves < MAX_WAVES} onDown={() => ctl.settings({ waves: s.waves - 1 })} onUp={() => ctl.settings({ waves: s.waves + 1 })} />
            <Stepper label="Tranh luận chung" value={`${s.minutes} phút`} canDown={mi > 0} canUp={mi < MINUTES.length - 1} onDown={() => ctl.settings({ minutes: MINUTES[mi - 1] })} onUp={() => ctl.settings({ minutes: MINUTES[mi + 1] })} />
            <Stepper label="Thời gian bỏ phiếu" value={`${s.voteSec} giây`} canDown={vi > 0} canUp={vi < VOTE_SECONDS.length - 1} onDown={() => ctl.settings({ voteSec: VOTE_SECONDS[vi - 1] })} onUp={() => ctl.settings({ voteSec: VOTE_SECONDS[vi + 1] })} />
            <Switch id="open-room" label="Hiện trong Tìm phòng" note={s.open ? "Ai cũng thấy và vào được" : "Chỉ vào được bằng mã"} on={s.open} onChange={(open) => ctl.settings({ open })} />
            <input id="topic-hint" value={hint} maxLength={60} onChange={(e) => setHint(e.target.value)} placeholder="Chủ đề (để trống cho AI tự nghĩ)" aria-label="Chủ đề gợi ý" autoComplete="off" className={`${FIELD} shrink-0`} />
            <Btn className="sticky bottom-0" onClick={() => setSetup(false)}>Xong</Btn>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}

const PhaseBar = ({ view, title, sub }) => (
  <header className="shrink-0 flex items-center gap-3 py-1">
    <Gear className="-ml-2" />
    <div className="flex-1 min-w-0"><h1 className="comic text-[26px] truncate">{title}</h1><p className="text-[14px] text-slate-300 truncate">{sub}</p></div>
    <Ring view={view} />
  </header>
);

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

const Spectate = ({ view, text, me }) => (
  <Screen top={<PhaseBar view={view} title="Đang quan sát" sub={text} />} center><Grid players={view.players.filter((p) => p.inGame)} me={me} /></Screen>
);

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
            <li key={id} ref={on ? active : null} aria-current={on || undefined}>
              <button type="button" onClick={() => { Sound.tap(); onOpen(id); }} className={`w-full h-full text-left rounded-xl border-[3px] pl-1 pr-2 py-1 flex items-center gap-1.5 min-h-[56px] active:scale-[.98] transition-transform ${on ? "border-[#F59E0B] bg-slate-800" : c ? "border-transparent bg-[#DCEBFC] text-[#0B0B0F]" : "border-dashed border-slate-700 text-slate-400"}`}>
                <Face i={p?.avatar} dead={p && !p.isAlive} className="w-9 h-9 shrink-0" />
                <span className="min-w-0 leading-tight">
                  <b className="block text-[13px] truncate">{id === me ? "Bạn" : p?.name || "Đã rời"}</b>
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

/** Mặt cảm xúc tự vẽ, cùng nét viền đen và viền trắng với nhân vật. */
function Emote({ k, className = "" }) {
  const eye = (x, y, r = 5) => <g key={x}><circle cx={x} cy={y} r={r} fill="#fff" strokeWidth="2" /><circle cx={x} cy={y} r={r * 0.42} fill="#0B0B0F" stroke="none" /></g>;
  const look = {
    laugh: ["#F2C230", <g key="l"><path d="M13 21 Q17 15 21 21 M27 21 Q31 15 35 21" fill="none" /><path d="M13 26 H35 Q34 38 24 38 Q14 38 13 26 Z" fill="#7A1620" /><path d="M18 35 Q24 30 30 35 Q24 39 18 35 Z" fill="#F08A97" stroke="none" /></g>],
    agree: ["#10B981", <g key="a">{eye(17, 19)}{eye(31, 19)}<path d="M14 29 Q24 39 34 29" fill="none" /></g>],
    doubt: ["#F59E0B", <g key="d">{eye(17, 22, 4)}{eye(32, 20, 6)}<path d="M11 16 L22 18 M26 11 Q32 7 38 12" fill="none" /><path d="M17 34 Q24 30 32 33" fill="none" /></g>],
    shock: ["#8FC1F5", <g key="s">{eye(16, 19, 6.5)}{eye(32, 19, 6.5)}<ellipse cx="24" cy="34" rx="5" ry="6" fill="#7A1620" /></g>],
    sleepy: ["#C9B8F0", <g key="z"><path d="M12 21 Q17 25 21 21 M27 21 Q31 25 36 21" fill="none" /><ellipse cx="24" cy="33" rx="4" ry="3" fill="#7A1620" /><path d="M35 5 H43 L35 13 H43" fill="none" /></g>],
  }[k];
  if (!look) return null;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="25" r="22.5" fill="#fff" />
      <g stroke="#0B0B0F" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"><circle cx="24" cy="25" r="18.5" fill={look[0]} />{look[1]}</g>
    </svg>
  );
}

/** Cảm xúc bay lên rồi tự mất, kèm tên người thả. Không lưu vào khung chat hay bảng gợi ý. */
function EmoteRain({ view, me }) {
  const [live, setLive] = useState([]);
  const seen = useRef(view.emotes.reduce((m, x) => Math.max(m, x.n), 0));
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const fresh = view.emotes.filter((x) => x.n > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((x) => x.n));
    setLive((all) => [...all, ...fresh].slice(-8));
    timers.current.push(setTimeout(() => setLive((all) => all.filter((x) => !fresh.includes(x))), 2400));
  }, [view.emotes]);
  return (
    <div className="emos absolute inset-0 pointer-events-none" aria-live="polite">
      {live.map((x) => (
        <span key={x.n} data-testid="emote" className="emo absolute bottom-1 w-[72px] text-center" style={{ left: `${2 + (x.n % 4) * 25}%` }}>
          <Emote k={x.k} className="w-12 h-12 mx-auto" />
          <b className="inline-block max-w-full truncate rounded-full bg-[#0B0B0F] px-2 text-[12px] leading-5">{x.id === me ? "Bạn" : view.players.find((p) => p.id === x.id)?.name || "Đã rời"}</b>
          <span className="sr-only"> {EMOTES[x.k]}</span>
        </span>
      ))}
    </div>
  );
}

/** Khung trò chuyện: chữ thường trên nền tối để không lẫn với bảng gợi ý. Người đã bị loại có thêm khung riêng (view.ghost). */
function Chat({ view, me, onEmote, only, className = "flex-1 min-h-[96px] mt-2" }) {
  const [wait, setWait] = useState(false);
  useEffect(() => { if (!wait) return undefined; const t = setTimeout(() => setWait(false), EMOTE_GAP); return () => clearTimeout(t); }, [wait]);
  const [tab, setTab] = useState("ghost");
  const dead = !!view.ghost;
  const cur = dead ? (only ? "ghost" : tab) : "all";
  const list = cur === "ghost" ? view.ghost : view.chat;
  const end = (l) => (l?.length ? l[l.length - 1].n : 0);
  const seen = useRef({ all: end(view.chat), ghost: end(view.ghost) });
  const last = end(list);
  const box = useRef(null);
  useEffect(() => { seen.current[cur] = last; if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [last, cur]);
  const fresh = { all: end(view.chat) > seen.current.all, ghost: end(view.ghost) > seen.current.ghost };
  return (
    <section aria-label="Trò chuyện" className={`relative rounded-2xl bg-[#060A12] border flex flex-col overflow-hidden ${cur === "ghost" ? "border-[#C084FC]/50" : "border-white/10"} ${className}`}>
      {dead && !only ? (
        <div role="tablist" className="shrink-0 flex border-b border-white/10">
          {[["ghost", "Người bị loại"], ["all", "Cả bàn"]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={cur === k} onClick={() => { Sound.tap(); setTab(k); }} className={`flex-1 min-h-[44px] text-[14px] font-bold whitespace-nowrap border-b-[3px] ${cur === k ? "border-[#C084FC] text-white" : "border-transparent text-slate-400"}`}>
              {label}{cur !== k && fresh[k] && <span className="inline-block w-2 h-2 ml-1.5 rounded-full bg-[#F59E0B] align-middle"><span className="sr-only">có tin mới</span></span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="shrink-0 flex items-center justify-between pl-3 pr-1">
          <h2 className="text-[13px] font-bold text-slate-400 py-2 whitespace-nowrap max-[340px]:hidden">{dead ? "Người bị loại" : "Trò chuyện"}</h2>
          {onEmote && (
            <div role="group" aria-label="Thả cảm xúc" className={`flex transition-opacity ${wait ? "opacity-35" : ""}`}>
              {Object.keys(EMOTES).map((k) => (
                <button key={k} type="button" aria-label={EMOTES[k]} title={EMOTES[k]} disabled={wait} onClick={() => { Sound.tap(); setWait(true); onEmote(k); }} className="w-11 h-11 grid place-items-center active:scale-90 transition-transform"><Emote k={k} className="w-8 h-8" /></button>
              ))}
            </div>
          )}
        </div>
      )}
      <div ref={box} data-testid={cur === "ghost" ? "ghost" : "chat"} className="flex-1 min-h-0 overflow-y-auto noscroll px-3 pb-2 pt-1 space-y-1 text-[15px] leading-snug select-text">
        {list.length ? list.map((c) => (c.sys ? <p key={c.n} className="text-center text-[#F59E0B] font-semibold">{c.text}</p> :
          <p key={c.n} className="break-words"><b className={c.id === me ? "text-[#F59E0B]" : cur === "ghost" ? "text-[#D3A6FF]" : "text-[#8FC1F5]"}>{c.id === me ? "Bạn" : view.players.find((p) => p.id === c.id)?.name || "Đã rời"}:</b> {c.text}</p>
        )) : <p className="text-slate-400">{cur === "ghost" ? "Chỉ người đã bị loại đọc được khung này." : "Hỏi han, chất vấn nhau ở đây."}</p>}
      </div>
      <EmoteRain view={view} me={me} />
    </section>
  );
}

/** Ô nhắn tin của người đã bị loại, dùng cả lúc thảo luận lẫn lúc cả bàn bỏ phiếu. */
function GhostForm({ word, ctl }) {
  const [msg, setMsg] = useState("");
  const spill = tellsWord(msg, word);
  return (
    <form className="flex flex-col gap-1.5" onSubmit={(e) => { e.preventDefault(); if (spill || !msg.trim()) return; ctl.act("GHOST", msg); setMsg(""); }}>
      {spill && <p className="text-[14px] font-semibold text-[#FF8A8A]">Đừng nói thẳng từ khóa, Kẻ Gian Lận bị loại vẫn còn lượt đoán cuối.</p>}
      <div className="flex gap-2">
        <input id="ghost" value={msg} maxLength={160} onChange={(e) => setMsg(e.target.value)} placeholder="Nhắn với người bị loại" aria-label="Tin nhắn cho người bị loại" autoComplete="off" className={`${FIELD} flex-1 min-w-0`} />
        <button type="submit" aria-label="Gửi tin nhắn" disabled={!msg.trim() || spill} className="w-12 h-12 shrink-0 rounded-xl bg-[#7E22CE] grid place-items-center disabled:opacity-40 active:scale-95 transition-transform"><Send size={20} /></button>
      </div>
    </form>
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
                <span className="flex-1 min-w-0"><b className={`block truncate ${many ? "text-[14px] leading-tight" : ""}`}>{self ? "Bạn" : p.name}</b>
                  {many ? <span className={`block truncate text-[13px] leading-snug ${on ? "text-white" : "text-slate-300"}`}>{said(p.id).map((c) => c.text || "Bỏ lượt").join(" / ") || "Chưa gợi ý"}</span>
                    : said(p.id).length ? said(p.id).map((c) => <span key={c.wave} className={`block truncate text-[14px] leading-snug ${on ? "text-white" : "text-slate-300"}`}>{c.text || "Bỏ lượt"}</span>)
                      : <span className="block text-[14px] text-slate-400">Chưa gợi ý</span>}
                </span>
                <span data-testid="count" aria-label={`${p.votes} phiếu`} className={`shrink-0 min-w-[34px] h-[34px] px-1.5 rounded-full grid place-items-center text-lg font-extrabold tabular-nums ${p.votes ? "bg-white text-[#D61F1F]" : "bg-slate-800 text-slate-500"}`}>{p.votes}</span>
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

/** Điểm cộng dồn của cả phòng qua các ván. Sau mỗi ván có thêm điểm vừa được, vai trò và số bậc lên xuống. */
function Ranking({ view, me }) {
  return (
    <ol className="space-y-1.5" data-testid="ranking">
      {[...view.players].sort((a, b) => a.rank - b.rank).map((p) => (
        <li key={p.id} className={`${GLASS} pl-2 pr-3 py-1 flex items-center gap-2 ${p.id === me ? "!border-[#F59E0B]" : ""}`}>
          <span className="w-7 text-center font-extrabold leading-tight">
            {p.rank === 1 && p.score > 0 ? <Trophy size={18} className="text-[#F59E0B] mx-auto" aria-label="Hạng nhất" /> : p.rank}
            {p.up !== 0 && <span className={`block text-[12px] ${p.up > 0 ? "text-[#34D399]" : "text-[#FF8A8A]"}`} aria-label={`${p.up > 0 ? "Lên" : "Xuống"} ${Math.abs(p.up)} bậc`}>{p.up > 0 ? "▲" : "▼"}{Math.abs(p.up)}</span>}
          </span>
          <Face i={p.avatar} className="w-10 h-10 shrink-0" />
          <span className="flex-1 min-w-0 leading-tight">
            <b className="block truncate text-[15px]">{p.name}{p.id === me ? " (bạn)" : ""}</b>
            <span className="block truncate text-[13px] text-slate-300">{p.role ? <b className={ROLE_TEXT[p.role]}>{ROLE_NAME[p.role]}</b> : `Thắng ${p.wins} ván`}</span>
          </span>
          {p.gain > 0 && <span className="text-[#34D399] font-bold">+{p.gain}</span>}<b className="text-xl tabular-nums min-w-[32px] text-right">{p.score}</b>
        </li>
      ))}
    </ol>
  );
}

function EndGame({ view, me, isHost, tierUp, ctl, apiKey, setApiKey, onLeave }) {
  const { winner, how, honest, cheat, guesses } = view.end;
  const hat = view.players.find((p) => p.role === "white");
  const titles = (view.end.titles || []).map((t) => ({ ...t, p: view.players.find((p) => p.id === t.id) })).filter((t) => t.p && TITLES[t.k]);
  const reason = winner === "clown" ? "Lừa được cả bàn bầu loại mình." : winner === "white"
    ? { outnumber: "Không có từ khóa mà vẫn trụ tới cuối ván.", comeback: "Bị loại nhưng đoán trúng từ khóa." }[how]
    : { outnumber: `Số Kẻ Gian Lận đã ngang bằng phe Trung Thực.${hat?.won ? ` ${WHITE} còn sống nên thắng chung.` : ""}`, comeback: "Bị lộ tẩy nhưng đoán trúng từ khóa.", caught: hat ? `Mọi Kẻ Gian Lận và ${WHITE} đã bị lật mặt.` : "Mọi Kẻ Gian Lận đã bị lật mặt." }[how];
  return (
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
      {tierUp && <p className="rise mt-3 shrink-0 flex items-center justify-center gap-2 font-bold text-[#F59E0B]"><Medal tier={TIERS.findIndex((t) => t[0] === tierUp)} className="w-9 h-9" />Bạn vừa lên bậc {tierUp}!</p>}
      {titles.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 mt-2 shrink-0" aria-label="Danh hiệu ván này" data-testid="titles">
          {titles.map(({ k, n, p }, i) => (
            <li key={k} className={`rise ${GLASS} min-w-0 p-1.5 pr-2 flex items-center gap-1.5 ${p.id === me ? "!border-[#F59E0B]" : ""}`} style={{ animationDelay: `${0.25 + i * 0.15}s`, animationFillMode: "backwards" }}>
              <Face i={p.avatar} className="w-11 h-11 shrink-0" />
              <div className="min-w-0 leading-tight"><b className="comic block text-[19px] text-[#F59E0B] whitespace-nowrap">{TITLES[k].name}</b><span className="block truncate text-[14px] font-semibold">{p.name}</span><span className="block text-[12px] text-slate-300">{TITLES[k].say(n)}</span></div>
            </li>
          ))}
        </ul>
      )}
      <h3 className="font-bold mt-4 mb-2 shrink-0">Bảng xếp hạng <span className="font-medium text-slate-300">sau {view.games} ván</span></h3>
      <Ranking view={view} me={me} />
    </Screen>
  );
}

/** Huy hiệu bậc, vẽ cùng nét với nhân vật. */
const Medal = ({ tier, className = "" }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <path d="M24 1.5 L43 9 V24 Q42 39 24 46.5 Q6 39 5 24 V9 Z" fill="#fff" />
    <g stroke="#0B0B0F" strokeWidth="2.8" strokeLinejoin="round"><path d="M24 6 L39 12 V24 Q38 36 24 42 Q10 36 9 24 V12 Z" fill={TIERS[tier][2]} /><path d="M24 13 L27.2 20 L34.5 20.8 L29 25.8 L30.6 33 L24 29.2 L17.4 33 L19 25.8 L13.5 20.8 L20.8 20 Z" fill="#fff" strokeWidth="2.2" /></g>
  </svg>
);

/* ───────────────────────── Quản trị ─────────────────────────
 * Giao diện chỉ để tiện dùng: máy chủ tự kiểm quyền ở từng lệnh, nên sửa trang này cũng không có thêm quyền gì.
 */

const when = (t) => new Date(t).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const lockText = (t) => (t > 8e15 ? "Đang bị khóa vĩnh viễn" : `Đang bị khóa tới ${when(t)}`);
const LOG_KINDS = { register: "Tạo tài khoản", report: "Báo cáo", admin: "Xử lý", admin_login: "Quản trị đăng nhập", block: "Chặn thử nhiều lần", password: "Đổi mật khẩu", delete: "Tự xóa tài khoản", error: "Lỗi máy chủ" };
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
        <button type="button" disabled={!!u.admin} aria-expanded={open === u.id} onClick={() => setOpen(open === u.id ? "" : u.id)} className="w-full flex items-center gap-3 text-left">
          <Face i={u.photo || u.avatar} className="w-12 h-12 shrink-0" />
          <span className="flex-1 min-w-0 leading-snug"><b className="block truncate">{u.name}</b><span className="block text-[13px] text-slate-300 truncate">{u.user}, {u.points} điểm, {u.games} ván</span>{u.banned > Date.now() && <span className="block text-[13px] font-semibold text-[#FF8A8A]">{lockText(u.banned)}</span>}</span>
          {u.admin ? <ShieldCheck size={20} className="text-[#F59E0B]" aria-label="Quản trị viên" /> : <ChevronRight className={`shrink-0 text-slate-400 ${open === u.id ? "rotate-90" : ""}`} />}
        </button>
        {open === u.id && <Punish target={{ uid: u.id }} locked={u.banned > Date.now()} onDone={() => list.load(0)} />}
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
          <Segment label="Mục" value={tab} options={[["flags", "Báo cáo"], ["users", "Người chơi"], ["logs", "Nhật ký"]]} onChange={setTab} />
          {tab === "flags" ? <AdminFlags /> : tab === "users" ? <AdminUsers /> : <AdminLogs />}
        </div>
      </Screen>
    </div>
  );
}

const Segment = ({ label, value, options, onChange }) => (
  <div className="flex rounded-xl bg-slate-800 p-1" role="group" aria-label={label}>
    {options.map(([k, text]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => { Sound.tap(); onChange(k); }} className={`flex-1 min-h-[40px] px-2 rounded-lg font-bold whitespace-nowrap ${value === k ? "bg-[#DCEBFC] text-[#0B0B0F]" : "text-slate-300"}`}>{text}</button>)}
  </div>
);

/** Bảng xếp hạng chung, lấy từ máy chủ. */
function Hall({ onAccount, onClose }) {
  const [by, setBy] = useState("points");
  const [top, setTop] = useState(null); // bảng chung từ máy chủ
  const [fail, setFail] = useState("");
  useEffect(() => {
    let live = true;
    setFail("");
    Cloud.call("GET", `/top?by=${by}`).then((t) => { if (live) setTop({ ...t, by }); }, (e) => { if (live) setFail(e.message); });
    return () => { live = false; };
  }, [by]);
  const me = myPid();
  const self = readProfile();
  const user = accountMode() === "user";
  const mine = (top?.me || own.get("stats", null)) || { games: 0, wins: 0, points: 0 };
  const tier = tierOf(mine.points);
  const next = TIERS[tier + 1];
  const rows = (top?.by === by ? top.rows : []).slice().sort((a, b) => b[by] - a[by] || b.wins - a.wins || b.points - a.points);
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
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-2xl bg-[#060A12] border border-white/10 p-3 text-center">
          <p className="mb-3 font-semibold">Chơi khách thì điểm không được tính hạng.</p>
          <Btn className="w-full" onClick={onAccount}>{Accounts.any() ? <><LogIn size={20} />Đăng nhập</> : <><UserPlus size={20} />Tạo tài khoản</>}</Btn>
        </div>
      )}
        <>
          <div className="mt-4 mb-2"><Segment label="Xếp theo" value={by} options={[["points", "Điểm cao nhất"], ["games", "Chơi nhiều nhất"]]} onChange={setBy} /></div>
          {rows.length ? (
            <ol className="space-y-1.5" data-testid="hall">
              {rows.slice(0, 50).map((x) => (
                <li key={x.id} className={`${GLASS} pl-2 pr-3 py-1 flex items-center gap-2 ${x.id === me ? "!border-[#F59E0B]" : ""}`}>
                  <span className="w-7 text-center font-extrabold">{place(x) === 1 ? <Trophy size={18} className="text-[#F59E0B] mx-auto" aria-label="Hạng nhất" /> : place(x)}</span>
                  <Face i={x.id === me ? self.photo || self.avatar : x.avatar} className="w-10 h-10 shrink-0" />
                  <span className="flex-1 min-w-0 leading-tight"><b className="block truncate text-[15px]">{x.id === me ? self.name || x.name : x.name}{x.id === me ? " (bạn)" : ""}</b><span className="block text-[13px] text-slate-300">{TIERS[tierOf(x.points)][0]}</span></span>
                  <b className="tabular-nums whitespace-nowrap">{by === "points" ? `${x.points} điểm` : `${x.games} ván`}</b>
                </li>
              ))}
            </ol>
          ) : <p className="py-5 text-center text-slate-300" role="status">{fail || (top?.by !== by ? "Đang tải…" : "Chưa có ván nào.")}</p>}
          <p className="mt-3 text-[13px] text-slate-400">{`50 người đứng đầu trong mọi người chơi.${top?.me?.place > 50 ? ` Bạn đang hạng ${top.me.place}.` : ""} Ván được tính khi có từ 2 tài khoản cùng chơi.`}</p>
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

export default function KeGianLan() {
  const [linkCode] = useState(() => { try { const c = cleanCode(window.location.hash.slice(1)); return c.length === 5 ? c : ""; } catch { return ""; } });
  // Intro chỉ chạy khi mở game mới: không chạy khi khôi phục ván hoặc vào bằng link mời.
  // Luôn chờ một lần chạm: có chạm mới chắc chắn có tiếng, và intro không diễn mất lúc trang còn chưa hiện ra.
  const [intro, setIntro] = useState(() => (session.get("seat")?.code || linkCode ? null : "gate"));
  const [screen, setScreen] = useState("home"); // home | create | find | join | room
  const [view, setView] = useState(null);
  const [me, setMe] = useState(null);
  const [word, setWord] = useState("");
  const [clown, setClown] = useState(false);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [offline, setOffline] = useState(false);
  const [prefs, setPrefs] = useState({ ...PREFS });
  const [settings, setSettings] = useState(false);
  const setPref = (patch) => { Object.assign(PREFS, patch); setPrefs({ ...PREFS }); local.set("prefs", PREFS); Music.sync(); };
  const [rules, setRules] = useState(false);
  const [dev, setDev] = useState(false);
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

  const setApiKey = (k) => { setApiKeyState(k); local.set("apiKey", k); };
  /* Người bị ẩn: chỉ ẩn trên máy này, tới khi đóng trang. */
  const [muted, setMuted] = useState(() => session.get("muted", []));
  const hidden = useRef(muted);
  const raw = useRef(null);
  const [report, setReport] = useState(null);
  const [admin, setAdmin] = useState(false);
  const receive = (v) => {
    raw.current = v;
    const off = v.players.filter((p) => hidden.current.includes(muteKey(p))).map((p) => p.id);
    setView({
      ...v, at: Date.now(),
      players: v.players.map((p) => ({ ...p, avatar: off.includes(p.id) ? parseInt(p.avatar, 10) : p.avatar })),
      chat: v.chat.filter((c) => c.sys || !off.includes(c.id)),
      emotes: v.emotes.filter((x) => !off.includes(x.id)),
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

  /** Mở một chức năng cần máy chủ. Trang mở ở nơi không có máy chủ thì chỉ xem được giao diện. */
  const online = (open) => { setError(""); if (!CLOUD) setNeedWeb(true); else if (typeof open === "string") setScreen(open); else open(); };

  /* Vào phòng, giữ kết nối, rời phòng */
  const joinRoom = (who, code, seat = newSeat(), joined = false) => {
    setError("");
    setJoining(true);
    session.set("seat", { code, seat, name: who.name, avatar: who.avatar });
    link.current?.close(false);
    link.current = new RoomLink({
      api: CLOUD, code, seat, joined,
      who: { name: who.name, avatar: who.avatar },
      on: {
        welcome: (id) => { setMe(id); setJoining(false); },
        state: (v, mine) => { setWord(mine.word); setClown(mine.clown); receive(v); setScreen("room"); },
        photo: (k, data) => { if (cleanPhoto(data)) { Photos.set(k, data); if (raw.current) receive(raw.current); } },
        score: (s) => {
          const before = tierOf(own.get("stats", null)?.points || 0);
          own.set("stats", { points: s.points, games: s.games, wins: s.wins });
          const after = tierOf(s.points);
          if (after > before) setTierUp({ game: s.game, name: TIERS[after][0] });
        },
        offline: setOffline,
        reject: (why, gone) => { closeRoom(); setError(why); setScreen(joined && gone ? "home" : "join"); },
        build: upgrade,
      },
    });
  };
  const closeRoom = () => {
    link.current?.close();
    link.current = null;
    raw.current = null;
    session.del("seat");
    setView(null); setWord(""); setClown(false); setMe(null); setOffline(false); setJoining(false);
  };
  const createRoom = async (who) => {
    setError("");
    setJoining(true);
    try {
      const saved = Object.fromEntries(["open", "white", "clown", "minutes", "waves", "voteSec"].map((k) => [k, local.get(k, null)]));
      const { code } = await Cloud.call("POST", "/rooms", { settings: saved });
      joinRoom(who, code);
    } catch (e) { setError(e.message); setJoining(false); }
  };
  const leave = (end) => {
    setLeaving(false);
    if (end === "end") link.current?.act("CLOSE");
    closeRoom();
    setScreen("home");
  };
  /** Máy chủ đã chạy bản mới hơn trang này: tải lại trang rồi về đúng chỗ cũ. Không chen ngang lúc tới lượt mình. */
  const upgrade = async (build) => {
    const page = window.KGL_BUILD;
    if (!build || !page || build === page || upgrade.busy || session.get("build") === build) return;
    const v = raw.current;
    if (v?.phase === "DISCUSSION" && v.order[v.turn] === link.current?.id) return;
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
    const s = session.get("seat");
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
  useEffect(() => { Music.set(tune, tuneGame); }, [tune, tuneGame]);
  useEffect(() => () => Music.set(""), []);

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
  useEffect(() => { Cloud.refresh().then(() => setAcct(accountMode())); }, []);
  const openAccount = () => online(() => setEditing(accountMode() === "user" ? "user" : Accounts.any() ? "login" : "register"));
  const saveProfile = async (who) => {
    setAcct(accountMode());
    if (screen !== "room" || !link.current) return;
    session.set("seat", { ...session.get("seat"), name: who.name, avatar: who.avatar });
    await Cloud.saved;
    link.current?.update({ name: who.name, avatar: who.avatar });
  };

  const phase = view?.phase;
  /* Báo cho cả phòng khi có chủ mới */
  const boss = view?.players.find((p) => p.host);
  const isHost = !!boss && boss.id === me;
  const heirName = isHost ? view.players.find((p) => p.connected && p !== boss)?.name || "" : "";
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
      settings(patch) { Object.entries(patch).forEach(([k, v]) => { if (k !== "cheats") local.set(k, v); }); act("SETTINGS", patch); },
      clearError: () => { setKeyError(""); act("BUSY", {}); },
      toLobby: () => act("LOBBY"),
      resetScores: () => act("RESET"),
      kick: (id) => act("KICK", id),
    };
  }, []);
  people.crown = isHost && phase === "LOBBY" ? (id) => ctl.act("CROWN", id) : null;
  ctl.keyError = keyError;
  ctl.start = async () => {
    if (!isHost || view.busy || thinking.current) return;
    // Bình thường máy chủ tự nhờ AI. Chỉ khi hết lượt miễn phí và chủ phòng có key riêng thì mới dùng key đó.
    setKeyError("");
    if (!view.needKey || !detectKey(apiKey)) { ctl.act("THINK", hint.trim()); return; }
    thinking.current = true;
    ctl.act("BUSY", { on: true });
    try {
      ctl.act("DEAL", await generatePair({ key: apiKey, hint: hint.trim(), used: local.get("usedWords", []), remember: (list) => local.set("usedWords", list) }));
    } catch (err) {
      setKeyError(err instanceof FriendlyError ? err.message : "Có lỗi bất ngờ. Thử lại nhé."); // chỉ chủ phòng cần biết
      ctl.act("BUSY", {});
    }
    thinking.current = false;
  };
  // Chủ phòng tải lại trang giữa lúc AI đang nghĩ: bỏ lần đó để bấm lại được ngay.
  useEffect(() => { if (view?.busy && !view.thinking && isHost && !thinking.current) ctl.act("BUSY", {}); }, [view?.busy, isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Âm thanh và rung theo diễn biến */
  const ended = phase === "END_GAME" ? `${view.rid}|${view.gid}` : "";
  const speaker = phase === "DISCUSSION" ? view.order[view.turn] : null;
  const phaseKey = `${phase}|${view?.round}|${view?.candidates ? 1 : 0}|${view?.asker || ""}`;
  useEffect(() => {
    if (!phase) return;
    if (phase === "ROLE_REVEAL") Sound.radar();
    else if (phase === "VOTING") { Sound.alarm(); buzz([120, 60, 120]); }
    else if (phase === "RESOLUTION") { if (view.reso.outId) setTimeout(() => { Sound.stamp(); buzz(90); }, 950); }
    else if (phase === "COMEBACK") Sound.alarm();
    else if (phase === "END_GAME") {
      const mine = view.players.find((p) => p.id === me);
      if (!mine?.role || mine.won) Sound.win(); else Sound.lose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey]);
  useEffect(() => {
    if (!speaker) return;
    if (speaker === me) { Sound.turn(); buzz([80, 50, 80]); } else Sound.radar();
  }, [speaker, me]);

  const mine = view?.players.find((p) => p.id === me);
  const askLeave = () => (view?.phase === "LOBBY" && view.players.length < 2 ? leave() : setLeaving(true));
  const common = { view, me, mine, word, clown, ctl, isHost, onLeave: askLeave };

  let body = null;
  if (screen === "find") body = <FindRoom onBack={() => setScreen("home")} onPick={(c) => { setError(""); setPicked(c); setScreen("join"); }} />;
  else if (screen === "home") body = <Home onCreate={() => online("create")} onFind={() => online("find")} onRules={() => setRules(true)} onDev={() => setDev(true)} error={error} clearError={() => setError("")} />;
  else if (["create", "join"].includes(screen) && !acct) body = <AccountGate onBack={() => setScreen("home")} onCreate={() => setEditing("register")} onLogin={() => setEditing("login")} onGuest={() => { local.set("acct", "guest"); setAcct("guest"); }} />;
  else if (["create", "join"].includes(screen)) body = <OnlineSetup mode={acct} onAccount={openAccount} key={screen} create={screen !== "join"} code0={picked || linkCode} onBack={() => { if (joining) closeRoom(); setError(""); setScreen(screen === "join" && picked ? "find" : "home"); setPicked(""); }} onCreate={createRoom} onJoin={joinRoom} error={error} clearError={() => setError("")} joining={joining} />;
  else if (!view) body = null;
  else if (phase === "LOBBY") body = <Lobby {...common} hint={hint} setHint={setHint} apiKey={apiKey} setApiKey={setApiKey} />;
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
        <button type="button" onClick={() => { Sound.unlock(); Sound.tap(); online(() => setHall(true)); }} className="i-gear absolute left-3 z-20 min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-bold text-slate-200" style={{ top: "max(8px,env(safe-area-inset-top))" }}><Trophy size={20} className="text-[#F59E0B]" /><span className="max-[340px]:sr-only">Xếp hạng</span></button>
      )}
      {hall && <Hall onAccount={() => { setHall(false); openAccount(); }} onClose={() => setHall(false)} />}
      {view?.busy && (
        <div className="absolute inset-0 z-30 bg-[#090D16]/90 grid place-items-center text-center p-6" role="status">
          <div><Face i={10} className="w-36 h-36 mx-auto bob" /><p className="comic title text-4xl mt-4">AI đang soạn hồ sơ</p><p className="text-slate-200 mt-1">Đang tìm cặp từ chưa ai từng chơi…</p><Loader2 className="animate-spin mx-auto mt-4 text-[#F59E0B]" size={34} /></div>
        </div>
      )}
      {offline && screen === "room" && (
        <div className="absolute inset-0 z-50 bg-[#090D16]/90 grid place-items-center text-center p-6" role="alert">
          <div><WifiOff size={56} className="mx-auto text-[#F59E0B]" /><p className="comic text-4xl mt-3">Đang nối lại phòng</p><p className="text-slate-200 mt-1 mb-5">Giữ nguyên màn hình này. Chỗ của bạn được giữ thêm một phút.</p><Btn kind="ghost" onClick={() => leave()}>Thoát ra ngoài</Btn></div>
        </div>
      )}
      {toast && <div className="absolute inset-x-0 top-16 z-40 flex justify-center pointer-events-none" role="status"><span className="rise sticker rounded-full bg-[#DCEBFC] text-[#0B0B0F] font-extrabold px-4 py-2 inline-flex items-center gap-2">{/chủ phòng/.test(toast) ? <Crown size={18} className="text-[#B45309]" /> : <Check size={18} />}{toast}</span></div>}
      {editing && <AccountSheet start={editing} onClose={() => setEditing("")} onSave={saveProfile} />}
      {report && view && <ReportSheet p={report} view={raw.current || view} onClose={() => setReport(null)} onSent={() => { mute(report, true); setReport(null); setToast("Đã gửi báo cáo và ẩn người này"); setTimeout(() => setToast(""), 4000); }} />}
      {admin && <Admin onClose={() => setAdmin(false)} />}
      {settings && <SettingsSheet onAdmin={CLOUD && screen !== "room" && own.get("admin", false) ? () => { setSettings(false); setAdmin(true); } : null} playing={screen === "room" && phase !== "LOBBY" && phase !== "END_GAME"} onProfile={() => { setSettings(false); if (acct === "guest") online(() => setEditing("guest")); else openAccount(); }} prefs={prefs} setPref={setPref} onClose={() => setSettings(false)} onRules={() => { setSettings(false); setRules(true); }} onLeave={screen === "room" ? () => { setSettings(false); askLeave(); } : null} onIntro={screen === "home" ? () => { setSettings(false); setIntro("gate"); runIntro(); } : null} />}
      {rules && <Rules onClose={() => setRules(false)} />}
      {dev && <Developer onClose={() => setDev(false)} />}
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
