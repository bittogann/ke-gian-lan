/*
 * Đồ dùng chung của giao diện: bộ nhớ máy, tài khoản, âm thanh, nhân vật, nút bấm, bảng chat, xếp hạng.
 * Màn hình của từng game: KeGianLan.jsx (khung ứng dụng và Gián Điệp), MaSoi.jsx (Ma Sói), HoaSi.jsx (Họa Sĩ Tay Mơ). Hình các vai: vai.jsx.
 */
import React, { useId, useState, useEffect, useRef } from "react";
import { Ban, Flag, AlertTriangle, ArrowLeft, Crown, Eye, EyeOff, Fingerprint, Loader2, Minus, Plus, Send, Settings, Trophy, UserPlus, UserX, X,
} from "lucide-react";

import { CLOWN, EMOTES, cleanName, EMOTE_GAP, TOSSES, TOSS_GAP, WHITE, faceIndex, rnd, shuffle, tellsWord } from "../game/config.js";
import { MOTION } from "./chuyen-dong.jsx";
import { FRAME, Glasses, HAT, VAO_CSS, VAO_STILL } from "./trang-tri.jsx";
import { Coin, SCENE, TOSS_CSS, TOSS_STILL, TossIcon } from "./cam-xuc.jsx";
import { ROLES } from "../game/wolf-config.js";
import { readWorn } from "../game/trang-tri.js";
import { FriendlyError } from "../game/ai.js";
import { APP } from "./ung-dung.js";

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
/**
 * Chỗ đang ngồi trong phòng, để mở lại trang là về đúng chỗ. Mở từ icon thì điện thoại có thể tắt hẳn game khi chuyển sang ứng dụng khác
 * và xóa sessionStorage, nên cất ở localStorage, quá SEAT_KEEP không chạm tới thì bỏ.
 */
const SEAT_KEEP = 5 * 60000;
const Seat = !APP ? { get: () => session.get("seat"), set: (s) => session.set("seat", s), del: () => session.del("seat"), touch() {} } : {
  get: () => { const s = local.get("seat"); return s && Math.abs(Date.now() - s.at) < SEAT_KEEP ? s : null; },
  set: (s) => local.set("seat", { ...s, at: Date.now() }),
  del: () => local.del("seat"),
  touch() { const s = local.get("seat"); if (s) Seat.set(s); },
};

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
    put("name", u.name); put("avatar", u.avatar); put("photo", u.photo); put("pid", u.id); put("worn", u.worn || ""); put("admin", !!u.admin); put("todo", u.todo || 0);
    put("stats", { points: u.points, games: u.games, wins: u.wins });
  },
  forget(user) { ["name", "avatar", "photo", "pid", "worn", "stats", "dirty", "admin", "todo"].forEach((k) => local.del(`u.${user}.${k}`)); },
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
  /** Quên mật khẩu: gửi yêu cầu cho quản trị. Nhớ tên đăng nhập, để lúc quay lại với mã khỏi phải gõ. */
  async forgot(user, contact) { await Cloud.call("POST", "/forgot", { user, contact }); local.set("forgot", user); },
  async reset(user, code, pass) { Accounts.enter(await Cloud.call("POST", "/reset", { user, code, key: await Cloud.key(user, pass) })); local.del("forgot"); },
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
  /** iPhone: bản mở từ icon có bộ nhớ riêng, nhưng được chép phiên đăng nhập từ Safari lúc cài. Còn phiên thì vào luôn, khỏi đăng nhập lại. */
  async adopt() {
    if (!CLOUD || !APP || local.get("acct", "")) return false;
    const u = await Cloud.call("GET", "/me").catch(() => null);
    if (!u?.user || local.get("acct", "")) return false;
    Accounts.enter(u);
    return true;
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

/** "user": đang đăng nhập, có ảnh riêng và được xếp hạng. "guest": chơi khách. "": chưa chọn. */
const accountMode = () => { const m = local.get("acct", ""); return m === "user" && !Accounts.who() ? "" : m; };
const guestName = () => { let n = cleanName(local.get("gname", "")); if (!n) { n = `Khách ${100 + rnd(900)}`; local.set("gname", n); local.set("gavatar", rnd(12)); } return n; };
const readProfile = (mode = accountMode()) => (mode === "user"
  ? { name: cleanName(own.get("name", "")), avatar: faceIndex(own.get("avatar", 0)), photo: cleanPhoto(own.get("photo", "")), worn: own.get("worn", ""), pid: myPid() }
  : { name: guestName(), avatar: faceIndex(local.get("gavatar", 0)), photo: "", worn: "", pid: "" });

/* ───────────────────────── Xếp hạng chung ───────────────────────── */

const myPid = () => own.get("pid", "");
const TIERS = [["Tân Binh", 0, "#94A3B8"], ["Đồng", 10, "#D08B5B"], ["Bạc", 30, "#DDE6F2"], ["Vàng", 80, "#F2C230"], ["Bạch Kim", 160, "#5EEAD4"], ["Kim Cương", 300, "#7DD3FC"]];
const tierOf = (points) => TIERS.reduce((best, t, i) => (points >= t[1] ? i : best), 0);
/* ───────────────────────── Cài đặt cá nhân: lưu riêng từng máy, không gửi cho ai ───────────────────────── */

// Nhạc mở đầu nằm sẵn trong trang (window.KGL_MUSIC). Nhạc trong ván để thành tệp riêng cạnh trang, chỉ tải khi vào ván.
const MUSIC_SRC = (typeof window !== "undefined" && window.KGL_MUSIC) || "";
const GAME_TRACKS = ["van-1", "van-2", "van-3", "van-4", "van-5"];
/** Mỗi game một bộ nhạc: tracks phát ngẫu nhiên nối nhau, peak là bài lúc gay cấn (bỏ phiếu, 30 giây cuối). Không có tên ở đây thì dùng bộ chung. late: chỉ tải bài kế tiếp khi bài đang phát sắp hết, vì bài dài. */
const SETS = { boom: { tracks: ["boom-1", "boom-2", "boom-3"], peak: "boom-cuoi", late: true } };
SETS.bit = SETS.vo = SETS.boom; // BitParty và Võ Đài Loạn Đả dùng chung nhạc với Đặt Boom
const COMMON = { tracks: GAME_TRACKS, peak: "bo-phieu" };
const trackUrl = (key) => (key === "home" ? MUSIC_SRC : `nhac/${key}.mp3`);
const PREFS = { vol: local.get("muted", false) ? 0 : 80, music: true, voice: true, buzz: true, big: false, ...local.get("prefs", {}) };
/** Nhạc phát qua Web Audio để thanh âm lượng có tác dụng cả trên iPhone, và để lặp không bị hở tiếng. */
const Music = {
  mode: "", // "home": mở đầu và phòng chờ, "game": trong ván, "vote": bỏ phiếu, "rush": 30 giây cuối của Đặt Boom, "": im lặng
  kit: COMMON, // bộ nhạc của game đang chơi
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
      this.bufs[key] = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, this.kit.late && key !== "home" ? 32000 : 44100).decodeAudioData(bytes); // bài dài thì giải mã nhỏ hơn cho đỡ tốn bộ nhớ
      return this.bufs[key];
    })().catch(() => null).finally(() => { delete this.loads[key]; });
    return this.loads[key];
  },
  /** Đổi loại nhạc theo màn hình. Nhạc trong ván tạm dừng khi bỏ phiếu rồi phát tiếp đúng chỗ. */
  set(mode, game = "", kind = "") {
    if (game && game !== this.game) {
      this.game = game;
      this.kit = SETS[kind] || COMMON;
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
  /** Vào hoặc hết đoạn gay cấn ngay giữa trận. Hết thì bài lúc nãy phát tiếp đúng chỗ. */
  rush(on) {
    if (this.mode !== (on ? "game" : "rush") || (on && this.lack === this.game)) return;
    if (on) this.offsets[this.kit.peak] = 0;
    this.set(on ? "rush" : "game");
  },
  /** Xáo các bài, bài đầu không trùng bài vừa phát. */
  mix(last) {
    const list = shuffle(this.kit.tracks);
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
    if (this.mode === "vote") return this.fails ? "" : this.kit.peak;
    if (this.mode === "rush") return this.kit.peak;
    return this.mode === "game" && this.fails < this.kit.tracks.length ? this.queue[0] : "";
  },
  /** Bỏ các bài không còn cần khỏi bộ nhớ. */
  trim() {
    const inGame = ["game", "vote", "rush"].includes(this.mode);
    const keep = ["home", this.node?.key, ...(inGame ? [this.kit.peak, ...this.queue.slice(0, 2)] : [])];
    Object.keys(this.bufs).forEach((k) => { if (!keep.includes(k)) delete this.bufs[k]; });
  },
  low: false, // đang có giọng đọc thì nhạc nhỏ lại
  duck(low) { this.low = low; if (this.node) this.node.gain.gain.setTargetAtTime(this.level(), Sound.ctx.currentTime, low ? 0.08 : 0.4); },
  still: false, // trò Giành Ghế: nhạc tắt thật để mọi người chạy đi ngồi
  hush(on) { if (this.still === on) return; this.still = on; if (this.node) this.node.gain.gain.setTargetAtTime(this.level(), Sound.ctx.currentTime, 0.03); },
  level() { return this.still ? 0.0001 : Math.max(0.0001, (PREFS.vol / 100) * (this.low ? 0.16 : 0.55)); },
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
        if (this.mode === "rush") { this.mode = "game"; this.fails = 0; this.lack = this.game; } // thiếu bài gay cấn thì cứ phát tiếp bài đang dở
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
    // Chuẩn bị sẵn bài kế tiếp và bài lúc gay cấn để chuyển bài không bị hở.
    const { peak, late } = this.kit;
    if (!late) { this.load(this.queue[1]).then(() => this.load(peak)).then(() => this.trim()); return; }
    this.load(peak);
    clearTimeout(this.soon);
    this.soon = setTimeout(() => { if (this.node === node) this.load(this.queue[1]).then(() => this.trim()); }, Math.max(0, src.buffer.duration - from - 40) * 1000);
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
  /** Có người vào phòng chờ. Khớp với các cảnh trong trang-tri.jsx. */
  enter(k) {
    this.tone(587, 0, 0.1, "triangle", 0.14); this.tone(880, 0.09, 0.16, "triangle", 0.14);
    if (k === "vao-phao-giay") { this.hiss(0.3, 0.25, 0.5, 1400); [1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.4 + i * 0.09, 0.14, "triangle", 0.1)); }
    else if (k === "vao-khoi") this.hiss(0, 0.7, 0.45, 500);
    else if (k === "vao-set") { this.hiss(0.06, 0.12, 0.8, 2600); this.hiss(0.16, 0.8, 0.5, 260); }
    else if (k === "vao-tham-do") [523, 523, 659, 784].forEach((f, i) => this.tone(f, 0.2 + i * 0.13, 0.2, "triangle", 0.13));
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
  /** soft: đang có giọng quản trò, hú khẽ phía sau. */
  howl(soft) { const k = soft ? 0.3 : 1; this.tone(210, 0, 0.7, "sine", 0.16 * k, 470); this.tone(470, 0.65, 0.9, "sine", 0.14 * k, 330); this.tone(330, 1.5, 0.6, "sine", 0.07 * k, 200); },
  dawn() { [392, 494, 587, 784].forEach((f, i) => this.tone(f, i * 0.16, 0.3, "triangle", 0.14)); },
  /** Nổ sau 0,45 giây, đúng lúc nòng súng trên hình lóe lửa. */
  shot() { this.tone(190, 0.45, 0.35, "sawtooth", 0.3, 40); this.tone(90, 0.47, 0.4, "square", 0.25, 30); },
  /** Tiếng xì ngắn, cho cà chua vỡ và tiếng vỗ tay. */
  hiss(at, dur, vol, freq) {
    const loud = vol * (PREFS.vol / 80);
    if (loud <= 0 || !this.ctx || this.ctx.state !== "running") return;
    const { ctx } = this;
    if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = freq; band.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(band).connect(g).connect(ctx.destination);
    src.start(t); src.stop(t + dur);
  },
  /** Khớp với hoạt hình trong cam-xuc.jsx: cà chua chạm mặt ở 0,55 giây, tay vỗ mỗi 0,34 giây. */
  toss(k) {
    if (k === "egg") { this.tone(260, 0, 0.5, "sine", 0.06, 720); this.hiss(0.54, 0.05, 0.5, 2600); this.hiss(0.58, 0.18, 0.4, 900); }
    else if (k === "water") { this.tone(260, 0, 0.5, "sine", 0.06, 720); this.tone(420, 0.54, 0.08, "sine", 0.2, 120); this.hiss(0.55, 0.45, 0.45, 1200); }
    else if (k === "slipper") { for (let i = 0; i < 3; i++) this.hiss(i * 0.17, 0.09, 0.12, 900); this.hiss(0.54, 0.09, 0.9, 1300); this.tone(320, 0.54, 0.09, "square", 0.12, 90); }
    else if (k === "cake") { this.tone(200, 0, 0.5, "sine", 0.06, 420); this.hiss(0.54, 0.26, 0.45, 420); this.tone(120, 0.54, 0.22, "sine", 0.25, 50); }
    else if (k === "heart") [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.05 + i * 0.13, 0.22, "sine", 0.12));
    else if (k === "kiss") { this.tone(500, 0.4, 0.12, "sine", 0.16, 1700); this.hiss(0.5, 0.05, 0.35, 3000); this.tone(1319, 0.75, 0.2, "sine", 0.07); }
    else if (k === "tomato") { this.tone(260, 0, 0.5, "sine", 0.06, 720); this.hiss(0.54, 0.2, 0.5, 700); this.tone(180, 0.54, 0.2, "sine", 0.28, 50); }
    else if (k === "clap") for (let i = 0; i < 5; i++) this.hiss(0.28 + i * 0.34, 0.07, 0.42, 1500);
    else if (k === "doubt") { this.tone(300, 0.1, 0.16, "triangle", 0.13, 280); this.tone(300, 0.34, 0.34, "triangle", 0.15, 520); }
  },
  /* Đặt Boom */
  boom(near = 1) { this.hiss(0, 0.45, 0.9 * near, 240); this.tone(130, 0, 0.42, "square", 0.26 * near, 34); this.tone(70, 0.02, 0.5, "sine", 0.3 * near, 30); },
  drop() { this.tone(420, 0, 0.09, "triangle", 0.16, 190); },
  pick() { this.tone(784, 0, 0.07, "triangle", 0.15); this.tone(1175, 0.06, 0.12, "triangle", 0.15); },
  down() { this.tone(620, 0, 0.45, "triangle", 0.2, 110); },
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
            <g className="eye"><circle cx="38" cy="50" r="7" fill="#fff" strokeWidth="2.2" /><g className="pupil"><circle cx="38.6" cy="50.4" r="3.6" fill="#0B0B0F" stroke="none" /><circle cx="37.4" cy="49" r="1.3" fill="#fff" stroke="none" /></g></g>
            {wink ? <path d="M49 50 Q56 45 63 50" fill="none" strokeWidth="3" /> : (
              <g className="eye"><circle cx="56" cy="49" r="7" fill="#fff" strokeWidth="2.2" /><g className="pupil"><circle cx="56.6" cy="49.4" r="3.6" fill="#0B0B0F" stroke="none" /><circle cx="55.4" cy="48" r="1.3" fill="#fff" stroke="none" /></g></g>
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

/**
 * i là số nhân vật, hoặc chính ảnh dạng data URI, hoặc dòng chữ máy chủ gửi: "3:abc:non-la.kinh-ram" (nhân vật, khóa ảnh trong Photos, đồ đang đeo).
 * worn: đồ đang đeo, dùng khi i không kèm sẵn (hồ sơ của chính mình, thử đồ trong cửa hàng).
 */
function Face({ i, worn, dead, className = "" }) {
  const own = typeof i === "string" ? cleanPhoto(i) : "";
  const [, key, wears] = typeof i === "string" && !own ? i.split(":") : [];
  const photo = own || Photos.get(key);
  const clip = useId();
  const { mu, kinh, khung } = readWorn(worn ?? wears);
  const hat = HAT[mu];
  const frame = FRAME[khung];
  const glasses = kinh && !dead ? <Glasses k={kinh} /> : null; // người đã bị loại thì phải thấy rõ hai mắt gạch chéo
  let body;
  if (photo) body = (<>
    <clipPath id={clip}><rect x="9" y="7" width="82" height="82" rx="24" /></clipPath>
    <rect x="4" y="2" width="92" height="92" rx="29" fill="#fff" />
    <image href={photo} x="9" y="7" width="82" height="82" clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" style={dead ? { filter: "grayscale(1)" } : undefined} />
    {frame ? frame.art : <rect x="9" y="7" width="82" height="82" rx="24" fill="none" stroke="#0B0B0F" strokeWidth="3" />}
    {/* Ảnh chụp thường có mắt ở khoảng hai phần năm phía trên. */}
    {glasses && <g transform="translate(50 42) scale(1.35) translate(-48 -50)">{glasses}</g>}
    {hat && <g transform="rotate(-7 50 10) translate(0 -17)" data-worn={mu}>{hat.art}</g>}
    {dead && <path d="M30 28 L70 68 M70 28 L30 68" stroke="#EF4444" strokeWidth="9" strokeLinecap="round" />}
  </>);
  else {
    const a = AVATARS[faceIndex(i)];
    const bust = <Bust a={kinh ? { ...a, glasses: false } : a} dead={dead} />;
    // Mũ trùm đầu thì cắt phần tóc phía trên vành mũ, để tóc dựng không đâm xuyên qua.
    const head = (<>{hat?.cover ? <><clipPath id={`${clip}h`}><rect x="-20" y="27" width="140" height="120" /></clipPath><g clipPath={`url(#${clip}h)`}>{bust}</g></> : bust}{glasses}{hat && <g data-worn={mu}>{hat.art}</g>}</>);
    body = frame ? (<>
      <clipPath id={clip}><path d="M13 -40 H87 V65 Q87 85 67 85 H33 Q13 85 13 65 Z" /></clipPath>
      <rect x="9" y="7" width="82" height="82" rx="24" fill={frame.bg} />{frame.art}
      <g clipPath={`url(#${clip})`}><g transform={hat ? "translate(9.500 9) scale(.8)" : "translate(9 9) scale(.8)"}>{head}</g></g>
    </>) : head;
  }
  // Có mũ thì thu nhỏ lại một chút để cả mũ vẫn nằm gọn trong ô.
  return <svg viewBox="0 -4 100 104" className={`${mu || khung ? "overflow-visible" : ""} ${className}`} aria-hidden="true">{hat ? <g transform={frame || photo ? "translate(5 10) scale(.9)" : "translate(8 15) scale(.85)"}>{body}</g> : body}</svg>;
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
${MOTION}${TOSS_CSS}${VAO_CSS}@media (prefers-reduced-motion:reduce){${TOSS_STILL}${VAO_STILL}.kgl .intro.run .i-shake,.kgl .intro.run .i-flash{animation:none}.kgl .emos .emo.emo{animation:none!important}.kgl *:not(.intro.run *){animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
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

/** Vai của mọi game, dùng cho nhãn vai và bảng xếp hạng. */
const ROLE_NAME = { honest: "Người Trung Thực", cheat: "Kẻ Gian Lận", white: WHITE, clown: CLOWN, ...Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, r.name])) };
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

/** Việc làm được với một người chơi khác: kết bạn, chặn, ẩn, báo cáo, trao quyền chủ phòng. */
const People = React.createContext(null);
const muteKey = (p) => p.pid || p.id;
function PlayerActions({ p, crown }) {
  const people = React.useContext(People);
  const [sure, setSure] = useState(false);
  if (!people || !p) return null;
  if (p.bot) return <p className="mt-4 text-center text-[15px] text-slate-300">Đây là bot, do máy chủ điều khiển.</p>;
  const off = people.muted.includes(muteKey(p));
  const tie = people.tie?.(p.pid); // "friend" | "sent" | "blocked" | ""
  const block = () => { if (sure || tie === "blocked") { people.block(p, tie !== "blocked"); setSure(false); } else setSure(true); };
  return (
    <div className="mt-4 flex flex-col gap-2">
      {people.kick && !p.host && <Btn kind="ghost" onClick={() => people.kick(p.id)}><UserX size={18} />Mời ra khỏi phòng</Btn>}
      {crown && people.crown && p.connected && !p.host && <Btn onClick={() => people.crown(p.id)}><Crown size={20} />Trao quyền chủ phòng</Btn>}
      {people.tie && (p.pid ? (
        <div className="flex gap-2">
          {tie !== "blocked" && <Btn kind="blue" disabled={!!tie} className="flex-1 !px-2 whitespace-nowrap" onClick={() => people.befriend(p)}>{!tie && <UserPlus size={18} />}{tie === "friend" ? "Đã là bạn" : tie === "sent" ? "Đang chờ trả lời" : "Kết bạn"}</Btn>}
          {people.block && <Btn kind={sure ? "red" : "ghost"} className="flex-1 !px-2 whitespace-nowrap" onClick={block}><Ban size={18} />{tie === "blocked" ? "Bỏ chặn" : sure ? "Bấm lại để chặn" : "Chặn"}</Btn>}
        </div>
      ) : <p className="text-center text-[14px] text-slate-300">Người này chơi khách nên chưa kết bạn được.</p>)}
      <div className="flex gap-2">
        <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={() => people.mute(p)}>{off ? <Eye size={18} /> : <EyeOff size={18} />}{off ? "Hiện lại" : "Ẩn chat và ảnh"}</Btn>
        <Btn kind="ghost" className="flex-1 !px-2 whitespace-nowrap" onClick={() => people.report(p)}><Flag size={18} />Báo cáo</Btn>
      </div>
    </div>
  );
}

/** Hàng nút thả vào một người. Lúc không được thả thì không hiện gì. */
let tossedAt = 0; // chung cho mọi bảng, để đóng bảng này mở bảng khác vẫn phải chờ đủ
function TossRow({ p, onDone }) {
  const people = React.useContext(People);
  const [, wake] = useState(0);
  const wait = tossedAt + TOSS_GAP - Date.now();
  useEffect(() => { if (wait <= 0) return undefined; const t = setTimeout(() => wake((n) => n + 1), wait + 20); return () => clearTimeout(t); }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!people?.toss || !people.tossable(p)) return null;
  return (
    <div role="group" aria-label={`Thả vào ${p.name}`} data-testid="toss-row" className={`flex flex-wrap justify-center gap-x-0.5 gap-y-2 ${wait > 0 ? "[&>[data-toss]]:opacity-40" : ""}`}>
      {Object.entries(TOSSES).filter(([k, x]) => !x.price || people.purse?.items[k] > 0).map(([k, { name, price }]) => (
        <button key={k} type="button" data-toss={k} disabled={wait > 0} onClick={() => { tossedAt = Date.now(); people.toss(p.id, k); onDone(); }} className="relative w-[64px] py-1 active:scale-90 transition-transform text-[12px] font-bold whitespace-nowrap">
          <TossIcon k={k} className="w-12 h-12 mx-auto mb-1" />{name}
          {price && <span data-testid="left" aria-label={`còn ${people.purse.items[k]} cái`} className="absolute top-0 right-0 min-w-[22px] h-[22px] px-1 rounded-full border-2 border-[#0B0B0F] bg-white text-[#0B0B0F] text-[12px] leading-[18px] tabular-nums">{people.purse.items[k]}</span>}
        </button>
      ))}
      {people.shop && <button type="button" onClick={() => { Sound.tap(); people.shop("nem"); }} className="w-[64px] py-1 active:scale-90 transition-transform text-[12px] font-bold whitespace-nowrap"><Coin size={48} className="mx-auto mb-1" />Mua thêm</button>}
    </div>
  );
}
/** Bảng mở ra khi chạm vào một người. */
const PersonSheet = ({ p, crown, onClose }) => (
  <Sheet title={p.name} onClose={onClose}>
    <Face i={p.avatar} className="w-28 h-28 mx-auto mb-2" />
    <TossRow p={p} onDone={onClose} />
    <PlayerActions p={p} crown={crown} />
  </Sheet>
);

/**
 * Lớp phủ diễn đồ ném, thả tim, vỗ tay… lên đúng ô của người bị thả, trên máy của cả phòng. Không chặn thao tác nào.
 * Ô người chơi đánh dấu bằng data-who. Ô đang bị cuộn khuất hoặc bị bảng khác che thì hiện mặt người đó ở phía trên.
 */
const hits = (k) => ["tomato", "egg", "water", "slipper", "cake"].includes(k); // món bay tới đập vào mặt
function TossLayer({ view, me }) {
  const [live, setLive] = useState([]);
  const box = useRef(null);
  const list = view.throws || [];
  const seen = useRef(list.reduce((m, x) => Math.max(m, x.n), 0));
  const timers = useRef([]);
  const tops = useRef(0); // số khung đang hiện ở phía trên, để cái sau đứng cạnh cái trước
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const fresh = list.filter((x) => x.n > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((x) => x.n));
    const o = box.current.getBoundingClientRect();
    const k = box.current.offsetWidth / o.width; // cỡ chữ lớn phóng to cả khung
    /** Tâm và bề rộng khuôn mặt của một người trên màn hình này, null nếu không nhìn thấy. */
    const spot = (id) => {
      for (const tile of document.querySelectorAll(`[data-who="${id}"]`)) {
        const face = tile.querySelector("svg[viewBox='0 -4 100 104']");
        if (!face) continue;
        const r = face.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (r.width && tile.contains(document.elementFromPoint(x, y))) return { face, x: (x - o.left) * k, y: (y - o.top) * k, w: r.width * k };
      }
      return null;
    };
    const calm = window.matchMedia?.("(prefers-reduced-motion:reduce)").matches;
    const shown = fresh.map((x, i) => {
      const at = spot(x.to);
      const w = box.current.offsetWidth;
      const h = box.current.offsetHeight;
      const mid = at || { x: w / 2 + [0, 104, -104][tops.current++ % 3], y: h * 0.27, w: 76 };
      const from = (x.by !== me && spot(x.by)) || { x: w / 2, y: h - 30 };
      // Nhiều người thả cùng lúc vào một người thì lệch nhau một chút.
      const nudge = at ? ((x.n % 3) - 1) * at.w * 0.16 : 0;
      if (i < 3) Sound.toss(x.k);
      if (x.to === me) buzz(hits(x.k) ? [0, 540, 90] : 40);
      if (at && hits(x.k) && !calm) at.face.animate?.([{ transform: "none" }, { transform: "translateY(5px) rotate(-9deg) scale(.93)" }, { transform: "rotate(6deg)" }, { transform: "none" }], { duration: 380, delay: 540 });
      return { ...x, x: mid.x + nudge, y: mid.y, w: mid.w, size: Math.max(58, mid.w * 1.25), dx: from.x - mid.x - nudge, dy: from.y - mid.y, bubble: !at };
    });
    setLive((all) => [...all, ...shown].slice(-8));
    timers.current.push(setTimeout(() => { tops.current -= shown.filter((x) => x.bubble).length; setLive((all) => all.filter((x) => !shown.includes(x))); }, 2500));
  }, [view.throws]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = (id) => view.players.find((p) => p.id === id);
  const name = (id) => (id === me ? "Bạn" : who(id)?.name || "Đã rời");
  return (
    <div ref={box} className="absolute inset-0 z-30 overflow-hidden pointer-events-none" aria-live="polite">
      {live.map((x) => {
        const Scene = SCENE[x.k];
        return Scene && (
          <div key={x.n} data-testid="toss" data-k={x.k} data-to={x.to} data-bubble={x.bubble} className="toss absolute" style={{ left: x.x - x.size / 2, top: x.y - x.size / 2, width: x.size, height: x.size, "--nw": hits(x.k) || x.k === "kiss" ? ".6s" : ".15s" }}>
            {x.bubble && <div className="t-pop absolute -inset-1 rounded-3xl sticker bg-[#DCEBFC] grid place-items-center"><Face i={who(x.to)?.avatar} className="w-[80%]" /></div>}
            <Scene dx={x.dx} dy={x.dy} />
            <div className="t-name absolute top-[94%] inset-x-[-40px] flex justify-center"><b className={`truncate rounded-full bg-[#0B0B0F] px-2 text-[12px] leading-5 ${x.bubble ? "max-w-[150px]" : "max-w-[96px]"}`}>{x.bubble ? `${name(x.by)} ${TOSSES[x.k].did} ${x.to === me ? "bạn" : name(x.to)}` : name(x.by)}</b></div>
            {!x.bubble && <span className="sr-only">{`${TOSSES[x.k].did} ${name(x.to)}`}</span>}
          </div>
        );
      })}
    </div>
  );
}

const REPORT_REASONS = [["chat", "Lời lẽ xúc phạm"], ["photo", "Ảnh không phù hợp"], ["name", "Tên không phù hợp"], ["draw", "Vẽ hoặc viết bậy"], ["cheat", "Phá ván hoặc gian lận"], ["other", "Lý do khác"]];
function ReportSheet({ p, view, onSent, onClose }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    setBusy(true); setError("");
    try {
      const lines = [...view.clues, ...view.chat, ...(view.ghost || []), ...(view.talk || [])].filter((c) => c.id === p.id && c.text).map((c) => c.text).slice(-10);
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
    <div role="dialog" aria-label={title} className="rise w-full max-w-md max-h-[88%] overflow-y-auto noscroll bg-slate-900 border-t-[3px] border-white rounded-t-3xl p-5" style={{ paddingBottom: "max(32px,calc(env(safe-area-inset-bottom) + 14px))" }} onClick={(e) => e.stopPropagation()}>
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

/** Thẻ Hồ Sơ Mật. back: mặt sau riêng, thay cho từ khóa. Nhấn giữ 0,5 giây để quét vân tay, thả tay là úp lại ngay. */
function SecretCard({ word, clown, back, name, avatar, className = "" }) {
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
    <div className={`p3d deal w-full max-w-[290px] mx-auto ${className}`}>
      <div
        role="button" tabIndex={0} aria-label={back ? "Nhấn giữ để xem vai của bạn" : "Nhấn giữ để xem từ khóa bí mật"} data-testid="secret"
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
          {back ? open && back : <>
          <p className="font-bold text-[#0B4AA8]">{open && white ? "Vai của bạn" : "Từ khóa của bạn"}</p>
          <p className="comic text-[42px] break-words max-w-full" data-testid="word">{open ? word : ""}</p>
          <p className="text-sm font-medium text-slate-700">{open && white ? "Bạn không có từ khóa. Nghe mọi người gợi ý rồi nói như thể bạn cũng có. Bị loại thì được đoán từ một lần, trúng là thắng." : open && clown ? <><b className="block text-base text-[#6B21A8]">Bạn là {CLOWN}</b>Đây là từ của Người Trung Thực. Hãy làm cả bàn nghi ngờ, bị bầu loại là bạn thắng.</> : "Không ai biết mình ở phe nào. Nghe kỹ rồi tự suy ra."}</p>
          </>}
        </div>
      </div>
    </div>
  );
}

const sides = (by) => Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, by[r.side]]));
const ROLE_LOOK = { cheat: "bg-[#EF4444] text-white", honest: "bg-[#10B981] text-[#0B0B0F]", white: "bg-white text-[#0B0B0F]", clown: "bg-[#C084FC] text-[#0B0B0F]", ...sides({ wolf: "bg-[#EF4444] text-white", village: "bg-[#10B981] text-[#0B0B0F]" }) };
const ROLE_TEXT = { cheat: "text-[#FF8A8A]", honest: "text-[#34D399]", white: "text-white", clown: "text-[#D3A6FF]", ...sides({ wolf: "text-[#FF8A8A]", village: "text-[#34D399]" }) };
const RoleTag = ({ role }) => <span className={`inline-block rounded-lg px-2 py-0.5 text-[13px] font-extrabold ${ROLE_LOOK[role]}`}>{ROLE_NAME[role]}</span>;

/** Nhãn nhỏ cho biết ghế này là bot. */
const BotTag = ({ className = "" }) => <span className={`inline-block rounded-md bg-[#8FC1F5] text-[#0B0B0F] px-1 text-[10px] leading-[15px] font-extrabold ${className}`}>BOT</span>;

/** Lưới người chơi dùng chung cho phòng chờ, thảo luận và bỏ phiếu. */
/** pic: vẽ người chơi theo kiểu riêng của game, không có thì dùng gương mặt. */
function Grid({ players, me, tag, onKick, compact, pic }) {
  const [who, setWho] = useState(null);
  const picked = players.find((p) => p.id === who);
  const many = compact || players.length > 9;
  return (<>
    {picked && <PersonSheet p={picked} crown onClose={() => setWho(null)} />}
    <div className={`grid gap-2 ${many ? "grid-cols-4" : "grid-cols-3"}`}>
      {players.map((p) => {
        const out = p.inGame && !p.isAlive;
        return (
          <div key={p.id} data-who={p.id} className="relative rounded-2xl border-[3px] px-1 pt-1 pb-1.5 text-center bg-slate-900/75 border-white/10">
            {p.id !== me && <button type="button" aria-label={`Xem ${p.name}`} onClick={() => { Sound.tap(); setWho(p.id); }} className="absolute inset-0 z-10 rounded-2xl" />}
            {pic ? pic(p) : <Face i={p.avatar} dead={out} className={`mx-auto ${compact ? "w-11 h-11" : many ? "w-14 h-14" : "w-16 h-16"} ${out || !p.connected ? "grayscale opacity-60" : ""}`} />}
            <div className="font-bold text-[13px] leading-tight truncate">{p.name}</div>
            <div className="text-[12px] leading-tight h-4 truncate text-slate-300">{!p.connected ? "Mất mạng" : tag?.(p) || (p.id === me ? "Bạn" : "")}</div>
            {p.bot && <BotTag className="absolute top-1 left-1" />}
            {p.host && <Crown size={18} className="absolute top-1 left-1 text-[#F59E0B] fill-[#F59E0B]" aria-label="Chủ phòng" />}
            {onKick && !p.host && <button type="button" aria-label={`Xóa ${p.name}`} onClick={() => onKick(p.id)} className="absolute z-20 -top-1 -right-1 w-9 h-9 grid place-items-center"><span className="w-6 h-6 rounded-full bg-slate-700 grid place-items-center"><X size={14} /></span></button>}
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
      <b className="w-[64px] text-center whitespace-nowrap">{value}</b>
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

const TopBar = ({ onBack, title, children }) => (
  <header className="shrink-0 h-12 flex items-center gap-1">
    {onBack && <IconBtn label="Quay lại" onClick={onBack} className="-ml-2"><ArrowLeft /></IconBtn>}
    <h1 className="comic text-2xl flex-1 truncate">{title}</h1>{children}<Gear className="-mr-2" />
  </header>
);

const PhaseBar = ({ view, title, sub }) => (
  <header className="shrink-0 flex items-center gap-3 py-1">
    <Gear className="-ml-2" />
    <div className="flex-1 min-w-0"><h1 className="comic text-[26px] truncate">{title}</h1><p className="text-[14px] text-slate-300 truncate">{sub}</p></div>
    <Ring view={view} />
  </header>
);

const Spectate = ({ view, text, me }) => (
  <Screen top={<PhaseBar view={view} title="Đang quan sát" sub={text} />} center><Grid players={view.players.filter((p) => p.inGame)} me={me} /></Screen>
);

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
function Chat({ view, me, onEmote, only, title = "Trò chuyện", empty = "Hỏi han, chất vấn nhau ở đây.", ghostName = "Người bị loại", className = "flex-1 min-h-[96px] mt-2" }) {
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
          {[["ghost", ghostName], ["all", "Cả bàn"]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={cur === k} onClick={() => { Sound.tap(); setTab(k); }} className={`flex-1 min-h-[44px] text-[14px] font-bold whitespace-nowrap border-b-[3px] ${cur === k ? "border-[#C084FC] text-white" : "border-transparent text-slate-400"}`}>
              {label}{cur !== k && fresh[k] && <span className="inline-block w-2 h-2 ml-1.5 rounded-full bg-[#F59E0B] align-middle"><span className="sr-only">có tin mới</span></span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="shrink-0 flex items-center justify-between pl-3 pr-1">
          <h2 className="text-[13px] font-bold text-slate-400 py-2 whitespace-nowrap max-[340px]:hidden">{dead ? ghostName : title}</h2>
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
          <p key={c.n} className="break-words"><b className={c.id === me ? "text-[#F59E0B]" : cur === "ghost" ? "text-[#D3A6FF]" : "text-[#8FC1F5]"}>{c.id === me ? "Bạn" : view.players.find((p) => p.id === c.id)?.name || c.name || "Đã rời"}:</b> {c.text}</p>
        )) : <p className="text-slate-400">{cur === "ghost" ? "Chỉ những người đã ra khỏi ván đọc được khung này." : empty}</p>}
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

/** Điểm cộng dồn của cả phòng qua các ván. Sau mỗi ván có thêm điểm vừa được, vai trò và số bậc lên xuống. */
function Ranking({ view, me, tap }) {
  const [who, setWho] = useState(null);
  const picked = view.players.find((p) => p.id === who);
  return (<>
    {picked && <PersonSheet p={picked} onClose={() => setWho(null)} />}
    <ol className="space-y-1.5" data-testid="ranking">
      {[...view.players].sort((a, b) => a.rank - b.rank).map((p) => (
        <li key={p.id} data-who={p.id} className={`${GLASS} relative pl-2 pr-3 py-1 flex items-center gap-2 ${p.id === me ? "!border-[#F59E0B]" : ""}`}>
          <span className="w-7 text-center font-extrabold leading-tight">
            {p.rank === 1 && p.score > 0 ? <Trophy size={18} className="text-[#F59E0B] mx-auto" aria-label="Hạng nhất" /> : p.rank}
            {p.up !== 0 && <span className={`block text-[12px] ${p.up > 0 ? "text-[#34D399]" : "text-[#FF8A8A]"}`} aria-label={`${p.up > 0 ? "Lên" : "Xuống"} ${Math.abs(p.up)} bậc`}>{p.up > 0 ? "▲" : "▼"}{Math.abs(p.up)}</span>}
          </span>
          <Face i={p.avatar} className="w-10 h-10 shrink-0" />
          <span className="flex-1 min-w-0 leading-tight">
            <b className="block truncate text-[15px]">{p.name}{p.id === me ? " (bạn)" : ""}{p.bot && <BotTag className="ml-1.5 align-[2px]" />}</b>
            <span className="block truncate text-[13px] text-slate-300">{p.role ? <b className={ROLE_TEXT[p.role]}>{ROLE_NAME[p.role]}</b> : `Thắng ${p.wins} ván`}</span>
          </span>
          {p.gain > 0 && <span className="text-[#34D399] font-bold">+{p.gain}</span>}<b className="text-xl tabular-nums min-w-[32px] text-right">{p.score}</b>
          {tap && p.id !== me && <button type="button" aria-label={`Xem ${p.name}`} onClick={() => { Sound.tap(); setWho(p.id); }} className="absolute inset-0 rounded-2xl" />}
        </li>
      ))}
    </ol>
  </>
  );
}

const Segment = ({ label, value, options, onChange }) => (
  <div className="flex rounded-xl bg-slate-800 p-1" role="group" aria-label={label}>
    {options.map(([k, text]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => { Sound.tap(); onChange(k); }} className={`${options.length > 4 ? "flex-auto" : "flex-1"} min-h-[40px] rounded-lg font-bold whitespace-nowrap ${options.length > 4 ? "px-0.5 text-[12px] min-[360px]:text-[13px]" : options.length > 3 ? "px-1 text-[13px]" : options.length > 2 ? "px-2 text-[14px]" : "px-2"} ${value === k ? "bg-[#DCEBFC] text-[#0B0B0F]" : "text-slate-300"}`}>{text}</button>)}
  </div>
);

/** Huy hiệu bậc, vẽ cùng nét với nhân vật. */
const Medal = ({ tier, className = "" }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <path d="M24 1.5 L43 9 V24 Q42 39 24 46.5 Q6 39 5 24 V9 Z" fill="#fff" />
    <g stroke="#0B0B0F" strokeWidth="2.8" strokeLinejoin="round"><path d="M24 6 L39 12 V24 Q38 36 24 42 Q10 36 9 24 V12 Z" fill={TIERS[tier][2]} /><path d="M24 13 L27.2 20 L34.5 20.8 L29 25.8 L30.6 33 L24 29.2 L17.4 33 L19 25.8 L13.5 20.8 L20.8 20 Z" fill="#fff" strokeWidth="2.2" /></g>
  </svg>
);
/** Vừa lên bậc trong bảng xếp hạng chung. */
const TierUp = ({ name }) => <p className="rise mt-3 shrink-0 flex items-center justify-center gap-2 font-bold text-[#F59E0B]"><Medal tier={TIERS.findIndex((t) => t[0] === name)} className="w-9 h-9" />Bạn vừa lên bậc {name}!</p>;
/** Danh hiệu cuối ván. names: tên và lời của từng danh hiệu trong game đó. */
function TitleList({ view, me, titles, names }) {
  const list = (titles || []).map((t) => ({ ...t, p: view.players.find((p) => p.id === t.id) })).filter((t) => t.p && names[t.k]);
  if (!list.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-2 mt-2 shrink-0" aria-label="Danh hiệu ván này" data-testid="titles">
      {list.map(({ k, n, p }, i) => (
        <li key={k} className={`rise ${GLASS} min-w-0 p-1.5 pr-2 flex items-center gap-1.5 ${p.id === me ? "!border-[#F59E0B]" : ""}`} style={{ animationDelay: `${0.25 + i * 0.15}s`, animationFillMode: "backwards" }}>
          <Face i={p.avatar} className="w-11 h-11 shrink-0" />
          <div className="min-w-0 leading-tight"><b className="comic block text-[19px] text-[#F59E0B] whitespace-nowrap">{names[k].name}</b><span className="block truncate text-[14px] font-semibold">{p.name}</span><span className="block text-[12px] text-slate-300">{names[k].say(n)}</span></div>
        </li>
      ))}
    </ul>
  );
}

export {
  Medal, TierUp, TitleList, PersonSheet, TossRow, TossLayer, Coin,
  accountMode, readProfile,
  box, local, session, Seat, cleanUser, USER_OK, PASS_MIN, hex, hashPass, CLOUD, Cloud, Accounts, slot, own, PHOTO_FILE_MAX, PHOTO_SIDE, PHOTO_CHARS,
  cleanPhoto, Photos, shrinkPhoto, myPid, TIERS, tierOf, MUSIC_SRC, GAME_TRACKS, trackUrl, PREFS, Music, Sound, buzz, SKIN, AVATARS, faceIndex, HAIR, MOUTH, HEAD,
  Bust, Face, Hero, CSS, GLASS, FIELD, Btn, IconBtn, ROLE_NAME, OpenSettings, Gear, Screen, People, muteKey, PlayerActions, REPORT_REASONS, ReportSheet,
  Sheet, useCountdown, Ring, SecretCard, ROLE_LOOK, ROLE_TEXT, RoleTag, BotTag, Grid, Stepper, Alert, Switch, TopBar, PhaseBar, Spectate, Emote, EmoteRain, Chat,
  GhostForm, Ranking, Segment,
};
