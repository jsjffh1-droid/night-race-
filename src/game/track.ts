import * as THREE from "three";

// NIGHT RACE - Gece pisti (kapalı döngü, metre cinsinden)
export const TRACK_HALF_WIDTH = 10; // asfalt yarı genişliği
export const TRACK_WALL = 14; // duvar mesafesi
export const SAMPLE_COUNT = 1400;

const CONTROL: [number, number][] = [
  [0, 0], [140, -30], [260, -150], [360, -120], [400, 10], [330, 150],
  [190, 210], [60, 170], [-60, 230], [-200, 200], [-270, 80], [-230, -60],
  [-120, -120], [-50, -60],
];

export interface TrackSample {
  p: THREE.Vector3;
  t: THREE.Vector3; // teğet (ileri yön)
  n: THREE.Vector3; // sağ normal
  h: number; // heading (atan2(x, z))
  s: number; // mesafe (m)
}

export interface Track {
  samples: TrackSample[];
  length: number;
  curve: THREE.CatmullRomCurve3;
  checkpoints: number[]; // sample indeksleri (her 1/4 tur)
}

let cached: Track | null = null;

export function buildTrack(): Track {
  if (cached) return cached;
  const pts = CONTROL.map(([x, z]) => new THREE.Vector3(x * 0.7, 0, z * 0.7));
  const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
  const raw = curve.getSpacedPoints(SAMPLE_COUNT);
  const samples: TrackSample[] = [];
  let s = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const p = raw[i];
    const q = raw[(i + 1) % SAMPLE_COUNT];
    const t = new THREE.Vector3().subVectors(q, p).normalize();
    const n = new THREE.Vector3(-t.z, 0, t.x); // sağ taraf
    samples.push({ p, t, n, h: Math.atan2(t.x, t.z), s });
    s += p.distanceTo(q);
  }
  const length = s;
  const checkpoints = [0, 1, 2, 3].map((k) => Math.floor((k * SAMPLE_COUNT) / 4));
  cached = { samples, length, curve, checkpoints };
  return cached;
}

export interface Nearest {
  idx: number;
  dist: number; // yanal mesafe (m, işaretsiz)
  lateral: number; // işaretli yanal (+ sağ)
  along: number; // pist boyunca toplam mesafe (m) - sample s değeri
}

// En yakın pist örneğini bul (hint etrafında arama, gerekirse tam tarama)
export function nearestOnTrack(track: Track, x: number, z: number, hint: number): Nearest {
  const N = track.samples.length;
  let best = -1;
  let bestD = Infinity;
  const scan = (from: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const i = ((from + k) % N + N) % N;
      const sp = track.samples[i].p;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  };
  scan(hint - 60, 121);
  if (Math.sqrt(bestD) > 40) {
    bestD = Infinity;
    scan(0, N);
  }
  const sm = track.samples[best];
  const dx = x - sm.p.x;
  const dz = z - sm.p.z;
  const lateral = dx * sm.n.x + dz * sm.n.z;
  return { idx: best, dist: Math.abs(lateral), lateral, along: sm.s };
}

// Pistin kenar çizgileri, kerb ve neon barikatları ile 3D sahne oluşturur
export function buildTrackMeshes(track: Track): THREE.Group {
  const g = new THREE.Group();
  const N = track.samples.length;

  // Asfalt şerit
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const sm = track.samples[i];
    const l = sm.p.clone().addScaledVector(sm.n, -TRACK_HALF_WIDTH);
    const r = sm.p.clone().addScaledVector(sm.n, TRACK_HALF_WIDTH);
    pos.push(l.x, 0.02, l.z, r.x, 0.02, r.z);
    const a = i * 2;
    const b = ((i + 1) % N) * 2;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  roadGeo.setIndex(idx);
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ color: 0x1b1d24, roughness: 0.85, metalness: 0.05 })
  );
  road.receiveShadow = true;
  g.add(road);

  // Kenar neon çizgileri (sol: mavi, sağ: pembe)
  const neonL = new THREE.MeshBasicMaterial({ color: 0x33ccff });
  const neonR = new THREE.MeshBasicMaterial({ color: 0xff3ca0 });
  const edgeGeoL = new THREE.BoxGeometry(0.25, 0.1, 1);
  const edgeGeoR = new THREE.BoxGeometry(0.25, 0.1, 1);
  const instL = new THREE.InstancedMesh(edgeGeoL, neonL, N);
  const instR = new THREE.InstancedMesh(edgeGeoR, neonR, N);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const sm = track.samples[i];
    const yaw = sm.h;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const l = sm.p.clone().addScaledVector(sm.n, -TRACK_HALF_WIDTH - 0.2);
    const r = sm.p.clone().addScaledVector(sm.n, TRACK_HALF_WIDTH + 0.2);
    sc.set(1, 1, 1.2);
    m4.compose(new THREE.Vector3(l.x, 0.06, l.z), q, sc);
    instL.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(r.x, 0.06, r.z), q, sc);
    instR.setMatrixAt(i, m4);
  }
  g.add(instL, instR);

  // Ortada kesikli çizgi
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.02, 4), dashMat, Math.floor(N / 10));
  let di = 0;
  for (let i = 0; i < N && di < dashes.count; i += 10) {
    const sm = track.samples[i];
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sm.h);
    m4.compose(new THREE.Vector3(sm.p.x, 0.03, sm.p.z), q, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(di++, m4);
  }
  g.add(dashes);

  // Start/bitiş çizgisi
  const sf = track.samples[0];
  const finish = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * TRACK_HALF_WIDTH, 2.5),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  finish.rotation.order = "YXZ";
  finish.rotation.set(-Math.PI / 2, sf.h + Math.PI, 0);
  finish.position.set(sf.p.x, 0.04, sf.p.z);
  g.add(finish);

  // Yan zemin
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(900, 48),
    new THREE.MeshStandardMaterial({ color: 0x0c140f, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  g.add(ground);

  // Sokak lambaları (her 45 örnekte bir)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222831, metalness: 0.6, roughness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
  const lampCount = Math.floor(N / 45);
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 8, 6), poleMat, lampCount * 2);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.25, 0.5), lampMat, lampCount * 2);
  let pi = 0;
  for (let i = 0; i < N; i += 45) {
    const sm = track.samples[i];
    for (const side of [-1, 1]) {
      const base = sm.p.clone().addScaledVector(sm.n, side * (TRACK_HALF_WIDTH + 3.5));
      m4.compose(new THREE.Vector3(base.x, 4, base.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
      poles.setMatrixAt(pi, m4);
      const headPos = base.clone().addScaledVector(sm.n, -side * 1.2);
      headPos.y = 8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sm.h);
      m4.compose(headPos, q, new THREE.Vector3(1, 1, 1));
      heads.setMatrixAt(pi, m4);
      pi++;
    }
  }
  g.add(poles, heads);

  // Yakın binalar (dekoratif siluetler)
  const bMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.9 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc977 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 90; k++) {
    const i = Math.floor(rnd() * N);
    const sm = track.samples[i];
    const side = rnd() < 0.5 ? -1 : 1;
    const dist = TRACK_WALL + 18 + rnd() * 90;
    const p = sm.p.clone().addScaledVector(sm.n, side * dist);
    const h = 10 + rnd() * 50;
    const w = 8 + rnd() * 14;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * (0.8 + rnd() * 0.6)), bMat);
    b.position.set(p.x, h / 2, p.z);
    g.add(b);
    if (rnd() < 0.6) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.5, h * 0.4), winMat);
      win.position.set(p.x, h * 0.6, p.z);
      win.lookAt(sm.p.x, h * 0.6, sm.p.z);
      g.add(win);
    }
  }

  // Barikat (dış duvar) - neon
  return g;
}
