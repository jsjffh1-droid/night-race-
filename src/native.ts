import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import { ScreenOrientation } from "@capacitor/screen-orientation";

// Capacitor (Android) entegrasyonu. Tarayıcıda hepsi sessizce atlanır.

export const isNative = () => Capacitor.isNativePlatform();

export async function initNative(): Promise<void> {
  if (!isNative()) return;
  try {
    await ScreenOrientation.lock({ orientation: "landscape" });
  } catch {
    /* kilit desteklenmiyorsa AndroidManifest ayarı devreye girer */
  }
  try {
    await StatusBar.setOverlaysWebView({ overlay: true });
    await StatusBar.hide();
  } catch {
    /* yok say */
  }
  try {
    await SplashScreen.hide({ fadeOutDuration: 300 });
  } catch {
    /* yok say */
  }
}

// Android geri tuşu. Dönen fonksiyon dinleyiciyi kaldırır.
export function onBackButton(cb: () => void): () => void {
  if (!isNative()) return () => undefined;
  let handle: { remove: () => Promise<void> } | null = null;
  let disposed = false;
  void CapApp.addListener("backButton", () => cb()).then((h) => {
    if (disposed) void h.remove();
    else handle = h;
  });
  return () => {
    disposed = true;
    void handle?.remove();
  };
}
