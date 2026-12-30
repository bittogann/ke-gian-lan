# Kẻ Gian Lận

Game tiệc tùng online tiếng Việt, gồm sáu game: Gián Điệp, Ma Sói, Họa Sĩ Tay Mơ (vẽ và đoán), Đặt Boom (đặt bom 2.5D), BitParty (20 trò ngắn) và Võ Đài Loạn Đả (đánh văng nhau khỏi đài). Mã nguồn ở GitHub, Cloudflare tự đóng gói và đưa lên mạng mỗi khi nhánh `main` có thay đổi.

## Cấu trúc: đổi tính năng thì sửa ở đâu

| Thư mục | Là gì | Khi thêm tính năng |
|---|---|---|
| `src/ui/` | Màn hình, âm thanh, hình vẽ | Sửa thoải mái |
| `src/game/` | Luật chơi, AI tạo từ, bộ lọc lời xấu | Sửa thoải mái |
| `src/online/` | Nền online: kết nối, phòng, tài khoản, xếp hạng, quản trị | Bình thường không phải đụng tới |
| `migrations/` | Các bảng dữ liệu | Chỉ thêm tệp mới, không sửa tệp cũ. Máy chủ tự chạy tệp mới |
| `nhac/` | Nhạc và tiếng động | Thay hoặc thêm tệp mp3 |
| `icon/` | Icon trên tab và màn hình điện thoại | Thay hình thì giữ nguyên tên và cỡ từng tệp. `icon-512-tron.png` cho máy Android cắt icon thành hình tròn. `manifest.webmanifest` cho game mở toàn màn hình khi thêm vào màn hình chính, hướng dẫn cài ở `src/ui/cai-game.jsx` |

Sáu game dùng chung phòng, tài khoản, chat, điểm và xếp hạng:

| | Luật | Màn hình |
|---|---|---|
| Phần chung | `src/game/table.js` | `src/ui/chung.jsx`, `src/ui/KeGianLan.jsx` |
| Gián Điệp | `src/game/engine.js`, `config.js`, `ai.js` | `src/ui/KeGianLan.jsx` |
| Ma Sói | `src/game/wolf.js`, `wolf-config.js` | `src/ui/MaSoi.jsx`, hình các vai ở `src/ui/vai.jsx` |
| Họa Sĩ Tay Mơ | `src/game/draw.js`, `draw-config.js` | `src/ui/HoaSi.jsx`, bảng vẽ ở `src/ui/bang-ve.js` |
| Đặt Boom | `src/game/boom.js`, bàn đấu `boom-luat.js`, bot `boom-bot.js`, boss `boom-trum.js`, số liệu `boom-config.js` | `src/ui/DatBoom.jsx`, cảnh 2.5D `src/ui/boom-canh.js`, các bản đồ `src/ui/boom-map.js`, chất liệu bề mặt `src/ui/boom-chat.js`, nhân vật và áo `src/ui/boom-nguoi.js`, động tác `src/ui/boom-dong.js`, bom mua bằng xu `src/ui/boom-bom.js`, ảnh cho cửa hàng `src/ui/boom-anh.jsx`, boss `src/ui/boom-trum.js`, khối dựng hình `src/ui/boom-hinh.js`, đường mạng nhanh `src/ui/boom-may.js` |
| BitParty | `src/game/bit.js`, luật `bit-luat.js` và `bit-tro.js`, bot `bit-bot.js`, gói tin `bit-mang.js`, số liệu `bit-config.js` | `src/ui/BitParty.jsx`, cảnh 2.5D `src/ui/bit-canh.js`, chụp nền đứng yên cho nhẹ máy `src/ui/bit-nen.js`, 20 sân `src/ui/bit-san.js`, đồ vật `src/ui/bit-vat.js`, vân bề mặt `src/ui/bit-ve.js`, ánh sáng `src/ui/bit-sang.js`, lúc nào làm động tác gì `src/ui/bit-dien.js` (các động tác ở `boom-dong.js`), đường mạng nhanh `src/ui/bit-may.js` |
| Võ Đài Loạn Đả | `src/game/vo.js`, luật `vo-luat.js`, bot `vo-bot.js`, gói tin `vo-mang.js`, số liệu `vo-config.js` | `src/ui/VoDai.jsx`, cảnh 2.5D `src/ui/vo-canh.js`, ba võ đài `src/ui/vo-san.js`, nhân vật `src/ui/vo-si.js`, thế đánh `src/ui/vo-the.js`, hiệu ứng `src/ui/vo-hieu.js`, vũ khí `src/ui/vo-do.js`, huy hiệu hạng `src/ui/vo-huy.js`, đường mạng nhanh `src/ui/vo-may.js` |

- **Thêm vai Ma Sói:** khai báo trong `ROLES` và `SPECIALS` (`wolf-config.js`), xử lý việc của vai trong `wolf.js`, vẽ hình trong `ART` (`vai.jsx`).
- **Thêm một thứ để thả vào người khác** (như cà chua), hoặc đổi giá: sửa `TOSSES` (`config.js`), không có `price` là miễn phí, vẽ hình và cảnh trong `src/ui/cam-xuc.jsx`, tiếng ở `Sound.toss` (`chung.jsx`). Lúc nào được thả do `tossable()` trong `config.js` quyết định; đừng mở vào ban đêm Ma Sói, sẽ lộ vai.
- **Thêm đồ trang trí** (mũ, kính, khung, hiệu ứng vào phòng) hoặc đổi giá: sửa `DECOR` (`src/game/trang-tri.js`), vẽ hình cùng tên trong `src/ui/trang-tri.jsx`. Món đã bán ra thì đừng đổi tên hay bỏ.
- **Thêm nhân vật, áo, bom của Đặt Boom** hoặc đổi giá: cũng ở `DECOR` (`nv-…`, `ao-…`, `bom-…`), hình 3D cùng tên trong `src/ui/boom-nguoi.js` và `src/ui/boom-bom.js`. Ảnh trong cửa hàng chụp thẳng từ hình 3D trên máy người chơi, không có tệp ảnh.
- **Thêm nhiệm vụ ngày**, đổi xu điểm danh: `QUESTS`, `POOLS` và `STREAK` trong `src/game/nhiem-vu.js`. Tiến độ chỉ cộng khi hết ván, đừng hiện giữa ván vì sẽ lộ vai.
- **Đổi tên game vẽ, màu, cỡ bút, điểm, thời gian:** tên ở `GAMES` (`KeGianLan.jsx`), còn lại ở đầu `draw-config.js`. Đừng đổi thứ tự màu, vì nét vẽ gửi đi bằng số thứ tự.
- **Thêm game nữa:** viết một lớp kế thừa `Table`, viết cách chơi của bot (`BRAINS` trong `bot.js`, không có thì game đó tự ẩn nút bot), ghi tên vào `src/game/games.js` và `GAMES` trong `KeGianLan.jsx`.

Chat ở phòng chờ là danh sách riêng (`talk` trong `table.js`, `LobbyChat` trong `KeGianLan.jsx`): chỉ gửi đi lúc ở phòng chờ, giữ 60 tin gần nhất, mất khi phòng đóng.

Thêm một thao tác mới cho người chơi chỉ cần hai chỗ: xử lý trong `act()` của `src/game/engine.js` hoặc `wolf.js`, và gọi `ctl.act("TEN_THAO_TAC", dữ_liệu)` ở giao diện. Nền online chuyển đi mà không cần biết đó là gì.

Ba quy tắc giữ cho việc cập nhật an toàn:

1. Đổi cấu trúc dữ liệu của ván (bỏ hoặc đổi nghĩa một trường) thì tăng `SCHEMA` trong tệp luật của game đó. Phòng đang mở sẽ về phòng chờ, giữ người, điểm và cài đặt. Chỉ thêm trường mới có giá trị mặc định thì không cần.
2. Cần thêm bảng hoặc cột thì tạo tệp mới trong `migrations/`, chỉ thêm, không xóa hay đổi tên cái đang dùng.
3. Từ khóa và vai trò chỉ được đưa vào `secret()` hoặc `viewFor()`, không bao giờ vào `view()`.

## Tải lên GitHub bằng tay

1. Giải nén tệp zip, mở thư mục `ke-gian-lan` vừa giải nén.
2. Mở https://github.com/bittogann/ke-gian-lan/upload bằng Chrome hoặc Edge. Nếu không vào được thì mở kho, bấm **Add file**, **Upload files**. Kho còn trống thì bấm **uploading an existing file**.
3. Bấm Ctrl+A để chọn hết những gì **bên trong** thư mục, kéo cả vào trang. Đợi hiện đủ các tệp. Mọi thứ phải lên cùng một lần, và `package.json` phải nằm ngay ngoài cùng của kho.
4. Chọn **Commit directly to the main branch** rồi bấm **Commit changes**.

## Nối với Cloudflare lần đầu

1. **Tạo cơ sở dữ liệu.** Trong [Cloudflare](https://dash.cloudflare.com) mở **D1 SQL database**, bấm **Create Database**, đặt tên `ke-gian-lan`, vị trí Asia-Pacific, bấm **Create**. Chép lại **Database ID**.
2. **Nối kho code.** Mở **Workers & Pages**, bấm **Create application**, chọn **GitHub**, cho phép truy cập kho `ke-gian-lan` rồi chọn nó.
   - Tên: `ke-gian-lan` (phải đúng y như vậy)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Biến lúc build (Build variables): tên `D1_ID`, giá trị là Database ID ở bước 1
   - Tắt build cho các nhánh khác `main` nếu có lựa chọn đó
   - Bấm **Save and Deploy**

   Không thấy chỗ điền biến thì cứ bấm deploy. Lần đầu sẽ báo thiếu mã; khi đó vào **Settings**, mục **Build**, thêm biến `D1_ID` rồi bấm build lại.
3. **Đặt mật khẩu quản trị.** Mở Worker `ke-gian-lan`, vào **Settings**, mục **Variables and Secrets**, bấm **Add**, chọn loại **Secret**, tên `ADMIN_PASSWORD`, giá trị là mật khẩu mới từ 8 ký tự, bấm **Deploy**.
4. Mở game, đăng nhập `bittogan` bằng mật khẩu đó. Lần đăng nhập đầu tiên tạo tài khoản quản trị.

## Mỗi lần cập nhật

Tải lên GitHub y như lần đầu: kéo hết nội dung thư mục mới vào, GitHub tự thay tệp trùng tên. Không cần xóa gì trước, và không phải làm gì trên Cloudflare. Cloudflare tự đóng gói, thử luật chơi, thử dựng các bảng rồi mới đưa lên. Hỏng bước nào thì bản đang chạy vẫn giữ nguyên.

- Tài khoản, điểm và báo cáo nằm riêng trong cơ sở dữ liệu, cập nhật code không động tới.
- Có bảng mới thì máy chủ tự thêm ở lần chạy đầu tiên.
- Phòng đang chơi được giữ, chậm nhất khoảng 5 phút thì chuyển sang bản mới. Trang đang mở tự tải lại và về đúng chỗ ngồi.

## Khi có sự cố

- **Bản mới bị lỗi:** mở Worker, mục **Deployments**, chọn bản trước rồi quay lại bản đó. Chỉ lùi code, dữ liệu giữ nguyên.
- **Dữ liệu bị hỏng:** Cloudflare tự lưu lịch sử cơ sở dữ liệu, gói miễn phí lùi được về bất kỳ phút nào trong 7 ngày gần nhất: `npx wrangler d1 time-travel restore ke-gian-lan --timestamp=2026-12-25T06:00:00Z`. Lệnh này ghi đè dữ liệu hiện tại. Đừng xóa cơ sở dữ liệu, vì xóa thì lịch sử cũng mất.
- **Muốn giữ bản sao lâu hơn:** `npx wrangler login` rồi `npm run backup`. Tệp tải về có thông tin tài khoản, giữ kín, không đưa lên GitHub.
- **Người chơi quên mật khẩu:** họ bấm **Đăng nhập**, **Quên mật khẩu?** rồi để lại Zalo hoặc Facebook. Bạn mở **Cài đặt**, **Quản trị**, **Mật khẩu**, hỏi lại vài điều để chắc đúng chủ, bấm **Tạo mã** rồi chép lời nhắn gửi cho họ. Ai nhắn thẳng cho bạn thì tìm họ ở mục **Người chơi** và bấm **Tạo mã đặt lại mật khẩu**. Mã dùng một lần, hết hạn sau 24 giờ. Yêu cầu và cách liên lạc tự xóa sau 7 ngày nếu không xử lý.
- **Quên mật khẩu quản trị:** đổi `ADMIN_PASSWORD` thành giá trị mới rồi đăng nhập bằng giá trị đó.
- **Kiểm tra bản đang chạy:** `npm run check -- https://dia-chi-cua-game`

## Chạy trên máy tính

Cần Node.js 22 trở lên.

    npm install
    npm run dev        # mở http://localhost:8787
    npx playwright-core install chromium   # một lần, để chạy bài thử bằng trình duyệt
    npm test           # khoảng 8 phút; máy Mac/Windows đặt biến CHROMIUM nếu trình duyệt nằm chỗ khác

## Claude

Có khóa Claude thì mọi việc cần AI (từ khóa Gián Điệp, từ để vẽ, bot) nhờ Claude trước. Chưa có khóa, hết tiền, hết mức trong ngày hoặc Claude lỗi thì game tự dùng AI miễn phí của Cloudflare như trước.

**Lấy khóa và bật:**

1. Mở https://platform.claude.com, đăng nhập hoặc tạo tài khoản.
2. Mở https://platform.claude.com/spending/billing, bấm **Buy credits**, nạp ít nhất 5 đô la. Đừng bật auto-reload nếu không muốn bị tự trừ thêm tiền. Gói Claude Max, Ultra hoặc Team có tặng tiền API hằng tháng: nhận ở claude.ai, **Settings**, **Billing**, mục **API credits**.
3. Mở https://platform.claude.com/spending/spend-limits, bấm **Set limit** ở **Monthly spend limit**, đặt ví dụ 10 đô la.
4. Mở https://platform.claude.com/keys/api-keys, bấm **Create key** (nếu được hỏi cách kết nối thì chọn **Somewhere else**), đặt tên `ke-gian-lan`, **Scope** chọn một workspace, không chọn Organization. Chép khóa ngay, vì chỉ hiện một lần.
5. Trong Cloudflare mở Worker `ke-gian-lan`, **Settings**, **Variables and Secrets**, **Add**, loại **Secret**, tên `ANTHROPIC_API_KEY`, dán khóa vào, bấm **Deploy**.
6. Trong game mở **Cài đặt**, **Quản trị**, **AI**, bấm **Thử Claude**.

Đừng gửi khóa cho ai, đừng đưa lên GitHub. Lỡ lộ thì xóa khóa đó trong Claude Console rồi tạo khóa mới.

**Đổi loại Claude, mức tiêu mỗi ngày, tắt hẳn:** cũng ở **Quản trị**, **AI**. Mặc định là Haiku 5.5, tối đa 0,5 đô la mỗi ngày, tính từ 7 giờ sáng. Danh sách loại và giá nằm ở `CLAUDES` trong `src/game/claude.js`; Anthropic đổi giá thì sửa ở đó. Phần gọi Claude nằm ở `src/online/claude.js`. Mọi câu hỏi đi qua một phòng đặc biệt đặt ở Mỹ, vì phòng ở châu Á có khi nằm tại Hồng Kông, nơi Claude không phục vụ.

Khi bot trò chuyện, vài tin chat gần nhất kèm tên người chơi được gửi cho AI để bot trả lời đúng ý. Có khóa Claude thì những tin đó gửi tới Anthropic.

## AI miễn phí của Cloudflare

Không có Claude thì máy chủ dùng Workers AI của Cloudflare, chủ phòng không cần key. Gói miễn phí có 10.000 đơn vị mỗi ngày, làm mới lúc 7 giờ sáng giờ Việt Nam. Hết lượt thì AI báo lỗi chứ không trừ tiền, và game báo cả phòng hẹn chơi lại sau 7 giờ sáng. Chủ phòng nào có key Groq hoặc Gemini thì bấm "Bạn có key AI riêng?" để chơi tiếp. Mỗi mạng và mỗi tài khoản dùng tối đa 30 ván miễn phí một ngày, đổi số này ở `DAILY` trong `src/game/jobs.js`.

Chạy `npm run dev` trên máy tính cần `npx wrangler login` trước để gọi được AI này.

## Bot

Bot ngồi vào ghế như người thật: chỉ nhận đúng gói tin của ghế đó và chỉ làm được những gì `act()` cho phép.

| Tệp trong `src/game/` | Việc |
|---|---|
| `bot.js` | Hẹn giờ, trò chuyện, nghi ngờ, phần chung của mọi game |
| `bot-gian-diep.js`, `bot-ma-soi.js` | Cách chơi từng game |
| `bot-loi.js` | Tên, tính cách, câu nói dự phòng, hiểu lời người chơi. Thêm câu cho bot thì thêm vào `LINES` |
| `bot-ai.js` | Các lần nhờ AI, Claude trước rồi tới Cloudflare. Phần viết lời không bao giờ được biết từ khóa hay vai |
| `bot-hoc.js` | Học: sau mỗi ván chỉnh trọng số các dấu hiệu, cất trong bảng `bots` |

Không có Claude thì bot dùng chung 10.000 đơn vị AI miễn phí mỗi ngày với việc tạo từ khóa. `DAY_THINK` và `DAY_HINTS` (`bot-ai.js`) là mức bot được dùng, `GAME_COST` (`bot.js`) là mức mỗi ván. Hết phần đó: Ma Sói vẫn chơi với bot bình thường bằng câu có sẵn, Gián Điệp thì không mở được ván mới có bot cho tới 7 giờ sáng. Ván có bot mà dưới 3 người thật thì không tính xếp hạng, xu và nhiệm vụ (`counts` trong `bot.js`).

Muốn bot quên hết để học lại từ đầu: chạy `DELETE FROM bots` trong D1.

## Đặt Boom

- **Chỉnh độ khó, vật phẩm, thời gian nổ, tốc độ:** mọi con số ở `src/game/boom-config.js`. `DROPS` là tỉ lệ gạch có đồ, `ITEMS` là tỉ lệ từng món, `TOP` là mức tối đa.
- Máy chủ tính 20 nhịp mỗi giây và là nơi duy nhất quyết định bom nổ lúc nào, trúng ai. Máy người chơi chỉ cho nhân vật của mình đi trước bằng cùng hàm `move()`, nên sửa cách đi thì sửa ở `boom-luat.js`, đừng viết riêng ở giao diện.
- **Số người:** tối đa 4 (`MAX_BOOM`, và `SEATS` trong `config.js`). Phòng đang đông hơn thì không đổi sang game này được. **Đội 2 đấu 2** (`settings.mode`) cần đủ 4 người, thiếu thì thêm bot. Lửa của đồng đội không gây hại, lửa của chính mình thì có. Hết giờ thì đội còn nhiều người hơn thắng, bằng nhau thì xét số lần hạ đối thủ.
- **Vẻ ngoài:** nhân vật, áo và bom mua bằng xu chỉ khác hình, không đổi chỉ số. Màu đội luôn nằm ở khăn quàng và vòng dưới chân. Quả bom nào cũng phải tròn, to như nhau và có ngòi đúng chỗ để không ai nhầm.
- **Bong bóng:** dính lửa thì bị nhốt `TRAP` giây. Đồng đội chạm vào thì cứu, đối thủ chạm vào thì loại. Đấu lẻ mỗi hiệp tự thoát được một lần. Phần này ở cuối `step()` trong `boom-luat.js`.
- **Giờ tử thần:** `DEATH` giây cuối tường lửa khép vào, giờ từng vòng ở `BURN`. Luôn chừa lại khoảng giữa bàn đi thông nhau.
- **Người bị loại** ném bom từ ngoài vào, số liệu ở `GHOST`. Bom này chỉ nhốt tạm, không tự loại được ai và không tính điểm hạ.
- **Đặc sản từng bản đồ:** luật ở `boom-dac-san.js`, câu chữ và độ dài ở `show` trong `MAPS`, hình vẽ ở `show()` trong `boom-canh.js`.
- **Đánh boss** (`settings.mode` là `boss`): 1 tới 4 người cùng phe, mỗi bản đồ một boss, mỗi hiệp một con trong `BOSS_SECONDS` giây. Cách đánh của từng con ở `src/game/boom-trum.js`, tên, máu và lời dặn ở `BOSSES`, số mạng theo số người ở `LIVES`. Đòn nào cũng phải tô đỏ ô trước rồi mới giáng (`mark()`). Bàn đánh boss chỉ có 12 cột để boss đi lọt, không có đặc sản và tường lửa. Không cộng điểm xếp hạng; xu và nhiệm vụ theo quy định chung là từ 3 người thật. Chỉnh máu xong thì chạy `VAN=40 node tests/boom-trum.mjs` để xem bot thắng bao nhiêu phần trăm.
- **Nhạc và tiếng động:** nhạc trong trận là `boom-1` đến `boom-3` (ngẫu nhiên, nối nhau), 30 giây cuối là `boom-cuoi`, khai báo ở `SETS` trong `src/ui/chung.jsx`. Tiếng từ tệp (đặt bom, nhặt đồ, bị nhốt, bóng vỡ, bị loại, thắng, thua và bốn tiếng của boss) ở `CLIPS` trong `src/ui/tieng.js`: thêm một tiếng là thêm tệp vào `nhac/`, thêm một dòng, rồi gọi `Clip.play(tên)`. Nên để tệp mono, nhạc khoảng -21 LUFS, tiếng động khoảng -17 tới -20 LUFS. Thay nội dung một tệp thì đổi luôn tên, vì máy người chơi nhớ tệp cũ 7 ngày.
- **Thêm bản đồ:** khai báo trong `MAPS` (`boom-config.js`) tên, bom, sáu vật phẩm và chỗ đặt vật cứng (`put`, chỉ xếp góc trên bên trái, ba góc kia tự đối xứng), rồi vẽ dưới cùng tên trong `src/ui/boom-map.js`: sàn, bốn loại gạch, vật cứng, bom, vật phẩm và cảnh chung quanh. Mọi bản đồ cùng cỡ `WIDE` x `TALL`. Mỗi bản đồ cũng phải có một boss cùng khóa. Ít loại vật, chừa đường trống thì dễ nhìn hơn. Chạy `node tests/boom.mjs` để chắc là không có ô nào bị bịt kín.
- Bàn đấu to hơn màn hình thì máy quay đi theo người chơi, không để ô nào bé hơn `CELL` điểm ảnh (`boom-canh.js`). Người bị loại thì xem toàn cảnh.
- Khung cảnh 2.5D đóng gói thành tệp `boom-….js` riêng, chỉ ai chơi game này mới tải. Hình khối dựng bằng code, không có tệp ảnh.
- Game này giữ máy chủ thức suốt trận. Gói miễn phí của Cloudflare có hạn mức mỗi ngày, dùng chung với các game khác.

## Họa Sĩ Tay Mơ

Có hai chế độ, chọn ở phòng chờ (`settings.mode`). **Đoán Tranh** (`guess`): mỗi lượt có ba bước, người vẽ chọn 1 trong 3 từ, cả phòng đoán, rồi hiện đáp án. Từ do AI nghĩ một lần đầu ván, không có danh sách soạn sẵn.

- **Thi Vẽ** (`rate`), từ 3 người: cả phòng cùng vẽ một từ, rồi xem từng tranh giấu tên và chấm 1 tới 5 sao, cuối vòng mới công bố ai vẽ. Mỗi vòng dùng một từ. Nét vẽ chỉ gửi về máy chủ, tới lúc chấm mới đưa ra (`unveil()` trong `draw.js`). Cách tính sao ở `average()`.
- **Chủ đề:** nút chọn nhanh là `TOPICS` (`draw-config.js`), chỉ là tên chủ đề gửi cho AI. Vẽ từ `FAST` giây trở xuống thì AI được nhờ nghĩ từ dễ vẽ hơn.
- **Nét vẽ** không đi theo đường của các thao tác khác. Máy người vẽ gộp nét, cứ khoảng 0,2 giây gửi một lần (`live()` trong `link.js`), phòng chuyển thẳng cho các máy khác (`LIVE` trong `room.js`) và cất tranh vài giây một lần. Người vào sau hoặc nối lại nhận cả bức tranh.
- **Đáp án** chỉ có trong gói tin của người vẽ và người đã đoán ra. Lời đoán gần đúng chỉ người gõ thấy. So đáp án ở `judge()` (`draw-config.js`): bỏ dấu và thiếu "con", "cái", "quả" vẫn đúng.
- **Tranh bậy:** quá nửa số người đoán bấm cờ thì bỏ tranh, họa sĩ không có điểm. Chủ phòng mời ra được ngay giữa ván. Báo cáo không kèm hình vẽ.
- Game này không có bot, vì bot không vẽ và không nhìn được tranh.

## Bạn bè và bảng tuần

Bạn bè nằm ở `src/online/friends.js` và `src/ui/BanBe.jsx`. Trang game hỏi thăm máy chủ mỗi 20 giây khi người có tài khoản đang ở màn hình chính hoặc phòng chờ (60 giây nếu chưa có bạn hoặc để máy yên 5 phút), không hỏi khi đang giữa ván hay đã tắt màn hình. Gần hết lượt miễn phí thì tăng `PULSE_MS` trong `BanBe.jsx`.

Bảng tuần đổi lúc 0 giờ thứ Hai giờ Việt Nam, không cần hẹn giờ hay xóa gì: mỗi tuần là một số riêng trong bảng `weeks`. Điểm mọi lúc không bị đụng tới.

## Xu và cửa hàng

Xu có được khi chơi, điểm danh và làm nhiệm vụ, chỉ để mua đồ ném và đồ trang trí, không liên quan tiền thật, không ảnh hưởng điểm và bậc. Mức xu mỗi ván, mức tối đa mỗi ngày nằm ở `COINS` trong `src/game/config.js`; mua bán ở `src/online/shop.js`; trừ kho khi ném ở việc `pay` trong `src/game/jobs.js`; cộng xu cùng lúc với điểm trong `award()` (`src/online/data.js`).

**Tặng hoặc trừ xu:** mở **Cài đặt**, **Quản trị**, **Người chơi**, tìm và chạm vào người đó, gõ số xu rồi bấm **Tặng** hoặc **Trừ**, xem lại rồi **Xác nhận**. Mỗi lần tối đa 100.000 xu (`GRANT_MAX` trong `src/online/shop.js`). Mọi lần đều có trong **Nhật ký**, mục **Tặng, trừ xu**.

Xu điểm danh và nhiệm vụ không tính vào mức tối đa mỗi ngày của xu chơi ván. Đồ trang trí nằm chung bảng `items`, đang đeo món nào thì ghi ở cột `worn` của `users`. Màn hình cửa hàng ở `src/ui/cua-hang.jsx`, bảng Nhiệm vụ ở `src/ui/nhiem-vu.jsx` và `src/online/nhiem-vu.js`.

## Chơi nhanh

`src/online/choi-nhanh.js` đưa người bấm vào phòng công khai đang chờ và đông người nhất. Không có phòng nào thì mở một phòng Gián Điệp công khai để người bấm sau vào cùng. Phòng riêng, phòng đang chơi, phòng đã đầy, phòng có người đã chặn nhau và phòng vừa rời đều bị bỏ qua.

## Giới hạn gói miễn phí của Cloudflare (xem ngày 25/12/2026)

100.000 lượt yêu cầu và 100.000 dòng ghi mỗi ngày. Mỗi thao tác trong phòng (chat, bầu, chuyển lượt, thả cảm xúc) ghi một tới hai dòng, ước tính đủ cho cỡ 150 đến 300 ván mỗi ngày. Game vẽ tốn nhất là thời gian phòng phải thức: ước tính, chưa đo thật, khoảng 50 ván dài mỗi ngày (8 người, 3 vòng). Vượt mức thì game ngừng tới ngày hôm sau, không mất dữ liệu.

## BitParty

- Từ 2 đến 6 người, có bot. Mỗi vòng bốc một trò trong 20 trò, cộng điểm, cao nhất là vô địch. Chủ phòng chọn số vòng (3 đến 20) và tắt được từng trò.
- Dùng chung nhân vật, áo, bom, nhạc và tiếng của Đặt Boom. Không có tệp ảnh: sân và đồ vật được vẽ bằng mã, nằm chung tệp `boom-….js`.
- Đổi chữ, luật ngắn, cỡ sân, vật cản của từng trò: `GAMES` trong `src/game/bit-config.js`.
- Kẻ phá hoại và người đang hóa đồ vật là bí mật: mọi gói tin đều đi qua `lens()` trong `src/game/bit-mang.js` trước khi tới từng máy.
- Thử: `node tests/bit.mjs` (thêm `TRO=huc VAN=100` để cho bot chơi một trò 100 vòng), `bit-mang` (mạng yếu), `bit-phong` (máy chủ), `bit-man-hinh` (trình duyệt).

## Võ Đài Loạn Đả

- Từ 2 đến 4 người, có bot, đánh lẻ hoặc 2 đấu 2. Đổi sức của từng môn phái: `SCHOOLS` trong `src/game/vo-config.js` (`pow` sức đánh, `run` tốc độ, `heavy` độ khó bị văng). Đổi xong chạy `node tests/vo-can.mjs 60` để xem 8 phái có còn cân nhau không.
- Năm hạng và mức điểm: `RANKS_VO`, điểm cộng trừ mỗi trận: `PRIZE` và `PRIZE_TEAM`, cùng tệp đó. Điểm lưu ở bảng `vo` (`migrations/0013_vo_dai.sql`). Trận có bot không tính.
- Ảnh 8 phái: `icon/vo-….webp`, ảnh trên thẻ chọn game: `icon/the-vodai.webp`.
- Thử: `node tests/vo.mjs` (luật), `vo-mang` (mạng yếu), `vo-phong` (máy chủ), `vo-man-hinh` (trình duyệt).
