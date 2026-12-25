/** Một ván Ma Sói thật qua giao diện, 7 máy: đổi game, nhận vai, đêm, Phù Thủy, chat riêng, bỏ phiếu, Thợ Săn, hết ván, F5 giữa đêm. */
import { bad, browser, device, errors, nap, ok, room, state, tap, until, wide } from "./may.mjs";

const url = process.env.KGL_URL || "http://localhost:8787";
const shots = process.env.KGL_ANH || "/tmp";
const b = await browser();
const snap = (p, name) => p.screenshot({ path: `${shots}/ms-${name}.png` });
const phase = async (p) => (await state(p)).v.phase;
const choose = async (p, id) => { await p.locator(`[data-testid=pick][data-id="${id}"]`).click(); };
try {
  const names = ["An", "Bình", "Cường", "Dũng", "Em", "Giang"];
  const all = await room(b, url, names, { game: "wolf", store: { wolf: { voteSec: 15, minutes: 1, nightSec: 60 } } });
  const [h, a] = all;
  ok((await state(a)).v.game === "wolf" && (await state(a)).v.settings.voteSec === 15, "phòng mở đúng game Ma Sói, đúng cài đặt đã nhớ");
  await snap(h, "phong-cho"); await tap(h, /Chỉnh/); await nap(400); await snap(h, "cai-dat"); await tap(h, "Xong");
  const list = await device(b, url, "Tìm", {}); await tap(list, "Tìm phòng"); await list.getByText("Ma Sói").first().waitFor(); ok(1, "Tìm phòng ghi rõ phòng đang chơi game gì");
  await tap(list, "Quay lại"); await tap(list, "Cách chơi"); await tap(list, "Ma Sói"); await nap(300); await snap(list, "cach-choi"); await list.getByRole("button", { name: "Đóng" }).click();
  await tap(list, "Tạo phòng"); await nap(300); await snap(list, "chon-game"); await list.context().close();
  // Đổi qua lại giữa hai game, người vẫn ở nguyên
  const ids = (await state(h)).v.players.map((p) => p.id).join();
  await tap(h, "Đổi game"); await h.getByTestId("game-spy").click(); await a.getByTestId("game").getByText("Gián Điệp").waitFor();
  ok((await state(a)).v.players.map((p) => p.id).join() === ids, "đổi sang Gián Điệp: mọi người ở nguyên chỗ");
  await tap(h, "Đổi game"); await h.getByTestId("game-wolf").click(); await a.getByTestId("game").getByText("Ma Sói").waitFor();
  ok((await state(a)).v.settings.nightSec === 60, "đổi lại Ma Sói: cài đặt còn nguyên");

  // Nghe lén loa của từng máy: ghi lại mọi tiếng phát từ tệp. Máy Em tắt giọng quản trò.
  const em = all.find((p) => p.n === "Em"); await em.getByRole("button", { name: "Cài đặt" }).first().click(); await em.getByRole("switch", { name: /Giọng quản trò/ }).click(); await em.getByRole("button", { name: "Đóng" }).click();
  for (const p of all) await p.evaluate(() => { window.__loa = []; const go = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function start(at = 0, ...x) { window.__loa.push({ dai: this.buffer.duration, luc: Date.now() + (at - this.context.currentTime) * 1000 }); return go.call(this, at, ...x); }; });
  await tap(h, "Bắt đầu"); await Promise.all(all.map((p) => p.getByRole("button", { name: "ghi nhớ" }).waitFor()));
  const role = {}; for (const p of all) { const { me, v } = await state(p); p.role = me.role; p.id = v.players.find((x) => x.name === p.n).id; (role[me.role] = role[me.role] || []).push(p); }
  ok(role.wolf?.length === 2 && ["seer", "guard", "witch", "hunter", "villager"].every((k) => role[k]?.length === 1), "7 người: 2 Sói và đủ mỗi vai một người");
  const [w1, w2] = role.wolf; const seer = role.seer[0]; const guard = role.guard[0]; const witch = role.witch[0]; const hunter = role.hunter[0]; const villager = role.villager[0];
  await nap(700); for (const [p, name] of [[w1, "the-soi"], [seer, "the-tien-tri"]]) {
    const box = await p.getByTestId("secret").boundingBox(); await p.mouse.move(box.x + 80, box.y + 100); await p.mouse.down(); await p.getByTestId("role").waitFor(); await nap(600); await snap(p, name);
    if (p === w1) ok((await p.getByTestId("mates").textContent()) === w2.n, "Sói thấy đồng bọn"); await p.mouse.up();
  }
  await Promise.all(all.map((p) => tap(p, "ghi nhớ"))); await until(async () => (await phase(h)) === "NIGHT"); ok(1, "mọi người ghi nhớ xong thì tới đêm");
  const dusk = await Promise.all(all.map(async (p) => { const x = p.getByTestId("nightfall"); await x.waitFor(); const html = await x.evaluate((e) => e.outerHTML); if (p === w1) { await x.click({ timeout: 1500 }); ok(!(await x.count()), "chạm một cái là tắt cảnh trời tối"); ok(!(await state(p)).me.pick && !(await p.locator("[data-testid=pick][aria-checked=true]").count()), "chạm tắt cảnh không bấm nhầm nút phía dưới"); } return html; }));
  ok(new Set(dusk).size === 1, "cảnh trời tối giống hệt nhau trên mọi máy, bất kể vai gì");
  await until(async () => !(await h.getByTestId("nightfall").count()), 5000);
  const loa = await Promise.all(all.map(async (p) => [p.n, (await p.evaluate(() => window.__loa)).filter((x) => x.dai > 2.5 && x.dai < 3.5)])); const doc = loa.filter(([n]) => n !== "Em").map(([, x]) => x); const luc = doc.flat().map((x) => x.luc);
  ok(doc.every((x) => x.length === 1), "mọi máy đọc câu mở đêm đúng một lần"); ok(!loa.find(([n]) => n === "Em")[1].length, "máy tắt giọng quản trò thì im"); const lech = Math.round(Math.max(...luc) - Math.min(...luc)); ok(lech < 400, `các máy đọc lệch nhau ${lech} ms`);

  /* Đêm 1: Sói cắn Dân Làng, Tiên Tri soi Sói */
  await w1.fill("#say-PACK", "BIMAT_SOI"); await w1.getByRole("button", { name: "Gửi tin nhắn" }).click(); await w2.getByText("BIMAT_SOI").waitFor(); ok(1, "bầy Sói nhắn riêng được");
  await choose(w1, villager.id); await tap(w1, /^Cắn/); await nap(300); await snap(w2, "dem-soi");
  await seer.reload(); await seer.getByText("Soi ai đêm nay?").waitFor(); ok(!(await seer.getByTestId("nightfall").count()), "F5 giữa đêm về đúng vai, không chiếu lại cảnh trời tối");
  await choose(seer, w1.id); await snap(seer, "dem-tien-tri"); await tap(seer, /^Soi/); await seer.getByTestId("seen").getByText("Là Sói!").waitFor(); await nap(300); await snap(seer, "soi-xong"); ok(1, "Tiên Tri thấy kết quả ngay");
  await choose(guard, guard.id); await tap(guard, /^Che/);
  await snap(villager, "dem-dan"); for (const p of [villager, witch, hunter]) { await choose(p, w2.id); await tap(p, /^Nghi/); }
  ok((await phase(h)) === "NIGHT", "bầy Sói chưa thống nhất thì đêm chưa hết"); await choose(w2, villager.id); await tap(w2, /^Cắn/);
  await witch.getByTestId("bite").getByText(villager.n).waitFor(); await snap(witch, "phu-thuy"); await snap(h === witch ? a : h, "cho-phu-thuy"); await tap(witch, "Không dùng bình");
  await a.getByTestId("news").waitFor(); await nap(400); await snap(a, "sang"); ok((await state(a)).v.news.dead.join() === villager.id, "sáng ra báo đúng người chết");

  /* Ngày 1: treo cổ một Sói */
  await until(async () => (await phase(h)) === "DISCUSSION");
  const live = all.filter((p) => p !== villager);
  await seer.fill("#say-CHAT", "Tôi soi rồi, có Sói!"); await seer.keyboard.press("Enter"); await w2.getByTestId("chat").getByText("Tôi soi rồi").waitFor();
  await villager.fill("#say-GHOST", "BIMAT_MA"); await villager.keyboard.press("Enter"); await villager.getByTestId("ghost").getByText("BIMAT_MA").waitFor(); await snap(villager, "nguoi-chet");
  await tap(live[0], /Bỏ phiếu luôn/); await nap(300); await snap(seer, "ngay"); for (const p of live.slice(1, 4)) await tap(p, /Bỏ phiếu luôn/);
  ok(await until(async () => (await phase(h)) === "VOTING", 3000), "4/6 người muốn bầu thì bỏ phiếu luôn");
  for (const p of live) { if (p === w1) await p.getByTestId("skip").click(); else await choose(p, w1.id); await tap(p, p === w1 ? /^Không treo ai$/ : /^Treo cổ/).catch(() => {}); }
  await nap(300); await snap(seer, "bo-phieu"); await h.getByTestId("out").waitFor(); await nap(1700); await snap(h, "treo-co"); ok((await h.getByTestId("out").textContent()) === w1.n, "treo cổ đúng người nhiều phiếu nhất");

  /* Đêm 2: Sói còn lại cắn Thợ Săn, Thợ Săn bắn trả */
  await until(async () => (await phase(h)) === "NIGHT", 14000);
  await choose(w2, hunter.id); await tap(w2, /^Cắn/); await choose(seer, guard.id); await tap(seer, /^Soi/); await choose(guard, seer.id); await tap(guard, /^Che/);
  for (const p of [witch, hunter]) { await choose(p, w2.id); await tap(p, /^Nghi/); }
  await witch.getByTestId("bite").getByText(hunter.n).waitFor(); await witch.setViewportSize({ width: 320, height: 568 }); await nap(200); ok(await wide(witch), "màn 320 px không tràn ngang"); await snap(witch, "phu-thuy-nho"); await tap(witch, "Không dùng bình");
  await hunter.getByText("Bắn ai theo?").waitFor({ timeout: 14000 }); await snap(guard, "cho-tho-san"); await choose(hunter, w2.id); await snap(hunter, "tho-san"); await tap(hunter, /^Bắn/);
  await guard.getByText("Bắn trúng!").waitFor(); await nap(300); await snap(guard, "phat-sung");
  await Promise.all(all.map((p) => p.getByTestId("winner").getByText("Phe Dân Làng thắng").waitFor())); ok(1, "Sói cuối cùng chết thì phe Dân Làng thắng, mọi máy đều thấy");
  await nap(500); await snap(h, "het"); 
  /* Xem lại ván: chỉ mở được khi hết ván, đủ từng đêm từng ngày */
  await tap(h, "Xem lại ván"); const page = h.getByTestId("replay-page"); await nap(400); await snap(h, "xem-dem"); let told = await page.textContent();
  ok(told.includes("Đêm 1") && [w1.n, w2.n, seer.n, guard.n, villager.n].every((n) => told.includes(n)) && told.includes("Là Sói"), "xem lại đêm 1: đủ Sói, Tiên Tri, Bảo Vệ và người chết");
  await tap(h, "Tiếp"); await nap(400); await snap(h, "xem-ngay"); told = await page.textContent(); ok(told.includes("Ngày 1") && told.includes(`Treo cổ ${w1.n}`) && told.includes("Không treo ai"), "xem lại ngày 1: treo ai, ai bầu ai");
  await tap(h, "Tiếp"); await nap(400); await snap(h, "xem-dem-2"); told = await page.textContent(); ok(told.includes("bắn") && told.includes(hunter.n), "xem lại đêm 2: có phát súng của Thợ Săn"); await h.setViewportSize({ width: 320, height: 568 }); ok(await wide(h), "xem lại ở màn 320 px không tràn ngang"); await snap(h, "xem-nho"); await h.setViewportSize({ width: 390, height: 844 }); await tap(h, "Xong"); ok(!(await h.getByTestId("replay").count()), "đóng xem lại về màn tổng kết");


  /* Soi lại mọi gói tin từng tới từng máy */
  for (const p of all) {
    const leak = await p.evaluate(({ role: mine, id }) => {
      const out = [];
      for (const raw of window.__in) {
        if (!raw.includes('"STATE"')) continue;
        const { v, me } = JSON.parse(raw);
        if (["LOBBY", "END_GAME"].includes(v.phase) || v.game !== "wolf") continue;
        v.players.forEach((x) => { if (x.isAlive && x.role) out.push(`vai của ${x.name}`); });
        if (v.end || raw.includes('"acts"') || raw.includes('"tries"')) out.push("nhật ký ván");
        if (mine !== "wolf" && (me.mates || me.pack || raw.includes("BIMAT_SOI"))) out.push("chuyện bầy Sói");
        if (mine !== "seer" && me.seen) out.push("kết quả soi");
        if (mine !== "witch" && "bite" in me) out.push("người bị cắn");
        if (v.players.find((x) => x.id === id).isAlive && raw.includes("BIMAT_MA")) out.push("chat người chết");
      }
      return [...new Set(out)];
    }, { role: p.role, id: p.id });
    if (leak.length) ok(false, `${p.n} (${p.role}) nhận được: ${leak.join(", ")}`);
  }
  ok(1, "đã soi mọi gói tin tới 7 máy");
  await tap(h, "Ván mới"); await until(async () => (await phase(a)) === "ROLE_REVEAL"); ok((await state(a)).v.gid === 2, "chơi ván mới ngay được");
} catch (e) { ok(false, e.message.slice(0, 500)); for (const [i, c] of b.contexts().entries()) await c.pages()[0]?.screenshot({ path: `/tmp/ms-loi-${i}.png` }).catch(() => {}); }
ok(!errors.length, "không có lỗi trang");
await b.close();
console.log(bad ? `HỎNG ${bad}` : "ĐẠT Ma Sói nhiều máy");
process.exit(bad ? 1 : 0);
