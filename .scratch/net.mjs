import { io } from "socket.io-client";
const URL = "http://localhost:3101";
const mk = (id, name) => new Promise((res) => {
  const s = io(URL, { transports: ["websocket"] });
  s.on("connect", () => s.emit("hello", { playerId: id, name }, (r) => res({ s, r })));
});
const ack = (s, ev, d) => new Promise((res) => s.emit(ev, d ?? {}, res));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const A = await mk("p-aaaaaaaa", "Ali");
const B = await mk("p-bbbbbbbb", "Veli");
console.log("hello:", A.r.ok, B.r.ok, "friendCodes:", A.r.friendCode, B.r.friendCode);
const c = await ack(A.s, "room:create", { laps: 1, car: "x" });
console.log("create:", c.ok, c.room.code, "players:", c.room.players.length);
const j = await ack(B.s, "room:join", { code: c.room.code, car: "y" });
console.log("join:", j.ok, "players:", j.room?.players.length);
const early = await ack(A.s, "room:start");
console.log("start with 2:", early.ok);
let startAt = 0; let states = 0; let results = null; let finishedB = null;
B.s.on("race:countdown", (d) => { startAt = d.startAt; });
B.s.on("race:state", () => states++);
B.s.on("race:results", (r) => results = r);
A.s.on("race:finished", (d) => console.log("finished event:", d));
const st = await ack(A.s, "room:start");
console.log("start:", st.ok, "startAt in ~", startAt ? (startAt - Date.now()) : "?", "ms");
await wait(4300);
// Yarış: A durum gönderir ve cp'leri yollar, B alır
for (let i = 0; i < 6; i++) { A.s.emit("race:state", { x: i, z: 0, h: 0, v: 20, lap: 0 }); await wait(120); }
console.log("B received states:", states);
for (let n = 0; n < 4; n++) A.s.emit("race:cp", { n, t: 1000 * (n + 1) });
await wait(100);
A.s.emit("race:finish", { t: 9000 });
await wait(300);
B.s.emit("race:finish", { t: 99999 }); // B cp'siz -> doğrulanamaz
await wait(800);
console.log("results:", JSON.stringify(results?.ranked?.map((r) => ({ n: r.name, pos: r.position, t: r.time, v: r.verified }))));
// Oturum geri yükleme
const rr = await ack(A.s, "session:resume", { playerId: "p-aaaaaaaa", roomCode: c.room.code });
console.log("resume ok:", rr.ok, rr.status);
// Arkadaş ekleme
const fa = await ack(A.s, "friend:add", { code: B.r.friendCode });
console.log("friend add:", fa.ok, fa.name);
const fl = await ack(A.s, "friends:list");
console.log("friends:", JSON.stringify(fl.friends));
// Bağlantı kopması -> yeniden bağlanma
A.s.disconnect();
await wait(300);
const A2 = await mk("p-aaaaaaaa", "Ali");
const rs = await ack(A2.s, "session:resume", { playerId: "p-aaaaaaaa", roomCode: c.room.code });
console.log("reconnect resume:", rs.ok, "players:", rs.room?.players.map((p) => p.name + ":" + p.connected).join(","));
A.s.close(); A2.s.close(); B.s.close();
process.exit(0);
