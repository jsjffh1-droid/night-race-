import type { CarSpec } from "../data/cars";
import { carBounds } from "./carModel";
import { TRACK_HALF_WIDTH, TRACK_WALL, nearestOnTrack, type Track } from "./track";

// Yükseltme seviyeleri (0-3)
export interface Upgrades {
  engine: number; // motor: güç + tork
  tires: number; // lastik: yanal tutuş
  weight: number; // hafifletme: kütle
}

export const NO_UPGRADES: Upgrades = { engine: 0, tires: 0, weight: 0 };

export interface Stats {
  hp: number;
  nm: number;
  mass: number;
  vmax: number; // m/s
  vmaxKmh: number;
  mu: number; // çekiş katsayısı
  aLatMax: number; // maks yanal ivme (m/s²)
  eta: number; // aktarma verimi
  cd: number;
  area: number;
  wb: number;
  wheelR: number;
  gears: number;
  gearTop: number[]; // m/s
  redline: number;
  idle: number;
  turbo: boolean;
  ev: boolean;
  drive: CarSpec["drive"];
  fuel: CarSpec["fuel"];
  diesel: boolean;
}

const AREA: Record<CarSpec["cls"], number> = {
  Kompakt: 2.1, Sedan: 2.2, SUV: 2.7, Van: 3.3, Pickup: 2.9, Spor: 1.95, Süper: 1.85, Klasik: 2.3,
};

export function computeStats(car: CarSpec, up: Upgrades = NO_UPGRADES): Stats {
  const hpMul = [1, 1.08, 1.16, 1.26][up.engine] ?? 1;
  const massMul = [1, 0.985, 0.97, 0.95][up.weight] ?? 1;
  const grip = [1, 1.05, 1.1, 1.15][up.tires] ?? 1;
  const b = carBounds(car);
  const ev = car.fuel === "Elektrik";
  const cvt = /CVT/i.test(car.gearbox);
  const parsed = parseInt(car.gearbox, 10);
  const gears = ev || cvt ? 1 : isNaN(parsed) ? 5 : Math.max(1, parsed);
  const vmax = car.vmax / 3.6;
  const gearTop: number[] = [];
  if (gears === 1) gearTop.push(vmax);
  else {
    const g1 = 55 / 3.6;
    const r = Math.pow(vmax / g1, 1 / (gears - 1));
    for (let i = 0; i < gears; i++) gearTop.push(i === gears - 1 ? vmax : g1 * Math.pow(r, i));
  }
  const mu0 = car.drive === "AWD" ? 0.95 : car.drive === "RWD" ? 0.9 : 0.86;
  // Aktarma verimi: tekerleğe ulaşan gerçek güç oranı (kalibre edildi)
  const eta = ev ? 0.9 : car.fuel === "Hibrit" ? 0.85 : car.fuel === "Dizel" ? 0.8 : car.turbo ? 0.8 : 0.72;
  const redline = ev ? 0 : car.fuel === "Dizel" ? 4800 : car.fuel === "Hibrit" ? 6000 : car.turbo ? 6500 : 7000;
  return {
    hp: car.hp * hpMul,
    nm: car.nm * hpMul,
    mass: car.mass * massMul,
    vmax,
    vmaxKmh: car.vmax,
    mu: mu0 * grip,
    aLatMax: 9.8 * mu0 * grip,
    eta,
    cd: car.cls === "Süper" ? 0.3 : 0.32,
    area: AREA[car.cls],
    wb: b.wb,
    wheelR: b.wheelR,
    gears,
    gearTop,
    redline,
    idle: 800,
    turbo: car.turbo,
    ev,
    drive: car.drive,
    fuel: car.fuel,
    diesel: car.fuel === "Dizel",
  };
}

export interface CarState {
  x: number;
  z: number;
  h: number; // heading
  v: number; // m/s
  dist: number; // başlangıçtan beri pist mesafesi (m) - negatif olabilir (grid)
  lastAlong: number;
  idx: number;
  lateral: number;
  gear: number;
  rpm: number;
  shiftCd: number;
  spool: number;
  wheelRot: number;
  roll: number;
  pitch: number;
  throttle: number;
  brake: number;
  steer: number;
  offRoad: boolean;
  slip: number; // 0-1 yanal kayma göstergesi
  accel: number; // m/s²
  lap: number;
  finished: boolean;
  finishTime: number | null;
}

export function initState(track: Track, gridIndex: number): CarState {
  const L = track.length;
  const back = (gridIndex + 1) * 9;
  // Grid: başlangıç çizgisinin gerisinde, sıralı
  const along = (((-back) % L) + L) % L;
  const N = track.samples.length;
  const idx = Math.round((along / L) * N) % N;
  const sm = track.samples[idx];
  const lat = gridIndex % 2 === 0 ? -3.2 : 3.2;
  const p = sm.p.clone().addScaledVector(sm.n, lat);
  return {
    x: p.x,
    z: p.z,
    h: sm.h,
    v: 0,
    dist: -back,
    lastAlong: sm.s,
    idx,
    lateral: lat,
    gear: 0,
    rpm: 800,
    shiftCd: 0,
    spool: 0,
    wheelRot: 0,
    roll: 0,
    pitch: 0,
    throttle: 0,
    brake: 0,
    steer: 0,
    offRoad: false,
    slip: 0,
    accel: 0,
    lap: 0,
    finished: false,
    finishTime: null,
  };
}

export interface Input {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (+ sol)
}

const DEG = Math.PI / 180;

function angleDiff(a: number, b: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function stepCar(st: CarState, s: Stats, inp: Input, dtRaw: number, track: Track) {
  const dt = Math.min(dtRaw, 1 / 30);
  const g = 9.81;
  const L = track.length;
  st.throttle = inp.throttle;
  st.brake = inp.brake;
  st.steer += (inp.steer - st.steer) * Math.min(1, dt * 9);

  // Vites
  if (st.shiftCd > 0) st.shiftCd -= dt;
  if (!s.ev && s.gears > 1) {
    const top = s.gearTop[st.gear];
    if (st.shiftCd <= 0 && st.gear < s.gears - 1 && st.v > top * 0.98) {
      st.gear++;
      st.shiftCd = 0.35;
    } else if (st.shiftCd <= 0 && st.gear > 0 && st.v < s.gearTop[st.gear - 1] * 0.8) {
      st.gear--;
      st.shiftCd = 0.3;
    }
  }
  const top = s.gearTop[st.gear];
  st.rpm = s.ev ? 0 : Math.min(s.redline, s.idle + (s.redline - s.idle) * Math.min(1, st.v / top));

  // Turbo gecikmesi
  if (s.turbo) {
    const target = st.throttle > 0.2 && st.rpm > 2000 ? 1 : 0;
    st.spool += (target - st.spool) * Math.min(1, dt * (target > st.spool ? 1.4 : 2.4));
  } else st.spool = 0;

  // Tork ve güç
  const gRatio = s.ev ? 9 : s.gears === 1 ? 3.0 : 3.9 * Math.pow(0.78, st.gear);
  const torqueFactor = s.turbo ? 0.5 + 0.5 * st.spool : 1;
  const dieselLow = s.diesel && st.rpm < 1800 ? 1.12 : 1; // dizel düşük devir torku
  const torqueForce = s.nm * torqueFactor * dieselLow * gRatio * 10.3;
  const wheelPower = s.hp * 745.7 * s.eta * (s.turbo ? 0.6 + 0.4 * st.spool : 1);
  const powerForce = wheelPower / Math.max(st.v, 3);
  const tractionForce = s.mu * s.mass * g;
  let fEng = Math.min(torqueForce, powerForce, tractionForce) * st.throttle;
  if (st.shiftCd > 0) fEng *= 0.2;
  // Hız sınırlayıcı
  fEng *= Math.max(0, Math.min(1, (s.vmax - st.v) / (s.vmax * 0.04)));

  const fDrag = 0.5 * 1.225 * s.cd * s.area * st.v * st.v;
  const fRoll = st.v > 0.1 ? s.mass * g * 0.011 : 0;
  const fBrake = inp.brake * s.mass * 9.5;
  const fEngBrake = st.throttle < 0.05 && st.v > 0 ? s.mass * 0.5 : 0;
  const a = (fEng - fDrag - fRoll - fBrake - fEngBrake) / s.mass;
  let v = st.v + a * dt;

  // Kaymaya göre yavaşlama: çimen ve bankette sürtünme
  const near = nearestOnTrack(track, st.x, st.z, st.idx);
  st.offRoad = near.dist > TRACK_HALF_WIDTH;
  if (st.offRoad) v *= 1 - 0.9 * dt;
  if (v < 0) v = 0;
  st.v = v;
  st.accel = a;

  // Direksiyon
  const maxSteer = (0.5 - 0.18 * Math.min(1, v / s.vmax)) * (st.offRoad ? 1.0 : 1.0);
  const steerAngle = st.steer * maxSteer;
  let yaw = v * Math.tan(steerAngle) / s.wb;
  const grip = st.offRoad ? s.aLatMax * 0.6 : s.aLatMax;
  const latAcc = v * yaw;
  if (Math.abs(latAcc) > grip) yaw *= grip / Math.abs(latAcc);
  // Çekiş sistemi etkisi
  if (s.drive === "FWD" && st.throttle > 0.5 && Math.abs(st.steer) > 0.2) yaw *= 0.86; // alt-direksiyon
  if (s.drive === "RWD" && st.throttle > 0.7 && Math.abs(st.steer) > 0.1) yaw *= 1.06; // hafif savrulma
  if (s.drive === "AWD") yaw *= 0.99;
  // Ağırlık: ağır araçlar yavaş döner
  yaw *= Math.min(1.1, Math.max(0.72, 1500 / s.mass));
  st.slip = Math.min(1, Math.abs(latAcc) / grip);

  st.h += yaw * dt;
  st.x += Math.sin(st.h) * v * dt;
  st.z += Math.cos(st.h) * v * dt;
  st.roll += ((-latAcc * 0.012) - st.roll) * Math.min(1, dt * 6);
  st.pitch += ((-a * 0.012) - st.pitch) * Math.min(1, dt * 6);
  st.wheelRot += (v * dt) / s.wheelR;

  // Pist sınırları: duvarlara çarpma
  let n = nearestOnTrack(track, st.x, st.z, st.idx);
  if (n.dist > TRACK_WALL) {
    const sm = track.samples[n.idx];
    const side = n.lateral >= 0 ? 1 : -1;
    st.x = sm.p.x + sm.n.x * side * TRACK_WALL;
    st.z = sm.p.z + sm.n.z * side * TRACK_WALL;
    st.v *= 0.96;
    n = nearestOnTrack(track, st.x, st.z, st.idx);
  }
  // Pist mesafesi (kapalı döngü: sarma düzeltmesi)
  let delta = n.along - st.lastAlong;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  st.dist += delta;
  st.lastAlong = n.along;
  st.idx = n.idx;
  st.lateral = n.lateral;
  st.lap = Math.max(0, Math.floor(st.dist / L));
}

// Bot sürücü: pure-pursuit + virajda hız sınırı
export function botInput(st: CarState, s: Stats, track: Track, skill: number): Input {
  const N = track.samples.length;
  const L = track.length;
  const perSample = L / N;
  const look = 14 + st.v * 0.9;
  const ahead = (st.idx + Math.round(look / perSample)) % N;
  const tp = track.samples[ahead].p;
  const desired = Math.atan2(tp.x - st.x, tp.z - st.z);
  const steer = Math.max(-1, Math.min(1, angleDiff(st.h, desired) * 2.4));

  const far = (st.idx + 30) % N;
  const dh = Math.abs(angleDiff(track.samples[st.idx].h, track.samples[far].h));
  const ds = 30 * perSample;
  const k = dh / ds;
  const vCorner = Math.sqrt(8.5 / Math.max(k, 0.004));
  const tgt = Math.min(s.vmax * skill, vCorner * 1.02);
  let throttle = st.v < tgt - 1 ? 1 : 0;
  let brake = st.v > tgt + 3 ? Math.min(1, (st.v - tgt) / 10) : 0;
  if (brake > 0) throttle = 0;
  return { throttle, brake, steer };
}

export function angleOf(a: number, b: number) {
  return angleDiff(a, b);
}

export { DEG };
