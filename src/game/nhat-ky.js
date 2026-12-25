/*
 * Nhật ký ván, dùng chung cho mọi game. Chỉ nằm trong g và chỉ đưa vào g.end khi hết ván, vì nó kể hết mọi bí mật.
 *  g.log: từng đêm, từng lần bỏ phiếu xong. g.tries: các lượt bầu của lần bỏ phiếu đang diễn ra (hòa thì có hai lượt). g.gone: ai rời giữa ván.
 * Phòng đang chơi dở lúc cập nhật có thể thiếu các trường này, nên lúc đọc luôn phải chấp nhận thiếu.
 */
const freshLog = () => ({ log: [], tries: [], gone: [] });
/** Ghi một lượt bầu đã kiểm phiếu. */
const noteTry = (g, rows, skip = []) => { g.tries = [...(g.tries || []), { rows, skip }]; };
const noteGone = (g, id, night) => { g.gone = [...(g.gone || []), { id, round: Math.max(1, g.round), night }]; };
/** Tên và vai của từng người, để xem lại vẫn đúng khi có người đã rời phòng. */
const tellAll = (g) => ({ log: g.log || [], gone: g.gone || [], who: Object.fromEntries(g.players.filter((p) => p.inGame).map((p) => [p.id, { name: p.name, avatar: p.avatar, role: p.role }])) });

export { freshLog, noteTry, noteGone, tellAll };
