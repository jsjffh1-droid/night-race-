import { useEffect, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from "react";
import * as THREE from "three";
import { CARS, getCar, type CarSpec } from "../data/cars";
import { buildCarModel, type CarModel } from "./carModel";
import { buildTrack, buildTrackMeshes, nearestOnTrack, type Track } from "./track";
import {
  botInput,
  computeStats,
  initState,
  stepCar,
  type CarState,
  type Input,
  type Stats,
  type Upgrades,
} from "./physics";
import { EngineSound, getAudioContext, unlockAudio } from "./audio";
import { getSocket, serverNow } from "../net/client";

export interface MultiInfo {
  roomCode: string;
  playerId: string;
  players: { id: string; name: string; car: string }[];
  startAt: number; // sunucu zamanı (ms)
  laps: number;
}

interface Props {
  mode: "solo" | "multi";
  car: CarSpec;
  upgrades: Upgrades;
  laps: number;
  playerName: string;
  multi?: MultiInfo;
  onExit: () => void;
  onSoloFinish?: (position: number, total: number, timeMs: number) => void;
}

interface RemoteSample {
  r: number; // alınma zamanı (performance.now)
  x: number;
  z: number;
  h: number;
  v: number;
  lap: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  roll: number;
  slip: number;
}

interface Entity {
  id: string;
  name: string;
  kind: "local" | "bot" | "remote";
  spec: CarSpec;
  stats: Stats;
  st: CarState; // fizik durumu (remote için görüntü durumu)
  model: CarModel;
  skill: number;
  sound: EngineSound | null;
  buf: RemoteSample[];
  progress: number;
  finishOrder: number; // 0 = bitmedi
  finishTime: number | null;
  lastCp: number;
  lastSample: { lap: number; rpm: number; gear: number; throttle: number; brake: number };
}

export interface BoardRow {
  id: string;
  name: string;
  car: string;
  isBot: boolean;
  isYou: boolean;
  finished: boolean;
  time: number | null;
  pos: number;
}

interface Hud {
  phase: "loading" | "countdown" | "racing" | "finished";
  countdown: string;
  speed: number;
  gear: number;
  rpm: number;
  lap: number;
  laps: number;
  pos: number;
  total: number;
  elapsed: number;
  offRoad: boolean;
  boost: boolean;
  board: BoardRow[];
  youFinished: boolean;
  finalPos: number | null;
  serverResults: { position: number | null; name: string; time: number | null; verified: boolean; car: string }[] | null;
  error: string;
}

const MAP_SIZE = 180;

export default function Race({ mode, car, upgrades, laps, playerName, multi, onExit, onSoloFinish }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const touchRef = useRef({ gas: false, brake: false, left: false, right: false });
  const [hud, setHud] = useState<Hud>({
    phase: "loading",
    countdown: "",
    speed: 0,
    gear: 1,
    rpm: 800,
    lap: 0,
    laps,
    pos: 1,
    total: 1,
    elapsed: 0,
    offRoad: false,
    boost: false,
    board: [],
    youFinished: false,
    finalPos: null,
    serverResults: null,
    error: "",
  });

  useEffect(() => {
    const host = hostRef.current!;
    const miniCanvas = miniRef.current!;
    const isMulti = mode === "multi" && !!multi;

    // ---------- Sahne ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060b);
    scene.fog = new THREE.FogExp2(0x05060b, 0.0042);
    const camera = new THREE.PerspectiveCamera(62, host.clientWidth / host.clientHeight, 0.5, 1500);
    scene.add(new THREE.AmbientLight(0x4a5a80, 0.8));
    scene.add(new THREE.HemisphereLight(0x7090ff, 0x0a0a10, 0.55));
    const moon = new THREE.DirectionalLight(0x9bb4ff, 0.7);
    moon.position.set(60, 120, 30);
    scene.add(moon);

    const track: Track = buildTrack();
    scene.add(buildTrackMeshes(track));

    // ---------- Varlıklar ----------
    const entities: Entity[] = [];
    const localId = isMulti ? multi!.playerId : "local";
    const sortedIds = isMulti ? [...multi!.players].map((p) => p.id).sort() : [];

    const makeEntity = (
      id: string,
      name: string,
      kind: Entity["kind"],
      spec: CarSpec,
      up: Upgrades,
      grid: number,
      skill: number
    ): Entity => {
      const model = buildCarModel(spec);
      model.group.rotation.order = "YXZ";
      model.wheels.forEach((w) => (w.rotation.order = "YXZ"));
      scene.add(model.group);
      const st = initState(track, grid);
      const stats = computeStats(spec, up);
      model.group.position.set(st.x, 0, st.z);
      model.group.rotation.y = st.h;
      return {
        id,
        name,
        kind,
        spec,
        stats,
        st,
        model,
        skill,
        sound: null,
        buf: [],
        progress: st.dist,
        finishOrder: 0,
        finishTime: null,
        lastCp: -1,
        lastSample: { lap: 0, rpm: 800, gear: 1, throttle: 0, brake: 0 },
      };
    };

    if (isMulti) {
      multi!.players.forEach((p) => {
        const grid = Math.max(0, sortedIds.indexOf(p.id));
        const spec = getCar(p.car) ?? CARS[0];
        if (p.id === localId) {
          entities.push(makeEntity(p.id, playerName, "local", car, upgrades, grid, 1));
        } else {
          entities.push(makeEntity(p.id, p.name, "remote", spec, {
            engine: 0, tires: 0, weight: 0,
          }, grid, 1));
        }
      });
      if (!entities.some((e) => e.kind === "local")) {
        entities.push(makeEntity(localId, playerName, "local", car, upgrades, 0, 1));
      }
    } else {
      entities.push(makeEntity(localId, playerName, "local", car, upgrades, 0, 1));
      const pool = CARS.filter((c) => c.id !== car.id);
      for (let i = 0; i < 5; i++) {
        const spec = pool[Math.floor(Math.random() * pool.length)];
        const skill = 0.86 + Math.random() * 0.12;
        entities.push(makeEntity(`bot-${i}`, `BOT ${i + 1}`, "bot", spec, { engine: 0, tires: 0, weight: 0 }, i + 1, skill));
      }
    }
    const local = entities.find((e) => e.kind === "local")!;

    // ---------- Ses ----------
    unlockAudio();
    const ctx = getAudioContext();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const volume = (() => {
      try {
        const s = JSON.parse(localStorage.getItem("nightrace.v1") || "{}");
        return typeof s.volume === "number" ? s.volume : 0.7;
      } catch {
        return 0.7;
      }
    })();
    master.gain.value = volume;
    for (const e of entities) {
      e.sound = new EngineSound(ctx, master, e.spec);
      e.sound.start();
    }

    // ---------- Mini harita (önbellek) ----------
    const mapCanvas = document.createElement("canvas");
    mapCanvas.width = MAP_SIZE;
    mapCanvas.height = MAP_SIZE;
    {
      const mc = mapCanvas.getContext("2d")!;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      track.samples.forEach((s) => {
        minX = Math.min(minX, s.p.x); maxX = Math.max(maxX, s.p.x);
        minZ = Math.min(minZ, s.p.z); maxZ = Math.max(maxZ, s.p.z);
      });
      const sc = (MAP_SIZE - 20) / Math.max(maxX - minX, maxZ - minZ);
      mapRef.current = { minX, minZ, sc };
      mc.strokeStyle = "#33ccff";
      mc.lineWidth = 4;
      mc.beginPath();
      track.samples.forEach((s, i) => {
        const x = 10 + (s.p.x - minX) * sc;
        const y = 10 + (s.p.z - minZ) * sc;
        if (i === 0) mc.moveTo(x, y);
        else mc.lineTo(x, y);
      });
      mc.closePath();
      mc.stroke();
    }

    // ---------- Input ----------
    const onKey = (down: boolean) => (ev: KeyboardEvent) => {
      const k = keysRef.current;
      switch (ev.code) {
        case "ArrowUp": case "KeyW": k.up = down; break;
        case "ArrowDown": case "KeyS": case "Space": k.down = down; break;
        case "ArrowLeft": case "KeyA": k.left = down; break;
        case "ArrowRight": case "KeyD": k.right = down; break;
        default: return;
      }
      ev.preventDefault();
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    const onResize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);

    // ---------- Yarış zamanlaması ----------
    const clock = () => (isMulti ? serverNow() : Date.now());
    // Çok oyunculuda sunucu başlangıç zamanı; solo'da 3.8 sn yerel geri sayım
    const raceStartLocal = isMulti ? multi!.startAt : clock() + 3800;
    let raceStarted = false;
    let finishCounter = 0;
    let soloReported = false;
    const totalLen = track.length;
    const finishDist = totalLen * laps;
    const cpLen = totalLen / 4;

    // Sunucu yarış sonucu (multi)
    const socket = isMulti ? getSocket() : null;
    const onState = (s: { id: string; x: number; z: number; h: number; v: number; lap: number; rpm: number; gear: number; throttle: number; brake: number; roll: number; slip: number }) => {
      const e = entities.find((x) => x.id === s.id);
      if (!e || e.kind !== "remote") return;
      e.buf.push({ ...s, r: performance.now() });
      if (e.buf.length > 14) e.buf.shift();
    };
    const onFinished = (d: { id: string; time: number; verified: boolean }) => {
      const e = entities.find((x) => x.id === d.id);
      if (!e || e.finishOrder) return;
      e.finishOrder = ++finishCounter;
      e.finishTime = d.time;
    };
    const onResults = (r: { ranked: { position: number | null; name: string; time: number | null; verified: boolean; car: string }[] }) => {
      setHud((h) => ({ ...h, serverResults: r.ranked, phase: "finished" }));
    };
    if (socket) {
      socket.on("race:state", onState);
      socket.on("race:finished", onFinished);
      socket.on("race:results", onResults);
    }

    // ---------- Girdi ----------
    const readInput = (): Input => {
      const k = keysRef.current;
      const t = touchRef.current;
      const gas = k.up || t.gas;
      const brake = k.down || t.brake;
      const left = k.left || t.left;
      const right = k.right || t.right;
      return {
        throttle: gas ? 1 : 0,
        brake: brake ? 1 : 0,
        steer: (left ? 1 : 0) - (right ? 1 : 0),
      };
    };

    // ---------- Uzak araç enterpolasyonu ----------
    const sampleRemote = (e: Entity, rt: number) => {
      const b = e.buf;
      if (!b.length) return;
      const st = e.st;
      if (rt >= b[b.length - 1].r) {
        const s = b[b.length - 1];
        const dt = Math.min(0.25, (rt - s.r) / 1000);
        st.x = s.x + Math.sin(s.h) * s.v * dt;
        st.z = s.z + Math.cos(s.h) * s.v * dt;
        st.h = s.h;
        st.v = s.v;
        st.roll = s.roll;
        e.lastSample = { lap: s.lap, rpm: s.rpm, gear: s.gear, throttle: s.throttle, brake: s.brake };
        return;
      }
      let j = 0;
      while (j < b.length - 2 && b[j + 1].r < rt) j++;
      const a = b[j];
      const c = b[j + 1];
      const f = c.r === a.r ? 1 : Math.min(1, Math.max(0, (rt - a.r) / (c.r - a.r)));
      st.x = a.x + (c.x - a.x) * f;
      st.z = a.z + (c.z - a.z) * f;
      let dh = c.h - a.h;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      st.h = a.h + dh * f;
      st.v = a.v + (c.v - a.v) * f;
      st.roll = a.roll + (c.roll - a.roll) * f;
      e.lastSample = { lap: c.lap, rpm: c.rpm, gear: c.gear, throttle: c.throttle, brake: c.brake };
    };

    // ---------- Görüntü ----------
    const applyPose = (e: Entity, dt: number) => {
      const st = e.st;
      const g = e.model.group;
      g.position.set(st.x, 0, st.z);
      g.rotation.y = st.h;
      g.rotation.x = st.pitch;
      g.rotation.z = st.roll;
      st.wheelRot += (st.v * dt) / e.stats.wheelR;
      e.model.wheels.forEach((w, i) => {
        w.rotation.x = st.wheelRot;
        w.rotation.y = i < 2 ? st.steer * 0.45 : 0;
      });
      const bright = e.lastSample.brake > 0.1 || (e.kind !== "remote" && st.brake > 0.1);
      e.model.brakeLights.forEach((b) => (b.material as THREE.MeshBasicMaterial).color.set(bright ? 0xff2020 : 0x550808));
    };

    // ---------- Döngü ----------
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    let camPos = new THREE.Vector3();
    let camInit = false;
    let elapsedShown = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = clock();
      const inCountdown = t < raceStartLocal;

      // Yarış başlangıcı
      if (!raceStarted && !inCountdown) raceStarted = true;

      const elapsed = Math.max(0, t - raceStartLocal);
      const input = readInput();

      // Yerel + bot fizik
      for (const e of entities) {
        if (e.kind === "remote") {
          sampleRemote(e, now - 120);
        } else if (raceStarted) {
          // Bitiren araçlar yavaşça durur; diğerleri sürmeye devam eder
          let inp: Input = { throttle: 0, brake: 0.5, steer: 0 };
          if (e.finishOrder === 0) {
            inp = e.kind === "local" ? input : botInput(e.st, e.stats, track, e.skill);
          }
          stepCar(e.st, e.stats, inp, dt, track);
        }
        // İlerleme ve bitiş
        const near = nearestOnTrack(track, e.st.x, e.st.z, e.st.idx);
        if (e.kind === "remote") {
          e.st.idx = near.idx;
          e.progress = e.lastSample.lap * totalLen + near.along;
        } else {
          e.progress = e.st.dist;
        }
        if (e.kind === "local" && raceStarted) {
          const cp = Math.floor(e.st.dist / cpLen);
          while (e.lastCp < cp && e.lastCp < 4 * laps - 1) {
            e.lastCp++;
            if (e.lastCp >= 0 && e.lastCp <= 4 * laps - 1 && isMulti && socket) {
              socket.emit("race:cp", { n: e.lastCp, t: elapsed });
            }
          }
        }
        if (e.kind !== "remote" && raceStarted && e.finishOrder === 0 && e.st.dist >= finishDist) {
          e.finishOrder = ++finishCounter;
          e.finishTime = elapsed;
          e.st.finished = true;
          e.st.finishTime = elapsed;
          if (e.kind === "local") {
            if (isMulti && socket) socket.emit("race:finish", { t: elapsed });
            if (!soloReported) {
              soloReported = true;
              onSoloFinish?.(e.finishOrder, entities.length, elapsed);
            }
          }
        }
        if (e.kind === "remote") applyPose(e, dt);
        else applyPose(e, dt);

        // Ses
        if (e.sound) {
          const d = Math.hypot(e.st.x - local.st.x, e.st.z - local.st.z);
          const vol = e.kind === "local" ? 1 : Math.max(0, 1 - d / 140) * 0.6;
          const rpm = e.kind === "remote" ? e.lastSample.rpm : e.st.rpm;
          const thr = e.kind === "remote" ? e.lastSample.throttle : e.kind === "local" ? input.throttle : e.st.throttle;
          e.sound.update(rpm, thr, e.st.spool, e.st.v * 3.6, vol);
        }
      }

      // Sıralama
      const rankKey = (e: Entity) => (e.finishOrder ? 1e9 - e.finishOrder : e.progress);
      const ranked = [...entities].sort((a, b) => rankKey(b) - rankKey(a));
      const pos = ranked.indexOf(local) + 1;

      // Kamera
      const fwdX = Math.sin(local.st.h);
      const fwdZ = Math.cos(local.st.h);
      const speedK = Math.min(1, local.st.v / 60);
      const back = 7.5 + speedK * 1.5;
      const target = new THREE.Vector3(
        local.st.x - fwdX * back,
        3.2 + speedK * 0.4,
        local.st.z - fwdZ * back
      );
      if (!camInit) {
        camPos.copy(target);
        camInit = true;
      }
      camPos.lerp(target, Math.min(1, dt * 6));
      camera.position.copy(camPos);
      camera.lookAt(local.st.x + fwdX * 4, 1.0, local.st.z + fwdZ * 4);
      camera.fov = 62 + speedK * 10;
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);

      // Mini harita
      const mc = miniCanvas.getContext("2d");
      if (mc) {
        mc.clearRect(0, 0, MAP_SIZE, MAP_SIZE);
        mc.drawImage(mapCanvas, 0, 0);
        const m = mapRef.current;
        for (const e of entities) {
          const x = 10 + (e.st.x - m.minX) * m.sc;
          const y = 10 + (e.st.z - m.minZ) * m.sc;
          mc.fillStyle = e.kind === "local" ? "#ffffff" : e.kind === "bot" ? "#ffb020" : "#ff3ca0";
          mc.beginPath();
          mc.arc(x, y, e.kind === "local" ? 5 : 3.5, 0, Math.PI * 2);
          mc.fill();
        }
      }

      // HUD (10 Hz)
      if (now - lastHud > 100) {
        lastHud = now;
        const board: BoardRow[] = ranked.map((e, i) => ({
          id: e.id,
          name: e.name,
          car: e.spec.brand + " " + e.spec.model,
          isBot: e.kind === "bot",
          isYou: e.kind === "local",
          finished: e.finishOrder > 0,
          time: e.finishTime,
          pos: i + 1,
        }));
        const countdownLeft = (raceStartLocal - t) / 1000;
        const countdown = !raceStarted
          ? countdownLeft > 3 ? "HAZIR" : countdownLeft > 2 ? "3" : countdownLeft > 1 ? "2" : countdownLeft > 0 ? "1" : "GO!"
          : elapsed < 900 ? "GO!" : "";
        const youDone = local.finishOrder > 0;
        const lapNow = Math.min(laps, Math.max(1, Math.floor(local.st.dist / totalLen) + 1));
        setHud((h) => ({
          ...h,
          phase: h.phase === "finished" ? "finished" : youDone ? "finished" : raceStarted ? "racing" : "countdown",
          countdown: raceStarted ? countdown : countdown,
          speed: Math.round(local.st.v * 3.6),
          gear: local.st.gear + 1,
          rpm: Math.round(local.st.rpm),
          lap: lapNow,
          laps,
          pos,
          total: entities.length,
          elapsed: raceStarted ? elapsed : 0,
          offRoad: local.st.offRoad,
          boost: local.st.spool > 0.6,
          board,
          youFinished: youDone,
          finalPos: youDone ? local.finishOrder : null,
          error: "",
        }));
        elapsedShown = elapsed;
      }

      // Kamera hizası
      void elapsedShown;
    };
    raf = requestAnimationFrame((n) => {
      last = n;
      loop(n);
    });

    const onFocusLost = () => {
      keysRef.current = { up: false, down: false, left: false, right: false };
      touchRef.current = { gas: false, brake: false, left: false, right: false };
    };
    window.addEventListener("blur", onFocusLost);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("blur", onFocusLost);
      if (socket) {
        socket.off("race:state", onState);
        socket.off("race:finished", onFinished);
        socket.off("race:results", onResults);
      }
      for (const e of entities) {
        e.sound?.stop();
      }
      master.disconnect();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Harita ölçeği (ref)
  const mapRef = useRef({ minX: 0, minZ: 0, sc: 1 });

  // Dokunmatik buton yardımcısı
  const holdProps = (key: keyof (typeof touchRef)["current"]) => ({
    onPointerDown: (e: RPointerEvent) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      touchRef.current[key] = true;
    },
    onPointerUp: () => (touchRef.current[key] = false),
    onPointerCancel: () => (touchRef.current[key] = false),
    onPointerLeave: () => (touchRef.current[key] = false),
    onContextMenu: (e: RMouseEvent) => e.preventDefault(),
  });

  const fmt = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const rest = (ms / 1000 - m * 60).toFixed(2).padStart(5, "0");
    return `${String(m).padStart(2, "0")}:${rest}`;
  };

  const showCountdown = hud.phase === "countdown" || (hud.phase === "racing" && hud.countdown === "GO!");
  const finishedOverlay = hud.phase === "finished" || hud.youFinished;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black" style={{ touchAction: "none" }}>
      <div ref={hostRef} className="absolute inset-0" />

      {/* Üst sol: hız ve vites */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-cyan-400/30 bg-black/50 px-4 py-2 backdrop-blur">
        <div className="flex items-end gap-3">
          <span className="text-4xl font-black tabular-nums text-white">{hud.speed}</span>
          <span className="pb-1 text-xs font-semibold text-cyan-300">KM/S</span>
          <span className="pb-1 pl-3 text-lg font-bold text-fuchsia-300">V{hud.gear}</span>
        </div>
        <div className="mt-1 h-1.5 w-40 overflow-hidden rounded bg-white/10">
          <div className="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-500" style={{ width: `${Math.min(100, (hud.rpm / 7500) * 100)}%` }} />
        </div>
        <div className="mt-1 text-[10px] text-slate-300">
          {hud.boost ? "TURBO ▲ " : ""}{hud.offRoad ? "ÇİM! YAVAŞLIYOR" : ""}
        </div>
      </div>

      {/* Üst orta: tur, sıra, süre */}
      <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-xl border border-white/10 bg-black/50 px-5 py-2 text-center backdrop-blur">
        <div className="text-xs text-slate-300">
          TUR <span className="font-bold text-white">{hud.lap}/{hud.laps}</span> · SIRA{" "}
          <span className="font-bold text-amber-300">{hud.pos}/{hud.total}</span>
        </div>
        <div className="font-mono text-xl font-bold tabular-nums text-white">{fmt(hud.elapsed)}</div>
      </div>

      {/* Sağ üst: mini harita + çıkış */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
        <button
          onClick={onExit}
          className="pointer-events-auto rounded-lg border border-white/20 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
        >
          ✕ ÇIKIŞ
        </button>
        <canvas ref={miniRef} width={MAP_SIZE} height={MAP_SIZE} className="h-[110px] w-[110px] rounded-lg border border-white/10 bg-black/50" />
        <div className="max-h-[140px] w-44 space-y-0.5 overflow-hidden rounded-lg bg-black/50 p-2 text-[10px]">
          {hud.board.slice(0, 6).map((r) => (
            <div key={r.id} className={`flex justify-between gap-2 ${r.isYou ? "font-bold text-white" : "text-slate-300"}`}>
              <span className="truncate">{r.pos}. {r.name}{r.isBot ? " (BOT)" : ""}</span>
              <span className="text-slate-400">{r.finished ? "✓" : ""}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Geri sayım */}
      {hud.countdown && showCountdown && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="text-8xl font-black text-white drop-shadow-[0_0_30px_rgba(0,255,255,0.8)]">{hud.countdown}</div>
        </div>
      )}

      {/* Dokunmatik kontroller */}
      <div className="absolute bottom-3 left-3 flex gap-3">
        <button {...holdProps("left")} className="h-24 w-24 rounded-2xl border border-white/20 bg-white/10 text-3xl font-bold text-white active:bg-cyan-400/40">◀</button>
        <button {...holdProps("right")} className="h-24 w-24 rounded-2xl border border-white/20 bg-white/10 text-3xl font-bold text-white active:bg-cyan-400/40">▶</button>
      </div>
      <div className="absolute bottom-3 right-3 flex gap-3">
        <button {...holdProps("brake")} className="h-24 w-24 rounded-2xl border border-red-400/40 bg-red-500/20 text-sm font-bold text-white active:bg-red-500/50">FREN</button>
        <button {...holdProps("gas")} className="h-24 w-32 rounded-2xl border border-emerald-400/40 bg-emerald-500/25 text-lg font-black text-white active:bg-emerald-500/60">GAZ</button>
      </div>

      {/* Bitiş paneli */}
      {finishedOverlay && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-[min(92vw,520px)] rounded-2xl border border-cyan-400/30 bg-slate-900/90 p-5 text-white shadow-2xl">
            <div className="text-center text-2xl font-black tracking-wider text-cyan-300">
              {hud.serverResults ? "YARIŞ SONUÇLARI" : "BİTİRDİN!"}
            </div>
            {!hud.serverResults && (
              <div className="mt-2 text-center text-slate-300">
                {hud.finalPos ? `Sıralama: ${hud.finalPos}. · ` : ""}
                {mode === "multi" ? "Diğer oyuncular bekleniyor..." : `Süre: ${fmt(hud.elapsed)}`}
              </div>
            )}
            <div className="mt-4 max-h-[50vh] space-y-1 overflow-y-auto">
              {(hud.serverResults
                ? hud.serverResults.map((r, i) => ({ key: i, pos: r.position, name: r.name, time: r.time, verified: r.verified, car: r.car }))
                : hud.board.map((r) => ({ key: r.id, pos: r.pos, name: r.name + (r.isBot ? " (BOT)" : ""), time: r.time, verified: true, car: r.car }))
              ).map((r) => (
                <div key={r.key} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 text-sm">
                  <span>
                    <b className="text-amber-300">{r.pos ?? "DNF"}</b> {r.name}
                    <span className="ml-2 text-xs text-slate-400">{r.car}</span>
                    {!r.verified && <span className="ml-2 text-xs text-red-400">doğrulanamadı</span>}
                  </span>
                  <span className="font-mono text-slate-200">{r.time != null ? fmt(r.time) : "—"}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-center gap-3">
              <button onClick={onExit} className="rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 px-6 py-2.5 font-bold active:scale-95">
                {mode === "multi" ? "LOBİYE DÖN" : "ÇIKIŞ"}
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.phase === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center text-slate-300">Yükleniyor...</div>
      )}
    </div>
  );
}
