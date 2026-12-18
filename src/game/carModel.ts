import * as THREE from "three";
import type { CarSpec, CarClass } from "../data/cars";

// Prosedürel ama gerçek 3B gövdeli araç modelleri.
// Gövde profili (yan görünüş) ekstrüde edilir; tekerlekler, farlar, stop lambaları
// ve sınıfa özgü detaylar (spoiler, bagaj, kasa) eklenir.
// Araç ileri yönü: +Z. Yerden yükseklik: +Y.

interface Dim {
  L: number; W: number; H: number; wheelR: number; wb: number; base: number;
  profile: [number, number][]; // u (0..1 boyunca), v (0..1 yükseklik)
  spoiler?: boolean; bed?: boolean; roofRack?: boolean;
}

const DIMS: Record<CarClass, Dim> = {
  Kompakt: {
    L: 3.9, W: 1.75, H: 1.45, wheelR: 0.31, wb: 2.5, base: 0.2,
    profile: [[-0.5, 0.08], [-0.5, 0.55], [-0.46, 0.68], [-0.22, 0.95], [-0.05, 1], [0.14, 1], [0.27, 0.8], [0.4, 0.6], [0.5, 0.52], [0.5, 0.08]],
  },
  Sedan: {
    L: 4.7, W: 1.82, H: 1.45, wheelR: 0.33, wb: 2.8, base: 0.22,
    profile: [[-0.5, 0.08], [-0.5, 0.58], [-0.36, 0.66], [-0.14, 0.96], [0.02, 1], [0.2, 0.98], [0.3, 0.78], [0.42, 0.6], [0.5, 0.55], [0.5, 0.08]],
  },
  SUV: {
    L: 4.6, W: 1.9, H: 1.75, wheelR: 0.37, wb: 2.8, base: 0.3,
    profile: [[-0.5, 0.08], [-0.5, 0.82], [-0.44, 0.97], [-0.2, 1], [0.1, 1], [0.24, 0.9], [0.36, 0.7], [0.5, 0.62], [0.5, 0.08]],
    roofRack: true,
  },
  Van: {
    L: 4.8, W: 1.9, H: 2.0, wheelR: 0.35, wb: 3.0, base: 0.28,
    profile: [[-0.5, 0.08], [-0.5, 0.96], [-0.2, 1], [0.2, 1], [0.34, 0.86], [0.42, 0.62], [0.5, 0.56], [0.5, 0.08]],
  },
  Pickup: {
    L: 5.3, W: 1.9, H: 1.8, wheelR: 0.37, wb: 3.1, base: 0.3,
    profile: [[-0.5, 0.08], [-0.5, 0.62], [-0.08, 0.64], [-0.04, 0.95], [0.12, 1], [0.3, 0.9], [0.4, 0.66], [0.5, 0.6], [0.5, 0.08]],
    bed: true,
  },
  Spor: {
    L: 4.4, W: 1.9, H: 1.22, wheelR: 0.33, wb: 2.5, base: 0.12,
    profile: [[-0.5, 0.06], [-0.5, 0.5], [-0.22, 0.7], [-0.06, 0.98], [0.1, 1], [0.22, 0.8], [0.4, 0.55], [0.5, 0.45], [0.5, 0.06]],
    spoiler: true,
  },
  Süper: {
    L: 4.5, W: 2.0, H: 1.16, wheelR: 0.36, wb: 2.7, base: 0.1,
    profile: [[-0.5, 0.05], [-0.5, 0.5], [-0.3, 0.68], [-0.08, 1], [0.12, 1], [0.24, 0.76], [0.42, 0.5], [0.5, 0.42], [0.5, 0.05]],
    spoiler: true,
  },
  Klasik: {
    L: 4.0, W: 1.6, H: 1.4, wheelR: 0.29, wb: 2.4, base: 0.2,
    profile: [[-0.5, 0.1], [-0.5, 0.6], [-0.4, 0.72], [-0.2, 0.98], [0.04, 1], [0.2, 0.9], [0.34, 0.66], [0.5, 0.6], [0.5, 0.1]],
  },
};

export interface CarModel {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  wheelR: number;
  wb: number;
  lengthM: number;
  widthM: number;
  headLights: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
}

const matCache = new Map<string, THREE.Material>();
function mat(key: string, make: () => THREE.Material): THREE.Material {
  let m = matCache.get(key);
  if (!m) {
    m = make();
    matCache.set(key, m);
  }
  return m;
}

export function buildCarModel(car: CarSpec): CarModel {
  const d = DIMS[car.cls];
  const L = d.L;
  const W = d.W;
  const H = d.H;
  const group = new THREE.Group();
  group.name = car.id;

  // --- Gövde: profil -> ekstrüzyon ---
  const shape = new THREE.Shape();
  const pts = d.profile.map(([u, v]) => new THREE.Vector2(u * L, d.base + v * (H - d.base)));
  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, pts[i].y);
  shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: W * 0.86,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.07,
    bevelSegments: 3,
    curveSegments: 4,
  });
  // Ekstrüzyon: x = ileri, y = yükseklik, z = genişlik -> ileri = +Z'ye çevir
  bodyGeo.translate(0, 0, -(W * 0.86) / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  const paint = mat(`paint-${car.color}-${car.cls}`, () =>
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(car.color),
      metalness: 0.55,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    })
  );
  const body = new THREE.Mesh(bodyGeo, paint);
  body.castShadow = true;
  group.add(body);

  // --- Cam (pencere) ---
  const glassPts = [
    [-0.36, 0.7], [-0.14, 0.94], [0.02, 0.98], [0.18, 0.96], [0.28, 0.76],
  ].map(([u, v]) => new THREE.Vector2(u * L, d.base + v * (H - d.base)));
  const gShape = new THREE.Shape();
  gShape.moveTo(glassPts[0].x, glassPts[0].y);
  for (let i = 1; i < glassPts.length; i++) gShape.lineTo(glassPts[i].x, glassPts[i].y);
  gShape.lineTo(glassPts[0].x, glassPts[0].y - 0.12);
  gShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(gShape, { depth: W * 0.9, bevelEnabled: false, curveSegments: 2 });
  glassGeo.translate(0, 0, -(W * 0.9) / 2);
  glassGeo.rotateY(-Math.PI / 2);
  const glass = new THREE.Mesh(
    glassGeo,
    mat("glass", () => new THREE.MeshPhysicalMaterial({ color: 0x0b1020, metalness: 0.9, roughness: 0.05, clearcoat: 1 }))
  );
  group.add(glass);

  // --- Alt şasi / tampon koyu ---
  const under = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.9, 0.18, L * 0.95),
    mat("dark", () => new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.7 }))
  );
  under.position.y = d.base * 0.5;
  group.add(under);

  // --- Farlar ve stop lambaları ---
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6d6 });
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
  const headLights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.05), headMat.clone());
    hl.position.set(s * (W * 0.34), d.base + (H - d.base) * 0.55, L * 0.5 + 0.01);
    group.add(hl);
    headLights.push(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), brakeMat.clone());
    bl.position.set(s * (W * 0.34), d.base + (H - d.base) * 0.6, -L * 0.5 - 0.01);
    group.add(bl);
    brakeLights.push(bl);
  }

  // --- Ön ızgara ---
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.5, 0.2, 0.05),
    mat("grille", () => new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4 }))
  );
  grille.position.set(0, d.base + (H - d.base) * 0.35, L * 0.5 + 0.02);
  group.add(grille);

  // --- Spoiler ---
  if (d.spoiler) {
    const sp = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.9, 0.06, 0.32),
      mat("spoiler", () => new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }))
    );
    sp.position.set(0, d.base + (H - d.base) * 0.85, -L * 0.44);
    group.add(sp);
    for (const s of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), sp.material);
      strut.position.set(s * W * 0.3, d.base + (H - d.base) * 0.75, -L * 0.44);
      group.add(strut);
    }
  }

  // --- Pick-up kasası ---
  if (d.bed) {
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.86, 0.5, L * 0.36),
      mat("bed", () => new THREE.MeshStandardMaterial({ color: 0x2a2d35, roughness: 0.7 }))
    );
    bed.position.set(0, d.base + 0.7, -L * 0.3);
    group.add(bed);
  }

  // --- Tavan bagajı ---
  if (d.roofRack) {
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(W * 0.8, 0.06, L * 0.5),
      mat("rack", () => new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7, roughness: 0.4 }))
    );
    rack.position.set(0, H + 0.04, -L * 0.05);
    group.add(rack);
  }

  // --- Egzoz (performans) ---
  if (car.turbo || d.spoiler) {
    const ex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8),
      mat("exhaust", () => new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 1, roughness: 0.3 }))
    );
    ex.rotation.x = Math.PI / 2;
    ex.position.set(W * 0.2, d.base + 0.12, -L * 0.5 - 0.02);
    group.add(ex);
  }

  // --- Tekerlekler ---
  const wheels: THREE.Object3D[] = [];
  const tireGeo = new THREE.CylinderGeometry(d.wheelR, d.wheelR, 0.26, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(d.wheelR * 0.6, d.wheelR * 0.6, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = mat("tire", () => new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9 }));
  const rimMat = mat("rim", () => new THREE.MeshStandardMaterial({ color: 0xb8c0cc, metalness: 0.9, roughness: 0.25 }));
  const wheelX = W * 0.43;
  const wheelZ = d.wb / 2;
  const positions: [number, number, number][] = [
    [wheelX, d.wheelR, wheelZ],
    [-wheelX, d.wheelR, wheelZ],
    [wheelX, d.wheelR, -wheelZ],
    [-wheelX, d.wheelR, -wheelZ],
  ];
  for (const [x, y, z] of positions) {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(tireGeo, tireMat));
    w.add(new THREE.Mesh(rimGeo, rimMat));
    w.position.set(x, y, z);
    w.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
    });
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    wheels,
    wheelR: d.wheelR,
    wb: d.wb,
    lengthM: L,
    widthM: W,
    headLights,
    brakeLights,
  };
}

// Kamera / ekran için dünya boyutları
export function carBounds(car: CarSpec) {
  const d = DIMS[car.cls];
  return { L: d.L, W: d.W, H: d.H, wb: d.wb, wheelR: d.wheelR };
}
