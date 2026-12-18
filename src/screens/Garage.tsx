import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { BRANDS, CARS, CLASS_INFO, carLevel, carPrice, type CarClass, type CarSpec } from "../data/cars";
import { buildCarModel } from "../game/carModel";
import { computeStats } from "../game/physics";
import { buyCar, isUnlocked, levelOf, select, upgrade, upgradeCost, upgradeOf, UPGRADE_KEYS, UPGRADE_LABEL, useGame } from "../store";

const CLASSES: CarClass[] = ["Kompakt", "Sedan", "SUV", "Van", "Pickup", "Spor", "Süper", "Klasik"];

// Döndürülebilir 3B araç görüntüleyici (sürükle ile döndür, bırakınca otomatik döner)
export function CarViewer({ car, className = "" }: { car: CarSpec; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef({ yaw: 0.6, auto: true, drag: false, lastX: 0 });

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, host.clientWidth / host.clientHeight, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x101018, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(5, 8, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x33ccff, 1.2);
    rim.position.set(-6, 3, -5);
    scene.add(rim);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4, 48),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.08 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const model = buildCarModel(car);
    model.group.rotation.order = "YXZ";
    scene.add(model.group);
    // Modeli merkeze al
    const box = new THREE.Box3().setFromObject(model.group);
    const center = box.getCenter(new THREE.Vector3());
    model.group.position.sub(new THREE.Vector3(center.x, 0, center.z));
    const size = box.getSize(new THREE.Vector3());
    const dist = Math.max(size.x, size.z) * 1.25 + 3;
    camera.position.set(dist * 0.8, dist * 0.45, dist * 0.8);
    camera.lookAt(0, size.y * 0.35, 0);

    let raf = 0;
    const s = spinRef.current;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (s.auto && !s.drag) s.yaw += 0.006;
      model.group.rotation.y = s.yaw;
      renderer.render(scene, camera);
    };
    loop();

    const onResize = () => {
      renderer.setSize(host.clientWidth, host.clientHeight);
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      renderer.domElement.remove();
    };
  }, [car]);

  return (
    <div
      ref={hostRef}
      className={`relative cursor-grab touch-none active:cursor-grabbing ${className}`}
      onPointerDown={(e) => {
        const s = spinRef.current;
        s.drag = true;
        s.auto = false;
        s.lastX = e.clientX;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = spinRef.current;
        if (!s.drag) return;
        s.yaw += (e.clientX - s.lastX) * 0.01;
        s.lastX = e.clientX;
      }}
      onPointerUp={() => {
        const s = spinRef.current;
        s.drag = false;
        setTimeout(() => (s.auto = true), 1500);
      }}
      onPointerCancel={() => (spinRef.current.drag = false)}
    />
  );
}

function Bar({ label, value, max, suffix }: { label: string; value: number; max: number; suffix: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-300">
        <span>{label}</span>
        <span className="font-mono text-white">{suffix}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded bg-white/10">
        <div className="h-full rounded bg-gradient-to-r from-cyan-400 to-fuchsia-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Garage({ onBack }: { onBack: () => void }) {
  const game = useGame();
  const [brand, setBrand] = useState("ALL");
  const [cls, setCls] = useState<CarClass | "ALL">("ALL");
  const [q, setQ] = useState("");
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [detailId, setDetailId] = useState<string>(game.selected);
  const [msg, setMsg] = useState<string>("");

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return CARS.filter((c) => {
      if (brand !== "ALL" && c.brand !== brand) return false;
      if (cls !== "ALL" && c.cls !== cls) return false;
      if (onlyOwned && !game.owned.includes(c.id)) return false;
      if (term && !`${c.brand} ${c.model} ${c.year}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [brand, cls, q, onlyOwned, game.owned]);

  const car = CARS.find((c) => c.id === detailId) ?? CARS[0];
  const owned = game.owned.includes(car.id);
  const unlocked = isUnlocked(car, game.xp);
  const price = carPrice(car);
  const up = upgradeOf(car.id);
  const stats = computeStats(car, up);
  const pwr = (stats.hp / stats.mass) * 1000;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2200);
  };

  return (
    <div className="flex h-full w-full flex-col bg-gradient-to-b from-[#07080f] to-[#0d0f1c] text-white">
      {/* Üst bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-2">
        <button onClick={onBack} className="rounded-lg border border-white/20 px-3 py-1.5 text-sm active:scale-95">← Menü</button>
        <h1 className="text-lg font-black tracking-wider text-cyan-300">ARABA GALERİSİ</h1>
        <span className="text-xs text-slate-400">{CARS.length} araç · {game.owned.length} sahip</span>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="rounded-lg bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">₺ {game.money.toLocaleString("tr-TR")}</span>
          <span className="rounded-lg bg-violet-500/20 px-3 py-1 font-bold text-violet-200">Seviye {levelOf(game.xp)}</span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Sol: filtreler + liste */}
        <div className="flex min-h-0 w-[58%] flex-col border-r border-white/10">
          <div className="space-y-2 border-b border-white/10 p-3">
            <div className="flex gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Model ara..."
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-3 py-1.5 text-sm outline-none focus:border-cyan-400"
              />
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-sm outline-none"
              >
                <option value="ALL">Tüm markalar</option>
                {BRANDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-xs text-slate-300">
                <input type="checkbox" checked={onlyOwned} onChange={(e) => setOnlyOwned(e.target.checked)} /> Sahip olduklarım
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", ...CLASSES] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setCls(c)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls === c ? "bg-cyan-400 text-black" : "bg-white/10 text-slate-200"}`}
                >
                  {c === "ALL" ? "Tümü" : CLASS_INFO[c].label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-3 lg:grid-cols-3">
            {list.map((c) => {
              const isOwned = game.owned.includes(c.id);
              const lock = !isUnlocked(c, game.xp);
              const sel = game.selected === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setDetailId(c.id)}
                  className={`group relative overflow-hidden rounded-xl border p-2.5 text-left transition active:scale-[0.98] ${
                    detailId === c.id ? "border-cyan-400 bg-cyan-400/10" : "border-white/10 bg-white/5 hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
                    <span className="truncate text-[10px] font-bold tracking-wider text-slate-400">{c.brand}</span>
                    {c.est && <span className="ml-auto rounded bg-amber-500/20 px-1 text-[9px] text-amber-300">TAHMİNİ</span>}
                  </div>
                  <div className="mt-1 truncate text-sm font-bold">{c.model}</div>
                  <div className="text-[11px] text-slate-400">{c.year} · {c.hp} HP · {c.cls}</div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px]">
                    {isOwned ? (
                      <span className="font-semibold text-emerald-300">{sel ? "✔ SEÇİLİ" : "✔ SAHİP"}</span>
                    ) : lock ? (
                      <span className="text-rose-300">🔒 Seviye {carLevel(c)}</span>
                    ) : (
                      <span className="text-amber-200">₺ {carPrice(c).toLocaleString("tr-TR")}</span>
                    )}
                  </div>
                </button>
              );
            })}
            {list.length === 0 && <div className="col-span-full p-6 text-center text-slate-400">Sonuç yok</div>}
          </div>
        </div>

        {/* Sağ: detay */}
        <div className="flex min-h-0 w-[42%] flex-col overflow-y-auto p-3">
          <div className="relative h-[190px] shrink-0 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-900 to-black">
            <CarViewer car={car} className="h-full w-full" />
            <div className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-slate-400">Sürükleyerek döndür</div>
          </div>

          <div className="mt-3">
            <div className="text-[11px] font-bold tracking-widest text-cyan-300">{car.brand}</div>
            <div className="text-xl font-black">{car.model}</div>
            <div className="text-xs text-slate-400">{car.year} · {CLASS_INFO[car.cls].label} · {CLASS_INFO[car.cls].desc}</div>
            {car.est && (
              <div className="mt-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                Bu aracın teknik değerleri doğrulanamadı; tahmini değerlerdir.
              </div>
            )}
          </div>

          {/* Teknik özellikler */}
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-white/5 p-3 text-xs">
            <Spec k="Model yılı" v={String(car.year)} />
            <Spec k="Motor hacmi" v={car.displacement} />
            <Spec k="Motor" v={car.engine} />
            <Spec k="Yakıt" v={car.fuel} />
            <Spec k="Güç" v={`${car.hp} HP`} />
            <Spec k="Tork" v={`${car.nm} Nm`} />
            <Spec k="Maks. hız" v={`${car.vmax} km/s`} />
            <Spec k="0-100 km/s" v={`${car.zero.toFixed(1)} sn`} />
            <Spec k="Şanzıman" v={car.gearbox} />
            <Spec k="Çekiş" v={car.drive} />
            <Spec k="Ağırlık" v={`${car.mass} kg`} />
            <Spec k="Turbo" v={car.turbo ? "Var" : "Yok"} />
          </div>
          <p className="mt-1 text-[10px] leading-snug text-slate-500">
            Değerler genel kaynaklara dayanan yaklaşık değerlerdir; pazar ve motor versiyonuna göre farklılık gösterebilir.
          </p>

          {/* Oyun performansı */}
          <div className="mt-3 space-y-2 rounded-xl bg-white/5 p-3">
            <Bar label="Güç / ağırlık" value={pwr} max={450} suffix={`${pwr.toFixed(0)} HP/t`} />
            <Bar label="Hızlanma" value={10 / car.zero} max={1.4} suffix={`${car.zero.toFixed(1)} sn`} />
            <Bar label="Maks. hız" value={car.vmax} max={340} suffix={`${car.vmax} km/s`} />
            <Bar label="Tork" value={car.nm} max={1000} suffix={`${car.nm} Nm`} />
          </div>

          {/* Yükseltmeler */}
          {owned && (
            <div className="mt-3 space-y-2 rounded-xl bg-white/5 p-3">
              <div className="text-xs font-bold tracking-wider text-fuchsia-300">YÜKSELTMELER</div>
              {UPGRADE_KEYS.map((k) => {
                const lvl = up[k];
                const cost = upgradeCost(car, lvl);
                return (
                  <div key={k} className="flex items-center gap-2 text-xs">
                    <span className="flex-1">{UPGRADE_LABEL[k]}</span>
                    <span className="flex gap-0.5">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className={`h-2 w-4 rounded ${i < lvl ? "bg-fuchsia-400" : "bg-white/15"}`} />
                      ))}
                    </span>
                    <button
                      disabled={lvl >= 3}
                      onClick={() => flash(upgrade(car.id, k).msg)}
                      className="rounded-md bg-fuchsia-500/30 px-2 py-1 text-[11px] font-semibold disabled:opacity-40 active:scale-95"
                    >
                      {lvl >= 3 ? "MAKS" : `₺${cost.toLocaleString("tr-TR")}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Eylemler */}
          <div className="sticky bottom-0 mt-3 flex items-center gap-2 bg-gradient-to-t from-[#0d0f1c] to-transparent pt-2">
            {owned ? (
              <button
                onClick={() => {
                  select(car.id);
                  flash("Araç seçildi");
                }}
                disabled={game.selected === car.id}
                className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 font-bold disabled:opacity-50 active:scale-95"
              >
                {game.selected === car.id ? "SEÇİLİ ARAÇ" : "ARACI SEÇ"}
              </button>
            ) : unlocked ? (
              <button
                onClick={() => flash(buyCar(car.id).msg)}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-2.5 font-bold active:scale-95"
              >
                SATIN AL · ₺{price.toLocaleString("tr-TR")}
              </button>
            ) : (
              <div className="flex-1 rounded-xl border border-rose-400/30 bg-rose-500/10 py-2.5 text-center text-sm font-bold text-rose-300">
                🔒 KİLİTLİ · Seviye {carLevel(car)} gerekli
              </div>
            )}
          </div>
          {msg && <div className="mt-2 text-center text-sm text-cyan-300">{msg}</div>}
        </div>
      </div>
    </div>
  );
}

function Spec({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2 border-b border-white/5 py-0.5">
      <span className="text-slate-400">{k}</span>
      <span className="text-right font-semibold text-white">{v}</span>
    </div>
  );
}
