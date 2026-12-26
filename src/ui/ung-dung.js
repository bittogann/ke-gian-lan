/*
 * Game mở từ icon trên màn hình điện thoại, như một ứng dụng: nhận biết, và sửa vài chỗ iPhone chạy khác Safari.
 * Hướng dẫn cài cho người chơi ở cai-game.jsx. Tên, icon, kiểu mở ở icon/manifest.webmanifest.
 */
const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(ua);
/** Đang mở từ icon, không có thanh địa chỉ. */
const APP = typeof window !== "undefined" && (navigator.standalone === true || !!window.matchMedia?.("(display-mode: standalone)").matches);
/** Trình duyệt nằm trong Zalo, Facebook...: không thêm được vào màn hình chính. */
const INSIDE = /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|BytedanceWebview|; wv\)/i.test(ua) || (IOS && !/Safari\//.test(ua));

/* Android cho game tự bật hộp thoại cài. Giữ lại lời mời đó để dùng khi người chơi bấm nút. */
const Install = { event: null, watch: () => {} };
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); Install.event = e; Install.watch(); });
  window.addEventListener("appinstalled", () => { Install.event = null; Install.watch(); });
}

/* iPhone, chỉ khi mở từ icon: có bản iOS gõ phím xong thì trang bị lùn đi, hở một dải đen ở đáy. Dựng lại khung để máy đo lại chiều cao. */
if (APP && IOS) {
  const tall = {};
  const side = () => (window.innerWidth > window.innerHeight ? "ngang" : "doc");
  const note = () => { tall[side()] = Math.max(tall[side()] || 0, window.innerHeight); };
  const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
  note();
  window.addEventListener("resize", note);
  document.addEventListener("focusout", () => setTimeout(() => {
    const root = document.querySelector(".kgl");
    if (!root || typing() || tall[side()] - window.innerHeight <= 4) return;
    const at = [...root.querySelectorAll("*")].filter((x) => x.scrollTop > 0).map((x) => [x, x.scrollTop]);
    root.style.display = "none";
    void root.offsetHeight;
    root.style.display = "";
    at.forEach(([x, y]) => { x.scrollTop = y; });
  }, 450));
}

export { ANDROID, APP, INSIDE, IOS, Install };
