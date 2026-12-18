import { useSyncExternalStore } from "react";
import { CARS, carLevel, carPrice, type CarSpec } from "./data/cars";
import type { Upgrades } from "./game/physics";

// Kalıcı oyuncu verisi (localStorage). Sunucu tarafında hesap saklanmaz;
// çok oyunculu profil bilgisi (ad + id) sunucuya gönderilir.

export interface GameState {
  playerId: string;
  name: string;
  money: number;
  xp: number;
  owned: string[];
  selected: string;
  upgrades: Record<string, Upgrades>;
  races: number;
  wins: number;
  serverUrl: string;
  volume: number; // 0-1
  friendCode: string;
  friends: { code: string; name: string }[];
  lastRoom: string; // yeniden bağlanma için
}

const KEY = "nightrace.v1";
const DEFAULT_SERVER =
  (import.meta.env.VITE_SERVER_URL as string | undefined) ?? "http://localhost:3001";

function uid(len = 12) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function findId(brand: string, model: string): string {
  return CARS.find((c) => c.brand === brand && c.model === model)?.id ?? CARS[0].id;
}

function initial(): GameState {
  const starter = [findId("HONDA", "Civic FD6 1.6i VTEC"), findId("VOLKSWAGEN", "Polo 6R 1.6 TDI")];
  return {
    playerId: uid(16),
    name: "Sürücü" + Math.floor(Math.random() * 9000 + 1000),
    money: 25000,
    xp: 0,
    owned: starter,
    selected: starter[0],
    upgrades: {},
    races: 0,
    wins: 0,
    serverUrl: DEFAULT_SERVER,
    volume: 0.7,
    friendCode: uid(6).toUpperCase(),
    friends: [],
    lastRoom: "",
  };
}

function load(): GameState {
  const base = initial();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    return { ...base, ...parsed };
  } catch {
    return base;
  }
}

let state: GameState = load();
const listeners = new Set<() => void>();

function emit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* depolama dolu */
  }
  listeners.forEach((l) => l());
}

export function getState(): GameState {
  return state;
}

export function update(patch: Partial<GameState> | ((s: GameState) => Partial<GameState>)) {
  const p = typeof patch === "function" ? patch(state) : patch;
  state = { ...state, ...p };
  emit();
}

export function useGame(): GameState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

// ---- Seviye ----
export function levelOf(xp: number): number {
  return 1 + Math.floor(xp / 500);
}

export function isUnlocked(car: CarSpec, xp: number): boolean {
  return levelOf(xp) >= carLevel(car);
}

// ---- Satın alma / yükseltme ----
export function buyCar(id: string): { ok: boolean; msg: string } {
  const car = CARS.find((c) => c.id === id);
  if (!car) return { ok: false, msg: "Araç bulunamadı" };
  if (state.owned.includes(id)) return { ok: false, msg: "Zaten sahipsin" };
  if (!isUnlocked(car, state.xp)) return { ok: false, msg: `Seviye ${carLevel(car)} gerekli` };
  const price = carPrice(car);
  if (state.money < price) return { ok: false, msg: "Yetersiz bakiye" };
  update((s) => ({ money: s.money - price, owned: [...s.owned, id] }));
  return { ok: true, msg: "Satın alındı" };
}

export function select(id: string) {
  update({ selected: id });
}

export function upgradeCost(car: CarSpec, level: number): number {
  return Math.round((2500 * (level + 1) * (level + 1) * (carPrice(car) / 20000 + 0.5)) / 100) * 100;
}

export const UPGRADE_KEYS = ["engine", "tires", "weight"] as const;
export const UPGRADE_LABEL: Record<(typeof UPGRADE_KEYS)[number], string> = {
  engine: "Motor (güç & tork)",
  tires: "Lastik (tutuş)",
  weight: "Hafifletme (kütle)",
};

export function upgradeOf(id: string): Upgrades {
  return state.upgrades[id] ?? { engine: 0, tires: 0, weight: 0 };
}

export function upgrade(id: string, key: (typeof UPGRADE_KEYS)[number]): { ok: boolean; msg: string } {
  const car = CARS.find((c) => c.id === id);
  if (!car) return { ok: false, msg: "Araç yok" };
  const up = upgradeOf(id);
  if (up[key] >= 3) return { ok: false, msg: "Maksimum seviye" };
  const cost = upgradeCost(car, up[key]);
  if (state.money < cost) return { ok: false, msg: "Yetersiz bakiye" };
  update((s) => ({
    money: s.money - cost,
    upgrades: { ...s.upgrades, [id]: { ...up, [key]: up[key] + 1 } },
  }));
  return { ok: true, msg: "Yükseltildi" };
}

// Yarış sonucu ödülü
export function rewardRace(position: number, total: number, laps: number) {
  const base = 1200 * laps;
  const posBonus = Math.max(0, total - position) * 400;
  const money = base + posBonus;
  const xp = 150 + Math.max(0, total - position) * 60;
  update((s) => ({
    money: s.money + money,
    xp: s.xp + xp,
    races: s.races + 1,
    wins: s.wins + (position === 1 ? 1 : 0),
  }));
  return { money, xp };
}

export function getSelectedCar(): CarSpec {
  return CARS.find((c) => c.id === state.selected) ?? CARS[0];
}
