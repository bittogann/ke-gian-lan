/** Hướng dẫn thêm game vào màn hình điện thoại. Chỉ hiện trên điện thoại và khi chưa mở từ icon. */
import React, { useEffect, useState } from "react";
import { Check, Copy, Download, Share } from "lucide-react";
import { Btn, CLOUD, Sheet, Sound } from "./chung.jsx";
import { ANDROID, APP, INSIDE, IOS, Install } from "./ung-dung.js";

export const CAN_INSTALL = !!CLOUD && !APP && (IOS || ANDROID);

const Step = ({ n, children }) => (
  <li className="flex gap-3 items-start"><b className="shrink-0 w-8 h-8 rounded-full bg-[#F59E0B] text-[#0B0B0F] grid place-items-center">{n}</b><span className="pt-1 flex-1 min-w-0">{children}</span></li>
);
const Key = ({ children }) => <b className="text-white">{children}</b>;

export function InstallSheet({ onClose }) {
  const [, redraw] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => { Install.watch = () => redraw((n) => n + 1); return () => { Install.watch = () => {}; }; }, []);
  const copy = () => { Sound.tap(); navigator.clipboard?.writeText(`${window.location.origin}/`).then(() => setCopied(true), () => {}); };
  const install = async () => {
    const e = Install.event;
    Install.event = null; // mỗi lời mời chỉ dùng được một lần
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") onClose(); else redraw((n) => n + 1);
  };
  return (
    <Sheet title="Cài game lên điện thoại" onClose={onClose}>
      <div className="flex items-center gap-4 mb-5">
        <img src="/icon-192.png" alt="" className="w-16 h-16 rounded-2xl shrink-0" />
        <p className="text-[15px] leading-snug text-slate-200">Game có icon riêng trên màn hình chính, mở ra là chơi toàn màn hình, không còn thanh địa chỉ.</p>
      </div>
      {INSIDE ? (<>
        <p className="text-base leading-relaxed text-slate-200 mb-4">Bạn đang mở game bên trong một ứng dụng khác nên chưa cài được. Chép link rồi dán vào <Key>{IOS ? "Safari" : "Chrome"}</Key>, sau đó bấm Cài game lần nữa.</p>
        <Btn className="w-full" onClick={copy}>{copied ? <Check size={20} /> : <Copy size={20} />}{copied ? "Đã chép link" : "Chép link game"}</Btn>
      </>) : IOS ? (
        <ol className="space-y-4 text-base leading-snug text-slate-200">
          <Step n={1}>Bấm nút <Key>Chia sẻ</Key> <Share size={19} className="inline -mt-1 text-[#8FC1F5]" /> của trình duyệt. Không thấy thì bấm nút ba chấm cạnh thanh địa chỉ trước.</Step>
          <Step n={2}>Kéo xuống, chọn <Key>Thêm vào MH chính</Key> (có máy ghi là Thêm vào Màn hình chính).</Step>
          <Step n={3}>Nếu có dòng <Key>Mở dưới dạng ứng dụng web</Key> thì để bật, rồi bấm <Key>Thêm</Key>.</Step>
        </ol>
      ) : Install.event ? (
        <Btn className="w-full" onClick={install}><Download size={20} />Cài ngay</Btn>
      ) : (
        <ol className="space-y-4 text-base leading-snug text-slate-200">
          <Step n={1}>Bấm nút <Key>ba chấm</Key> ở góc trình duyệt.</Step>
          <Step n={2}>Chọn <Key>Thêm vào màn hình chính</Key> hoặc <Key>Cài đặt ứng dụng</Key>.</Step>
        </ol>
      )}
      {IOS && !INSIDE && <p className="mt-5 text-[14px] text-slate-300">Lần đầu mở từ icon, có thể bạn phải đăng nhập lại.</p>}
    </Sheet>
  );
}
