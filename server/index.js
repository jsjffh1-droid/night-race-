// NIGHT RACE - Çok oyunculu sunucu (Socket.IO)
// Çalıştırma: npm run server   (varsayılan port: 3001, PORT ortam değişkeni ile değiştirilebilir)
//
// Sorumluluklar:
//  - Oda oluşturma / oda koduyla katılma (2-8 oyuncu)
//  - Yarış başlangıcını sunucu saatiyle eş zamanlı duyurma (geri sayım)
//  - Oyuncu konum/hız durumlarını odadaki diğer oyunculara yayınlama
//  - Ara nokta (checkpoint) sırasını ve bitiş zamanını doğrulama
//  - Arkadaş sistemi (arkadaş kodu ile ekleme, çevrimiçi durumu)
//  - Bağlantı koparsa oturumu geri bağlama (playerId + oda kodu)
//
// NOT: Sunucu verileri bellekte tutar; yeniden başlatınca odalar ve profiller sıfırlanır.

import http from "node:http";
import express from "express";
import { Server } from "socket.io";
import crypto from "node:crypto";

const PORT = process.env.PORT || 3001;
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const RECONNECT_GRACE_MS = 60_000;
const COUNTDOWN_MS = 4000;
const FINISH_WAIT_MS = 90_000;
const MAX_STATE_HZ = 20;

const app = express();
app.use(express.json());
app.get("/", (_req, res) => res.type("text").send("NIGHT RACE server OK"));
app.get("/health", (_req, res) =>
  res.json({ ok: true, rooms: rooms.size, profiles: profiles.size, time: Date.now() })
);

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Map<string, any>} profil: playerId -> {id,name,friendCode,friends:Set} */
const profiles = new Map();
/** @type {Map<string, string>} friendCode -> playerId */
const friendCodes = new Map();

const now = () => Date.now();

function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let s = "";
    for (let i = 0; i < 5; i++) s += alphabet[crypto.randomInt(alphabet.length)];
    if (!rooms.has(s)) return s;
  }
}

function newFriendCode() {
  for (;;) {
    const c = crypto.randomBytes(3).toString("hex").toUpperCase();
    if (!friendCodes.has(c)) return c;
  }
}

function snapshot(room) {
  return {
    code: room.code,
    status: room.status,
    laps: room.laps,
    hostId: room.hostId,
    startAt: room.startAt,
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      car: p.car,
      connected: p.connected,
      finished: p.finished,
      finishTime: p.finishTime,
      verified: p.verified,
    })),
    results: room.results,
  };
}

function broadcastRoom(room) {
  io.to(room.code).emit("room:update", snapshot(room));
}

function removePlayer(room, playerId) {
  room.players.delete(playerId);
  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === playerId) {
    room.hostId = [...room.players.keys()][0];
  }
  broadcastRoom(room);
}

function finalizeRoom(room, reason) {
  if (room.status !== "racing") return;
  room.status = "finished";
  const list = [...room.players.values()];
  for (const p of list) {
    if (!p.finished) {
      p.finished = false;
      p.finishTime = null;
    }
  }
  const ranked = list
    .filter((p) => p.finished)
    .sort((a, b) => a.finishTime - b.finishTime)
    .map((p, i) => ({ position: i + 1, id: p.id, name: p.name, car: p.car, time: p.finishTime, verified: p.verified }));
  const dnf = list
    .filter((p) => !p.finished)
    .map((p) => ({ position: null, id: p.id, name: p.name, car: p.car, time: null, verified: false }));
  room.results = { reason, ranked: [...ranked, ...dnf], finishedAt: now() };
  io.to(room.code).emit("race:results", room.results);
  broadcastRoom(room);
}

// Sunucu saatine göre yarış başlangıcı
function scheduleStart(room) {
  room.status = "countdown";
  room.startAt = now() + COUNTDOWN_MS;
  for (const p of room.players.values()) {
    p.finished = false;
    p.finishTime = null;
    p.cpCount = 0;
    p.lastCpT = -1;
    p.lastStateAt = 0;
    p.verified = true;
  }
  room.results = null;
  io.to(room.code).emit("race:countdown", { startAt: room.startAt, laps: room.laps, serverTime: now() });
  broadcastRoom(room);
  setTimeout(() => {
    if (!rooms.has(room.code) || room.status !== "countdown") return;
    room.status = "racing";
    room.raceTimer = setTimeout(() => finalizeRoom(room, "timeout"), FINISH_WAIT_MS + room.laps * 180_000);
    broadcastRoom(room);
  }, COUNTDOWN_MS);
}

io.on("connection", (socket) => {
  let me = null; // { playerId, roomCode }

  const bindPlayer = (playerId) => {
    me = { playerId, roomCode: me?.roomCode ?? null };
    socket.data.playerId = playerId;
  };

  socket.on("hello", (data, ack) => {
    const id = String(data?.playerId || "").slice(0, 64);
    if (!id) return ack?.({ ok: false, error: "playerId gerekli" });
    const name = String(data?.name || "Sürücü").slice(0, 16);
    let prof = profiles.get(id);
    if (!prof) {
      const code = newFriendCode();
      prof = { id, name, friendCode: code, friends: new Set() };
      profiles.set(id, prof);
      friendCodes.set(code, id);
    } else {
      prof.name = name;
    }
    bindPlayer(id);
    ack?.({ ok: true, serverTime: now(), friendCode: prof.friendCode, name: prof.name });
  });

  // Saat senkronizasyonu için
  socket.on("time", (_d, ack) => ack?.(now()));

  // Bağlantı koparsa oturumu geri bağlama
  socket.on("session:resume", (data, ack) => {
    const playerId = String(data?.playerId || "");
    const code = String(data?.roomCode || "");
    const room = rooms.get(code);
    if (!room || !room.players.has(playerId)) return ack?.({ ok: false, error: "Oda bulunamadı" });
    const p = room.players.get(playerId);
    if (p.graceTimer) clearTimeout(p.graceTimer);
    p.connected = true;
    p.socketId = socket.id;
    socket.join(code);
    bindPlayer(playerId);
    me.roomCode = code;
    broadcastRoom(room);
    ack?.({ ok: true, room: snapshot(room), startAt: room.startAt, status: room.status });
  });

  socket.on("room:create", (data, ack) => {
    if (!me) return ack?.({ ok: false, error: "Önce hello gönderin" });
    leaveCurrent();
    const code = makeCode();
    const laps = clampInt(data?.laps, 1, 5, 3);
    const room = {
      code,
      hostId: me.playerId,
      status: "lobby",
      laps,
      startAt: 0,
      players: new Map(),
      results: null,
      raceTimer: null,
    };
    rooms.set(code, room);
    addPlayerToRoom(room, socket, data?.car);
    ack?.({ ok: true, room: snapshot(room) });
  });

  socket.on("room:join", (data, ack) => {
    if (!me) return ack?.({ ok: false, error: "Önce hello gönderin" });
    const code = String(data?.code || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return ack?.({ ok: false, error: "Oda bulunamadı" });
    if (room.status !== "lobby" && !room.players.has(me.playerId)) {
      return ack?.({ ok: false, error: "Yarış devam ediyor" });
    }
    if (!room.players.has(me.playerId) && room.players.size >= MAX_PLAYERS) {
      return ack?.({ ok: false, error: "Oda dolu (maks 8)" });
    }
    leaveCurrent(code);
    addPlayerToRoom(room, socket, data?.car);
    ack?.({ ok: true, room: snapshot(room) });
  });

  socket.on("room:car", (data) => {
    const room = currentRoom();
    if (!room || room.status !== "lobby") return;
    const p = room.players.get(me.playerId);
    if (p) {
      p.car = String(data?.car || "").slice(0, 64);
      broadcastRoom(room);
    }
  });

  socket.on("room:start", (_d, ack) => {
    const room = currentRoom();
    if (!room) return ack?.({ ok: false, error: "Odada değilsiniz" });
    if (room.hostId !== me.playerId) return ack?.({ ok: false, error: "Yalnızca oda sahibi başlatabilir" });
    if (room.status !== "lobby" && room.status !== "finished") return ack?.({ ok: false, error: "Yarış zaten var" });
    const connected = [...room.players.values()].filter((p) => p.connected).length;
    if (connected < MIN_PLAYERS) return ack?.({ ok: false, error: `En az ${MIN_PLAYERS} oyuncu gerekli` });
    room.status = "lobby";
    scheduleStart(room);
    ack?.({ ok: true });
  });

  socket.on("room:reset", () => {
    const room = currentRoom();
    if (!room || room.hostId !== me.playerId) return;
    if (room.status === "finished") {
      room.status = "lobby";
      room.results = null;
      broadcastRoom(room);
    }
  });

  socket.on("room:leave", () => {
    leaveCurrent();
    me && (me.roomCode = null);
  });

  // Yarış sırasında konum/hız yayını (sunucu hız sınırlaması uygular)
  let lastStateTs = 0;
  socket.on("race:state", (s) => {
    const room = currentRoom();
    if (!room || room.status !== "racing") return;
    const t = now();
    if (t - lastStateTs < 1000 / MAX_STATE_HZ) return;
    lastStateTs = t;
    const p = room.players.get(me.playerId);
    if (!p) return;
    const clean = {
      id: p.id,
      x: num(s?.x),
      z: num(s?.z),
      h: num(s?.h),
      v: Math.max(0, Math.min(120, num(s?.v))), // m/s, üst sınır 432 km/h
      lap: clampInt(s?.lap, 0, 10, 0),
      rpm: num(s?.rpm),
      gear: clampInt(s?.gear, 0, 9, 0),
      throttle: Math.max(0, Math.min(1, num(s?.throttle))),
      brake: Math.max(0, Math.min(1, num(s?.brake))),
      roll: num(s?.roll),
      slip: Math.max(0, Math.min(1, num(s?.slip))),
      car: p.car,
      t: t,
    };
    p.last = clean;
    socket.to(room.code).volatile.emit("race:state", clean);
  });

  // Ara nokta: sırayla ve artan zamanla gelmeli
  socket.on("race:cp", (d) => {
    const room = currentRoom();
    if (!room || room.status !== "racing") return;
    const p = room.players.get(me.playerId);
    if (!p || p.finished) return;
    const n = clampInt(d?.n, 0, 999, -1);
    const tRep = num(d?.t);
    const serverElapsed = now() - room.startAt;
    if (n !== p.cpCount) {
      p.verified = false;
      return;
    }
    if (tRep < p.lastCpT || tRep > serverElapsed + 1500) {
      p.verified = false;
    }
    p.cpCount++;
    p.lastCpT = tRep;
  });

  // Bitiş: sunucu zamanı ile doğrulanır
  socket.on("race:finish", (d) => {
    const room = currentRoom();
    if (!room || room.status !== "racing") return;
    const p = room.players.get(me.playerId);
    if (!p || p.finished) return;
    const serverElapsed = now() - room.startAt;
    const reported = num(d?.t);
    const minTime = room.laps * 20_000; // 20 sn/tur alt sınırı (fiziksel olarak imkansız değilse)
    let verified = p.verified;
    let finalT = serverElapsed;
    if (reported > 0 && reported <= serverElapsed + 1500 && reported >= serverElapsed - 15_000) {
      finalT = Math.min(serverElapsed, reported);
    } else {
      verified = false;
    }
    if (finalT < minTime) verified = false;
    if (p.cpCount < 4 * room.laps) verified = false;
    p.finished = true;
    p.finishTime = Math.round(finalT);
    p.verified = verified;
    io.to(room.code).emit("race:finished", { id: p.id, name: p.name, time: p.finishTime, verified });
    if ([...room.players.values()].every((x) => x.finished || !x.connected)) {
      finalizeRoom(room, "all-finished");
      if (room.raceTimer) clearTimeout(room.raceTimer);
    } else if (!room.firstFinishAt) {
      room.firstFinishAt = now();
      setTimeout(() => {
        if (rooms.has(room.code) && room.status === "racing") finalizeRoom(room, "first-finish-timeout");
      }, 25_000);
    } else broadcastRoom(room);
  });

  // ---- Arkadaş sistemi ----
  socket.on("friend:add", (d, ack) => {
    if (!me) return ack?.({ ok: false, error: "Önce hello gönderin" });
    const code = String(d?.code || "").trim().toUpperCase();
    const otherId = friendCodes.get(code);
    if (!otherId) return ack?.({ ok: false, error: "Arkadaş kodu bulunamadı" });
    if (otherId === me.playerId) return ack?.({ ok: false, error: "Kendinizi ekleyemezsiniz" });
    const a = profiles.get(me.playerId);
    const b = profiles.get(otherId);
    a.friends.add(otherId);
    b.friends.add(me.playerId);
    ack?.({ ok: true, name: b.name });
  });

  socket.on("friends:list", (_d, ack) => {
    if (!me) return ack?.({ ok: false, error: "Önce hello gönderin" });
    const prof = profiles.get(me.playerId);
    const list = [...(prof?.friends ?? [])].map((fid) => {
      const f = profiles.get(fid);
      const room = findRoomOf(fid);
      return {
        id: fid,
        name: f?.name ?? "?",
        online: isOnline(fid),
        roomCode: room ? room.code : null,
        roomStatus: room ? room.status : null,
      };
    });
    ack?.({ ok: true, friends: list });
  });

  socket.on("disconnect", () => {
    if (!me) return;
    const room = currentRoom();
    if (!room) return;
    const p = room.players.get(me.playerId);
    if (!p) return;
    p.connected = false;
    p.socketId = null;
    broadcastRoom(room);
    p.graceTimer = setTimeout(() => {
      const r = rooms.get(room.code);
      if (!r || !r.players.has(p.id)) return;
      if (p.connected) return;
      if (r.status === "racing" || r.status === "countdown") {
        p.finished = true;
        p.finishTime = null;
      }
      removePlayer(r, p.id);
      if (r.status === "racing" && [...r.players.values()].every((x) => x.finished)) {
        finalizeRoom(r, "all-finished");
      }
    }, RECONNECT_GRACE_MS);
  });

  // ---- yardımcılar ----
  function currentRoom() {
    if (!me || !me.roomCode) return null;
    return rooms.get(me.roomCode) ?? null;
  }

  function leaveCurrent(exceptCode) {
    const room = currentRoom();
    if (!room || room.code === exceptCode) return;
    socket.leave(room.code);
    const p = room.players.get(me.playerId);
    if (p?.graceTimer) clearTimeout(p.graceTimer);
    removePlayer(room, me.playerId);
    me.roomCode = null;
  }

  function addPlayerToRoom(room, sock, car) {
    const prof = profiles.get(me.playerId);
    const existing = room.players.get(me.playerId);
    if (existing?.graceTimer) clearTimeout(existing.graceTimer);
    room.players.set(me.playerId, {
      id: me.playerId,
      name: prof?.name ?? "Sürücü",
      car: String(car || "").slice(0, 64),
      connected: true,
      socketId: sock.id,
      finished: false,
      finishTime: null,
      verified: true,
      cpCount: 0,
      lastCpT: -1,
      last: null,
      graceTimer: null,
    });
    me.roomCode = room.code;
    sock.join(room.code);
    broadcastRoom(room);
  }
});

function findRoomOf(playerId) {
  for (const r of rooms.values()) if (r.players.has(playerId)) return r;
  return null;
}

function isOnline(playerId) {
  for (const s of io.sockets.sockets.values()) {
    if (s.data?.playerId === playerId) return true;
  }
  return false;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function clampInt(v, lo, hi, def) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return def;
  return Math.max(lo, Math.min(hi, n));
}

server.listen(PORT, () => {
  console.log(`NIGHT RACE sunucusu çalışıyor: http://localhost:${PORT}`);
});
