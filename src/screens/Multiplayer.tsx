import { useEffect, useRef, useState } from "react";
import { CARS, getCar } from "../data/cars";
import { connect, emitAck, getConnStatus, getFriendCode, subscribeConn, waitReady, type ConnStatus } from "../net/client";
import { getSocket } from "../net/client";
import { getState, update, useGame, getSelectedCar } from "../store";
import type { MultiInfo } from "../game/Race";

export interface RoomPlayer {
  id: string;
  name: string;
  car: string;
  connected: boolean;
  finished: boolean;
  finishTime: number | null;
  verified: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: "lobby" | "countdown" | "racing" | "finished";
  laps: number;
  hostId: string;
  startAt: number;
  players: RoomPlayer[];
  results: {
    ranked: { position: number | null; id: string; name: string; car: string; time: number | null; verified: boolean }[];
    reason: string;
  } | null;
}

interface Friend {
  id: string;
  name: string;
  online: boolean;
  roomCode: string | null;
  roomStatus: string | null;
}

interface Props {
  onBack: () => void;
  onRaceStart: (info: MultiInfo) => void;
}

const fmt = (ms: number | null) => {
  if (ms == null) return "—";
  const s = ms / 1000;
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
};

export default function Multiplayer({ onBack, onRaceStart }: Props) {
  const game = useGame();
  const [conn, setConn] = useState<ConnStatus>(getConnStatus());
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [laps, setLaps] = useState(3);
  const [serverInput, setServerInput] = useState(game.serverUrl);
  const [nameInput, setNameInput] = useState(game.name);
  const [friendInput, setFriendInput] = useState("");
  const [friends, setFriends] = useState<Friend[]>([]);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const roomRef = useRef<RoomSnapshot | null>(null);
  roomRef.current = room;

  // Bağlantı + oda olayları
  useEffect(() => {
    const unsub = subscribeConn(() => setConn(getConnStatus()));
    const s = connect(getState().serverUrl);
    let alive = true;

    const onRoom = (r: RoomSnapshot) => {
      if (!alive) return;
      setRoom(r);
      if (r.status === "countdown" && r.startAt && !started.current) {
        started.current = true;
        onRaceStart({
          roomCode: r.code,
          playerId: getState().playerId,
          players: r.players.map((p) => ({ id: p.id, name: p.name, car: p.car })),
          startAt: r.startAt,
          laps: r.laps,
        });
      }
      if (r.status !== "countdown") started.current = false;
      update({ lastRoom: r.code });
    };
    const onRoomEnd = () => {
      if (!alive) return;
      setRoom(null);
      update({ lastRoom: "" });
    };
    s.on("room:update", onRoom);
    s.on("room:closed", onRoomEnd);

    void (async () => {
      const ok = await waitReady(s, 8000);
      if (!alive) return;
      if (!ok) {
        setError("Sunucuya bağlanılamadı. Sunucu adresini kontrol edin.");
        return;
      }
      // Önceki odaya geri dön (bağlantı kopması sonrası)
      const lastRoom = getState().lastRoom;
      if (lastRoom) {
        try {
          const r = await emitAck<{ ok: boolean; room?: RoomSnapshot }>("session:resume", {
            playerId: getState().playerId,
            roomCode: lastRoom,
          });
          if (r.ok && r.room) setRoom(r.room);
        } catch {
          /* yok say */
        }
      }
    })();

    return () => {
      alive = false;
      unsub();
      s.off("room:update", onRoom);
      s.off("room:closed", onRoomEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arkadaş listesi (periyodik)
  useEffect(() => {
    let alive = true;
    const pull = async () => {
      try {
        const r = await emitAck<{ ok: boolean; friends: Friend[] }>("friends:list");
        if (alive && r.ok) setFriends(r.friends);
      } catch {
        /* bağlantı yok */
      }
    };
    void pull();
    const t = setInterval(pull, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [conn]);

  const act = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const createRoom = () =>
    act(async () => {
      const r = await emitAck<{ ok: boolean; error?: string; room?: RoomSnapshot }>("room:create", {
        laps,
        car: getSelectedCar().id,
      });
      if (!r.ok) throw new Error(r.error || "Oda oluşturulamadı");
      setRoom(r.room!);
      update({ lastRoom: r.room!.code });
    });

  const joinRoom = (code: string) =>
    act(async () => {
      const r = await emitAck<{ ok: boolean; error?: string; room?: RoomSnapshot }>("room:join", {
        code,
        car: getSelectedCar().id,
      });
      if (!r.ok) throw new Error(r.error || "Katılınamadı");
      setRoom(r.room!);
      update({ lastRoom: r.room!.code });
    });

  const leaveRoom = () =>
    act(async () => {
      getSocket()?.emit("room:leave");
      setRoom(null);
      update({ lastRoom: "" });
    });

  const startRace = () =>
    act(async () => {
      const r = await emitAck<{ ok: boolean; error?: string }>("room:start");
      if (!r.ok) throw new Error(r.error || "Başlatılamadı");
    });

  const addFriend = () =>
    act(async () => {
      const r = await emitAck<{ ok: boolean; error?: string; name?: string }>("friend:add", { code: friendInput.trim() });
      if (!r.ok) throw new Error(r.error || "Eklenemedi");
      setInfo(`${r.name} arkadaş olarak eklendi`);
      setFriendInput("");
    });

  const saveProfile = () => {
    const name = nameInput.trim().slice(0, 16) || "Sürücü";
    update({ name, serverUrl: serverInput.trim() || getState().serverUrl });
    setInfo("Profil kaydedildi");
    if (serverInput.trim() && serverInput.trim() !== game.serverUrl) {
      connect(serverInput.trim());
    } else {
      getSocket()?.emit("hello", { playerId: getState().playerId, name });
    }
  };

  const me = room?.players.find((p) => p.id === game.playerId);
  const isHost = room?.hostId === game.playerId;
  const connected = room?.players.filter((p) => p.connected).length ?? 0;
  const statusColor = conn === "online" ? "bg-emerald-400" : conn === "connecting" ? "bg-amber-400" : "bg-rose-500";
  const statusText = conn === "online" ? "Çevrimiçi" : conn === "connecting" ? "Bağlanıyor..." : "Bağlantı yok";

  return (
    <div className="flex h-full w-full flex-col bg-gradient-to-b from-[#07080f] to-[#0d0f1c] text-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-2">
        <button onClick={onBack} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm active:scale-95">← Menü</button>
        <h1 className="text-lg font-black tracking-wider text-cyan-300">ÇOK OYUNCULU</h1>
        <span className="flex items-center gap-2 text-xs text-slate-300">
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${statusColor}`} /> {statusText}
        </span>
        <span className="ml-auto text-xs text-slate-400">Arkadaş kodun: <b className="font-mono text-white">{getFriendCode() || game.friendCode}</b></span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-3 overflow-hidden p-3">
        {/* Oda */}
        <div className="col-span-2 flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/5 p-4">
          {!room ? (
            <div className="grid flex-1 grid-cols-2 gap-4">
              <div className="flex flex-col justify-center gap-3 rounded-xl bg-black/30 p-4">
                <div className="text-sm font-bold text-cyan-300">Yeni oda oluştur</div>
                <label className="text-xs text-slate-400">Tur sayısı</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setLaps(n)} className={`h-9 w-9 rounded-lg font-bold ${laps === n ? "bg-cyan-400 text-black" : "bg-white/10"}`}>{n}</button>
                  ))}
                </div>
                <button disabled={busy || conn !== "online"} onClick={createRoom} className="mt-2 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 py-2.5 font-bold disabled:opacity-40 active:scale-95">ODA OLUŞTUR</button>
                <div className="text-[11px] text-slate-500">Oda oluşturduktan sonra 5 haneli kodu arkadaşlarınla paylaş (2–8 oyuncu).</div>
              </div>
              <div className="flex flex-col justify-center gap-3 rounded-xl bg-black/30 p-4">
                <div className="text-sm font-bold text-cyan-300">Oda koduyla katıl</div>
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 5))}
                  placeholder="ÖRN: K7QWD"
                  className="rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-center font-mono text-xl tracking-[0.3em] outline-none focus:border-cyan-400"
                />
                <button disabled={busy || joinCode.length !== 5 || conn !== "online"} onClick={() => joinRoom(joinCode)} className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 font-bold disabled:opacity-40 active:scale-95">KATIL</button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-[11px] tracking-widest text-slate-400">ODA KODU</div>
                  <div className="font-mono text-4xl font-black tracking-[0.25em] text-cyan-300">{room.code}</div>
                </div>
                <div className="ml-auto text-right text-xs text-slate-300">
                  <div>{connected}/8 oyuncu · {room.laps} tur</div>
                  <div className="text-slate-500">Durum: {room.status === "lobby" ? "Lobi" : room.status === "racing" ? "Yarış" : room.status === "countdown" ? "Geri sayım" : "Bitti"}</div>
                </div>
              </div>

              <div className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto">
                {room.players.map((p) => {
                  const c = getCar(p.car) ?? CARS[0];
                  return (
                    <div key={p.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${p.id === game.playerId ? "border-cyan-400/50 bg-cyan-400/10" : "border-white/10 bg-black/30"}`}>
                      <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-bold">
                          {p.name} {p.id === room.hostId && <span className="ml-1 text-amber-300">★ Sahip</span>}
                          {p.id === game.playerId && <span className="ml-1 text-xs text-cyan-300">(sen)</span>}
                        </div>
                        <div className="truncate text-xs text-slate-400">{c.brand} {c.model}</div>
                      </div>
                      {!p.connected && <span className="text-xs text-amber-300">bağlantı koptu…</span>}
                      {room.status === "finished" && p.finished && <span className="font-mono text-xs">{fmt(p.finishTime)}</span>}
                      <span className={`h-2 w-2 rounded-full ${p.connected ? "bg-emerald-400" : "bg-slate-500"}`} />
                    </div>
                  );
                })}
              </div>

              {room.results && room.status === "finished" && (
                <div className="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-xl bg-black/40 p-2 text-sm">
                  <div className="text-xs font-bold text-fuchsia-300">SON YARIŞ (sunucu doğrulamalı)</div>
                  {room.results.ranked.map((r) => (
                    <div key={r.id} className="flex justify-between">
                      <span>{r.position ?? "DNF"}. {r.name} {!r.verified && r.time != null && <span className="text-xs text-red-400">(doğrulanamadı)</span>}</span>
                      <span className="font-mono">{fmt(r.time)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                {isHost ? (
                  <button
                    disabled={busy || connected < 2 || room.status === "countdown" || room.status === "racing"}
                    onClick={startRace}
                    className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 font-bold disabled:opacity-40 active:scale-95"
                  >
                    {connected < 2 ? "EN AZ 2 OYUNCU GEREKLİ" : "YARIŞI BAŞLAT"}
                  </button>
                ) : (
                  <div className="flex-1 rounded-xl border border-white/10 py-2.5 text-center text-sm text-slate-300">Oda sahibinin yarışı başlatması bekleniyor…</div>
                )}
                {me && (
                  <button
                    onClick={() => {
                      const c = getSelectedCar();
                      getSocket()?.emit("room:car", { car: c.id });
                      setInfo(`Araç güncellendi: ${c.brand} ${c.model}`);
                    }}
                    className="rounded-xl border border-white/20 px-3 py-2.5 text-xs active:scale-95"
                  >
                    Seçili aracı kullan
                  </button>
                )}
                <button onClick={leaveRoom} className="rounded-xl border border-rose-400/40 px-3 py-2.5 text-xs text-rose-300 active:scale-95">Odadan ayrıl</button>
              </div>
            </div>
          )}
        </div>

        {/* Sağ: profil + arkadaşlar */}
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs font-bold tracking-widest text-violet-300">PROFİL</div>
            <label className="mt-2 block text-xs text-slate-400">Sürücü adı</label>
            <input value={nameInput} onChange={(e) => setNameInput(e.target.value)} maxLength={16} className="mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-sm outline-none focus:border-cyan-400" />
            <label className="mt-2 block text-xs text-slate-400">Sunucu adresi (Socket.IO)</label>
            <input value={serverInput} onChange={(e) => setServerInput(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 font-mono text-xs outline-none focus:border-cyan-400" placeholder="https://sunucunuz.onrender.com" />
            <button onClick={saveProfile} className="mt-2 w-full rounded-lg bg-white/10 py-1.5 text-sm font-semibold active:scale-95">Kaydet</button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="text-xs font-bold tracking-widest text-emerald-300">ARKADAŞLAR</div>
            <div className="mt-2 flex gap-2">
              <input value={friendInput} onChange={(e) => setFriendInput(e.target.value.toUpperCase())} placeholder="Arkadaş kodu" className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 font-mono text-sm outline-none" />
              <button disabled={!friendInput || conn !== "online"} onClick={addFriend} className="rounded-lg bg-emerald-500/30 px-3 text-sm font-semibold disabled:opacity-40 active:scale-95">Ekle</button>
            </div>
            <div className="mt-3 space-y-1.5">
              {friends.length === 0 && <div className="text-xs text-slate-500">Henüz arkadaş yok. Arkadaş kodunu paylaş.</div>}
              {friends.map((f) => (
                <div key={f.id} className="flex items-center gap-2 rounded-lg bg-black/30 px-2 py-1.5 text-sm">
                  <span className={`h-2 w-2 rounded-full ${f.online ? "bg-emerald-400" : "bg-slate-600"}`} />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  {f.roomCode && f.roomStatus === "lobby" && !room && (
                    <button onClick={() => joinRoom(f.roomCode!)} className="rounded bg-cyan-500/30 px-2 py-0.5 text-[11px]">Katıl {f.roomCode}</button>
                  )}
                  {f.roomCode && <span className="text-[10px] text-slate-400">{f.roomStatus}</span>}
                </div>
              ))}
            </div>
          </div>

          {(error || info) && (
            <div className={`rounded-xl p-3 text-sm ${error ? "bg-rose-500/15 text-rose-200" : "bg-cyan-500/15 text-cyan-200"}`}>
              {error || info}
            </div>
          )}
          {conn !== "online" && (
            <div className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-200">
              Çok oyunculu mod için bir NIGHT RACE sunucusu çalışıyor olmalıdır. Kurulum için README dosyasına bakın.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
