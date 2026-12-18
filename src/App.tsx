import { useEffect, useState, type ReactNode } from "react";
import Race, { type MultiInfo } from "./game/Race";
import Garage, { CarViewer } from "./screens/Garage";
import Multiplayer from "./screens/Multiplayer";
import { getSelectedCar, levelOf, rewardRace, update, useGame } from "./store";
import { CLASS_INFO } from "./data/cars";
import { CARS } from "./data/cars";
import { initNative, onBackButton } from "./native";

type Screen = "menu" | "garage" | "multi" | "race";

interface RaceCfg {
  mode: "solo" | "multi";
  multi?: MultiInfo;
}

const LAPS_SOLO = 3;

// Yatay (landscape) zorunluluğu: dikey modda uyarı ekranı
function useLandscape() {
  const q = () => window.matchMedia("(orientation: portrait) and (max-width: 900px)").matches;
  const [portrait, setPortrait] = useState(q());
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait) and (max-width: 900px)");
    const h = () => setPortrait(mq.matches);
    mq.addEventListener?.("change", h);
    window.addEventListener("resize", h);
    return () => {
      mq.removeEventListener?.("change", h);
      window.removeEventListener("resize", h);
    };
  }, []);
  return portrait;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [raceCfg, setRaceCfg] = useState<RaceCfg | null>(null);
  const [lastReward, setLastReward] = useState<string>("");
  const game = useGame();
  const portrait = useLandscape();
  const car = getSelectedCar();

  useEffect(() => {
    void initNative();
    const off = onBackButton(() => {
      setScreen((s) => {
        if (s === "race") return "menu";
        if (s === "menu") return s;
        return "menu";
      });
    });
    return off;
  }, []);

  // Yarış ekranında geri tuşu: çıkış (menü)
  const exitRace = () => {
    setRaceCfg(null);
    setScreen(raceCfg?.mode === "multi" ? "multi" : "menu");
  };

  if (screen === "race" && raceCfg) {
    return (
      <div className="fixed inset-0 bg-black">
        <Race
          mode={raceCfg.mode}
          car={car}
          upgrades={game.upgrades[car.id] ?? { engine: 0, tires: 0, weight: 0 }}
          laps={raceCfg.multi?.laps ?? LAPS_SOLO}
          playerName={game.name}
          multi={raceCfg.multi}
          onExit={exitRace}
          onSoloFinish={(pos, total, timeMs) => {
            const r = rewardRace(pos, total, raceCfg.multi?.laps ?? LAPS_SOLO);
            setLastReward(`Sıra ${pos}/${total} · ${(timeMs / 1000).toFixed(2)} sn · +₺${r.money.toLocaleString("tr-TR")} · +${r.xp} XP`);
          }}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#06070d] text-white">
      {screen === "menu" && (
        <Menu
          car={car}
          lastReward={lastReward}
          onSolo={() => {
            setRaceCfg({ mode: "solo" });
            setScreen("race");
          }}
          onMulti={() => setScreen("multi")}
          onGarage={() => setScreen("garage")}
        />
      )}
      {screen === "garage" && <Garage onBack={() => setScreen("menu")} />}
      {screen === "multi" && (
        <Multiplayer
          onBack={() => setScreen("menu")}
          onRaceStart={(info) => {
            setRaceCfg({ mode: "multi", multi: info });
            setScreen("race");
          }}
        />
      )}

      {portrait && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/95 p-8 text-center">
          <div className="animate-[spin_2.4s_linear_infinite] text-6xl">📱</div>
          <div className="text-xl font-bold text-cyan-300">Telefonunu yatay çevir</div>
          <div className="text-sm text-slate-400">NIGHT RACE yalnızca yatay (landscape) modda oynanır.</div>
        </div>
      )}
    </div>
  );
}

function Menu({
  car,
  lastReward,
  onSolo,
  onMulti,
  onGarage,
}: {
  car: ReturnType<typeof getSelectedCar>;
  lastReward: string;
  onSolo: () => void;
  onMulti: () => void;
  onGarage: () => void;
}) {
  const game = useGame();
  const level = levelOf(game.xp);
  const nextXp = level * 500;
  const pct = Math.min(100, ((game.xp - (level - 1) * 500) / 500) * 100);
  const [editing, setEditing] = useState(false);
  const [vol, setVol] = useState(game.volume);

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {/* Arka plan */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#1b1040_0%,_#06070d_60%)]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(to_top,rgba(0,229,255,0.15),transparent)]" />
      <div className="absolute -left-40 top-10 h-96 w-96 rounded-full bg-fuchsia-600/20 blur-3xl" />
      <div className="absolute -right-20 bottom-0 h-96 w-96 rounded-full bg-cyan-500/20 blur-3xl" />

      {/* Sol: başlık ve butonlar */}
      <div className="relative z-10 flex w-[46%] flex-col justify-center gap-5 pl-10 pr-4">
        <div>
          <div className="text-xs font-bold tracking-[0.5em] text-cyan-300/80">GECE YARIŞI</div>
          <h1 className="text-6xl font-black italic leading-none tracking-tight drop-shadow-[0_0_25px_rgba(0,229,255,0.6)]">
            <span className="text-white">NIGHT</span>{" "}
            <span className="bg-gradient-to-r from-cyan-300 via-fuchsia-400 to-amber-300 bg-clip-text text-transparent">RACE</span>
          </h1>
          <div className="mt-2 text-xs text-slate-400">{CARS.length} araç · Dizel, benzin, hibrit, elektrik · Çevrimiçi yarış</div>
        </div>

        <div className="flex flex-col gap-2.5">
          <MenuBtn primary onClick={onSolo}>TEK OYUNCU YARIŞ</MenuBtn>
          <MenuBtn onClick={onMulti}>ÇOK OYUNCULU (2–8)</MenuBtn>
          <MenuBtn onClick={onGarage}>ARABA GALERİSİ</MenuBtn>
        </div>

        {lastReward && <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">Son yarış: {lastReward}</div>}

        <div className="flex items-center gap-4 text-xs text-slate-300">
          <div>
            <div className="text-slate-500">SÜRÜCÜ</div>
            {editing ? (
              <input
                autoFocus
                defaultValue={game.name}
                maxLength={16}
                onBlur={(e) => {
                  update({ name: e.target.value.trim().slice(0, 16) || "Sürücü" });
                  setEditing(false);
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="w-32 rounded border border-white/20 bg-black/40 px-2 py-0.5 text-sm text-white outline-none"
              />
            ) : (
              <button onClick={() => setEditing(true)} className="font-bold text-white underline-offset-2 hover:underline">{game.name} ✎</button>
            )}
          </div>
          <div>
            <div className="text-slate-500">BAKİYE</div>
            <div className="font-bold text-emerald-300">₺ {game.money.toLocaleString("tr-TR")}</div>
          </div>
          <div className="min-w-[120px] flex-1">
            <div className="flex justify-between text-slate-500"><span>SEVİYE {level}</span><span>{game.xp}/{nextXp} XP</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full bg-gradient-to-r from-violet-400 to-cyan-400" style={{ width: `${pct}%` }} /></div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>🔊</span>
          <input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => { setVol(parseFloat(e.target.value)); update({ volume: parseFloat(e.target.value) }); }} className="w-40 accent-cyan-400" />
        </div>
      </div>

      {/* Sağ: seçili araç */}
      <div className="relative z-10 flex w-[54%] flex-col justify-center pr-10">
        <div className="relative h-[62%] rounded-3xl border border-white/10 bg-gradient-to-b from-white/5 to-transparent">
          <CarViewer car={car} className="h-full w-full" />
          <div className="pointer-events-none absolute left-5 top-4">
            <div className="text-[11px] font-bold tracking-widest text-cyan-300">SEÇİLİ ARAÇ</div>
            <div className="text-2xl font-black">{car.brand} <span className="text-slate-200">{car.model}</span></div>
            <div className="text-xs text-slate-400">{car.year} · {CLASS_INFO[car.cls].label} · {car.hp} HP · {car.vmax} km/s</div>
          </div>
          <div className="pointer-events-none absolute bottom-3 right-5 text-[10px] text-slate-500">Sürükle · döndür</div>
        </div>
        <div className="mt-2 text-center text-[11px] text-slate-500">Araç değiştirmek için GALERİ'ye gir ve bir araç seç.</div>
      </div>
    </div>
  );
}

function MenuBtn({ children, onClick, primary }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`group relative w-[min(380px,100%)] overflow-hidden rounded-xl px-6 py-3 text-left text-sm font-black tracking-widest transition active:scale-[0.98] ${
        primary
          ? "bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-black shadow-[0_0_30px_rgba(0,229,255,0.35)]"
          : "border border-white/15 bg-white/5 text-white hover:border-cyan-400/60"
      }`}
    >
      {children}
      <span className="absolute right-4 top-1/2 -translate-y-1/2 opacity-60 transition group-hover:translate-x-1">▶</span>
    </button>
  );
}
