import type { CapacitorConfig } from "@capacitor/cli";

// NIGHT RACE - Capacitor (Android) yapılandırması
// Web derlemesi (dist/index.html) Android uygulamasının içine gömülür.
const config: CapacitorConfig = {
  appId: "com.nightrace.game",
  appName: "NIGHT RACE",
  webDir: "dist",
  backgroundColor: "#06070d",
  android: {
    backgroundColor: "#06070d",
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: "https",
    cleartext: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      launchAutoHide: false,
      backgroundColor: "#06070d",
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#06070d",
      overlaysWebView: true,
    },
  },
};

export default config;
