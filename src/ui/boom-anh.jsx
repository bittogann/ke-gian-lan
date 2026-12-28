/*
 * Ảnh nhân vật, áo và bom của Đặt Boom cho cửa hàng, phòng chờ và bảng thông tin. Chụp ngay trên máy từ hình 3D trong boom-canh.js, không có tệp ảnh nào.
 * Chưa tải xong hình 3D, hoặc máy không vẽ được 3D, thì hiện gương mặt thường.
 */
import React, { useEffect, useState } from "react";
import { Bomb, Skull } from "lucide-react";
import { readWorn } from "../game/trang-tri.js";
import { AVATARS, Face, faceIndex } from "./chung.jsx";

let loading = null;
/** Tải khung cảnh 2.5D. Gọi sớm ở phòng chờ để vào trận khỏi đợi. */
export function loadBoom() {
  if (window.KGL_BOOM) return Promise.resolve(window.KGL_BOOM);
  loading = loading || new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = window.KGL_BOOM_SRC || "boom.js";
    s.onload = () => (window.KGL_BOOM ? ok(window.KGL_BOOM) : no(new Error("boom")));
    s.onerror = () => no(new Error("boom"));
    document.head.append(s);
  }).catch((e) => { loading = null; throw e; });
  return loading;
}

/** Vẻ ngoài của một người trong trận. a: số nhân vật hoặc dòng "3:abc:non-la.nv-meo" máy chủ gửi, worn: đồ đang đeo khi a không kèm sẵn. */
export function dressed(a, worn) {
  const { mu, nv, ao, bom } = readWorn(worn ?? (typeof a === "string" ? a.split(":")[2] : ""));
  return { look: AVATARS[faceIndex(a)], hat: mu === "non-la", nv, ao, bom };
}

const shots = new Map();
let line = Promise.resolve();
/** Chụp lần lượt từng ảnh, nghỉ giữa hai ảnh để màn hình không khựng. wanted: hết cần thì bỏ qua. */
function shoot(key, who, wanted) {
  line = line.catch(() => {}).then(loadBoom).then((B) => new Promise((ok) => { setTimeout(() => ok(B), 0); })).then((B) => {
    if (shots.has(key) || !wanted()) return;
    if (shots.size > 160) shots.delete(shots.keys().next().value);
    shots.set(key, B.snap(who));
  });
  return line.then(() => shots.get(key));
}
function useShot(who) {
  const key = JSON.stringify(who);
  const [url, setUrl] = useState(() => shots.get(key) || "");
  useEffect(() => {
    let on = true;
    if (shots.has(key)) setUrl(shots.get(key)); else shoot(key, who, () => on).then((u) => { if (on && u) setUrl(u); }, () => {});
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}

/** Cả người. body: chụp gần thân cho rõ áo. */
export function Doll({ i, worn, color, body, className = "" }) {
  const { bom, ...who } = dressed(i, worn);
  const url = useShot({ ...who, color, body });
  return url ? <img src={url} alt="" draggable="false" className={`object-contain ${className}`} data-doll={who.nv || who.ao || "mat"} /> : <span className={`grid place-items-center ${className}`}><Face i={i} className="w-2/3" /></span>;
}
/** Quả bom k. */
export function BombPic({ k, className = "" }) {
  const url = useShot({ bom: k });
  return url ? <img src={url} alt="" draggable="false" className={`object-contain ${className}`} data-doll={k} /> : <span className={`grid place-items-center ${className}`}><Bomb size={34} /></span>;
}
/** Chân dung boss của bản đồ k. */
export function Foe({ k, className = "" }) {
  const url = useShot({ boss: k });
  return url ? <img src={url} alt="" draggable="false" className={`object-contain ${className}`} data-doll={k} /> : <span className={`grid place-items-center ${className}`}><Skull size={30} /></span>;
}
function Head({ who, dead, className }) {
  const url = useShot({ look: who.look, nv: who.nv, ao: who.ao, color: who.color, near: true });
  return <img src={url || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="} alt="" draggable="false" className={`object-contain ${className}`} style={dead ? { filter: "grayscale(1)" } : undefined} data-doll={who.nv} />;
}
/** Đầu của một người trong Đặt Boom: ai dùng nhân vật mua thì hiện nhân vật đó, còn lại là gương mặt thường. */
export function Mug({ i, color, dead, className = "" }) {
  const who = dressed(i);
  return who.nv ? <Head who={{ ...who, color }} dead={dead} className={className} /> : <Face i={i} dead={dead} className={className} />;
}
