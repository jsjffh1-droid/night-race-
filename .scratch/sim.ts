import { CARS } from "../src/data/cars";
import { computeStats, initState, stepCar, botInput, NO_UPGRADES } from "../src/game/physics";
import { buildTrack, nearestOnTrack } from "../src/game/track";

const track = buildTrack();
console.log("track length m:", track.length.toFixed(0));

// 0-100 km/h testi: düz (pistten bağımsız) fizik için dummy track kullanır
const pick = (m: string) => CARS.find((c) => c.model.startsWith(m))!;
const names = ["Ferrari 458","Sandero","Giulia","Civic FD6","Taycan","Polo 6R","SF90","Mustang","GT-R R35","Supra","Corolla E210","Excel"];
for (const n of names) {
  const c = CARS.find((x) => x.model.includes(n.split(" ").slice(0,1)[0]) && (n.includes(" ") ? x.model.includes(n.split(" ").slice(-1)[0]) : true));
  if (!c) { console.log("bulunamadı", n); continue; }
  const s = computeStats(c, NO_UPGRADES);
  const st = initState(track, 0);
  // düz çizgi: sadece ivme, pist sınırı yok
  st.v = 0; st.gear = 0; st.shiftCd = 0; let t = 0; let t100 = NaN;
  const dt = 1/120;
  while (t < 60) {
    st.x = 0; st.z = t * 0; // ilerleme dışı
    stepFlat(st, s, dt);
    t += dt;
    if (!isNaN(t100) === false && st.v * 3.6 >= 100) { t100 = t; break; }
  }
  const top = (() => { const s2 = initState(track, 0); s2.v=0; let tt=0; while(tt<200){ stepFlat(s2,s,1/120); tt+=1/120; if (s2.v*3.6 > s.vmaxKmh*0.985) break;} return (s2.v*3.6).toFixed(0); })();
  console.log(c.brand, c.model.padEnd(24), "gerçek 0-100:", c.zero, "sim:", t100.toFixed(2), " vmax:", c.vmax, "sim:", top);
}

// Basit düz-yol ivme (sadece sürüş fiziği, pist kontrolü yok)
function stepFlat(st: any, s: any, dt: number) {
  // Fizik motorunun ivme formülünü izole eder
  const g = 9.81;
  if (st.shiftCd > 0) st.shiftCd -= dt;
  if (!s.ev && s.gears > 1) {
    const top = s.gearTop[st.gear];
    if (st.shiftCd <= 0 && st.gear < s.gears - 1 && st.v > top * 0.98) { st.gear++; st.shiftCd = 0.35; }
  }
  const top = s.gearTop[st.gear];
  st.rpm = s.ev ? 0 : Math.min(s.redline, s.idle + (s.redline - s.idle) * Math.min(1, st.v / top));
  if (s.turbo) { const target = 1 && st.rpm > 2000 ? 1 : 0; st.spool += (target - st.spool) * Math.min(1, dt * (target > st.spool ? 1.4 : 2.4)); } else st.spool = 0;
  const gRatio = s.ev ? 9 : s.gears === 1 ? 3.0 : 3.9 * Math.pow(0.78, st.gear);
  const torqueFactor = s.turbo ? 0.5 + 0.5 * st.spool : 1;
  const dieselLow = s.diesel && st.rpm < 1800 ? 1.12 : 1;
  const torqueForce = s.nm * torqueFactor * dieselLow * gRatio * 10.3;
  const wheelPower = s.hp * 745.7 * s.eta * (s.turbo ? 0.6 + 0.4 * st.spool : 1);
  const powerForce = wheelPower / Math.max(st.v, 3);
  const tractionForce = s.mu * s.mass * g;
  let fEng = Math.min(torqueForce, powerForce, tractionForce);
  if (st.shiftCd > 0) fEng *= 0.2;
  fEng *= Math.max(0, Math.min(1, (s.vmax - st.v) / (s.vmax * 0.04)));
  const fDrag = 0.5 * 1.225 * s.cd * s.area * st.v * st.v;
  const fRoll = s.mass * g * 0.011;
  st.v += ((fEng - fDrag - fRoll) / s.mass) * dt;
}

// Pist kapalı döngü + bot turu testi
const st = initState(track, 0);
const s = computeStats(pick("Civic FD6"), NO_UPGRADES);
let time = 0, lapsDone = 0; let maxOff = 0; let wallHits = 0;
while (time < 400 && st.dist < track.length * 1.02) {
  const inp = botInput(st, s, track, 0.95);
  stepCar(st, s, inp, 1/60, track);
  time += 1/60;
  maxOff = Math.max(maxOff, Math.abs(st.lateral));
}
console.log("bot tur süresi (Civic FD6, 1.02 tur):", time.toFixed(1), "s; dist:", st.dist.toFixed(0), "maxLateral:", maxOff.toFixed(2), "m");
const sp = nearestOnTrack(track, st.x, st.z, st.idx);
console.log("son konum on-track dist:", sp.dist.toFixed(2));
