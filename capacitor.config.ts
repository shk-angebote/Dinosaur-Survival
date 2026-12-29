import type { CapacitorConfig } from '@capacitor/cli';

// Test-App: Die Oberfläche kommt direkt vom eigenen Server (Updates ohne neue APK).
// Zum Testen gegen den eigenen PC: ASHVALE_APP_URL=http://10.0.2.2:3117 (nur für den Android-Emulator).
const url = process.env.ASHVALE_APP_URL || 'https://play.dinosurvival.dpdns.org';

const config: CapacitorConfig = {
  appId: 'com.ashvaletribes.game',
  appName: 'Ashvale Tribes',
  webDir: 'android-shell/www',
  backgroundColor: '#0c0906',
  // Helle Symbole in Status- und Navigationsleiste (dunkles Spiel)
  plugins: { SystemBars: { style: 'DARK', insetsHandling: 'disable' } },
  server: {
    url,
    errorPath: 'index.html',
    cleartext: url.startsWith('http://'),
  },
};

export default config;
