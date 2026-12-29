/* Phép tính gốc của BitParty: hướng, khoảng cách, giữ người trong sân. bit-luat.js, bit-tro.js và máy người chơi dùng chung. */
import { GAMES, RAD, TURNS } from "./bit-config.js";

const dirOf = (d) => { if (!d) return [0, 0]; const a = ((d - 1) / TURNS) * Math.PI * 2; return [Math.sin(a), Math.cos(a)]; }; // 1 là về phía người xem
const toDir = (x, z) => (Math.hypot(x, z) < 1e-6 ? 0 : (Math.round((Math.atan2(x, z) / (Math.PI * 2)) * TURNS + TURNS) % TURNS) + 1);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Đẩy người p ra khỏi vật cản và giữ trong sân. */
function hold(key, p, pad = RAD) { for (let k = 0; k < 3; k++) { const { x, z } = p; push(key, p, pad); if (p.x === x && p.z === z) return; } } // kẹt giữa hai vật thì đẩy vài lượt mới ra hẳn
function push(key, p, pad) {
  const { wide, tall, round = [], boxes = [] } = GAMES[key];
  for (const [x, z, r] of round) {
    const dx = p.x - x; const dz = p.z - z; const d = Math.hypot(dx, dz); const need = r + pad;
    if (d < need) { if (d < 1e-6) p.z = z + need; else { p.x = x + (dx / d) * need; p.z = z + (dz / d) * need; } }
  }
  for (const [x, z, a, b] of boxes) {
    const dx = p.x - x; const dz = p.z - z; const nx = Math.max(-a, Math.min(a, dx)); const nz = Math.max(-b, Math.min(b, dz)); const ex = dx - nx; const ez = dz - nz; const d = Math.hypot(ex, ez);
    if (d >= pad) continue;
    if (d > 1e-6) { p.x = x + nx + (ex / d) * pad; p.z = z + nz + (ez / d) * pad; } // tâm ở ngoài hộp
    else if (a - Math.abs(dx) < b - Math.abs(dz)) p.x = x + Math.sign(dx || 1) * (a + pad); else p.z = z + Math.sign(dz || 1) * (b + pad);
  }
  if (wide) { p.x = Math.max(pad - wide / 2, Math.min(wide / 2 - pad, p.x)); p.z = Math.max(pad - tall / 2, Math.min(tall / 2 - pad, p.z)); }
}

/** Bị loại khỏi vòng. */
function gone(s, i, e) { const p = s.ps[i]; Object.assign(p, { alive: false, out: s.t, dash: 0, d: 0 }); e.push(["out", i]); }
export { dirOf, dist, gone, hold, toDir };
