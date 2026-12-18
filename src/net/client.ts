import { io, type Socket } from "socket.io-client";
import { getState, update } from "../store";

// Socket.IO istemcisi: bağlantı, saat senkronizasyonu, otomatik yeniden bağlanma.

export type ConnStatus = "idle" | "connecting" | "online" | "offline";

let socket: Socket | null = null;
let offset = 0; // sunucu saati - istemci saati (ms)
let status: ConnStatus = "idle";
let url = "";
let friendCode = "";
const subs = new Set<() => void>();

function setStatus(s: ConnStatus) {
  status = s;
  subs.forEach((f) => f());
}

export function subscribeConn(cb: () => void) {
  subs.add(cb);
  return () => subs.delete(cb);
}

export function getConnStatus(): ConnStatus {
  return status;
}

export function getFriendCode(): string {
  return friendCode;
}

export function getSocket(): Socket | null {
  return socket;
}

// Sunucu zamanı (yarış senkronizasyonu için)
export function serverNow(): number {
  return Date.now() + offset;
}

export function getServerUrl(): string {
  return url;
}

async function syncClock(s: Socket): Promise<void> {
  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    const t0 = Date.now();
    const serverTime = await new Promise<number>((res) => {
      const timer = setTimeout(() => res(NaN), 2000);
      s.emit("time", null, (t: number) => {
        clearTimeout(timer);
        res(t);
      });
    });
    const t1 = Date.now();
    if (Number.isFinite(serverTime)) samples.push(serverTime - (t0 + t1) / 2);
  }
  if (samples.length) {
    samples.sort((a, b) => a - b);
    offset = samples[Math.floor(samples.length / 2)];
  }
}

async function hello(s: Socket): Promise<void> {
  const st = getState();
  await new Promise<void>((res) => {
    s.emit("hello", { playerId: st.playerId, name: st.name }, (r: { ok: boolean; friendCode?: string }) => {
      if (r?.ok && r.friendCode) {
        friendCode = r.friendCode;
        if (friendCode !== st.friendCode) update({ friendCode: r.friendCode });
      }
      res();
    });
  });
  await syncClock(s);
  // Önceki odaya otomatik geri dön
  const lastRoom = getState().lastRoom;
  if (lastRoom) {
    await new Promise<void>((res) => {
      s.emit("session:resume", { playerId: st.playerId, roomCode: lastRoom }, (r: { ok: boolean }) => {
        if (!r?.ok) update({ lastRoom: "" });
        res();
      });
    });
  }
}

// Bağlan (veya mevcut bağlantıyı döndür). Adres değişirse yeniden bağlanır.
export function connect(serverUrl: string): Socket {
  if (socket && url === serverUrl && socket.connected) return socket;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  url = serverUrl;
  setStatus("connecting");
  const s = io(serverUrl, {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
    timeout: 8000,
  });
  s.on("connect", () => {
    setStatus("online");
    void hello(s);
  });
  s.io.on("reconnect_attempt", () => setStatus("connecting"));
  s.on("disconnect", () => setStatus("offline"));
  s.on("connect_error", () => setStatus("offline"));
  socket = s;
  return s;
}

// Bağlantı kurulduğunda (ilk hello tamamlanınca) çözülen promise
export function waitReady(s: Socket, timeoutMs = 8000): Promise<boolean> {
  return new Promise((res) => {
    if (s.connected) {
      // hello'nun tamamlanması için kısa bekleme
      setTimeout(() => res(true), 150);
      return;
    }
    const t = setTimeout(() => {
      s.off("connect", onc);
      res(false);
    }, timeoutMs);
    const onc = () => {
      clearTimeout(t);
      setTimeout(() => res(true), 150);
    };
    s.once("connect", onc);
  });
}

export function emitAck<T = unknown>(event: string, data?: unknown, timeoutMs = 8000): Promise<T> {
  return new Promise((res, rej) => {
    const s = socket;
    if (!s || !s.connected) return rej(new Error("Sunucuya bağlı değil"));
    const timer = setTimeout(() => rej(new Error("Sunucu yanıt vermedi")), timeoutMs);
    s.emit(event, data ?? {}, (r: T) => {
      clearTimeout(timer);
      res(r);
    });
  });
}
