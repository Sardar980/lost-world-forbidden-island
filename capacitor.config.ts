import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mobeendigitalsolutions.lostworld',
  appName: 'Lost World: The Forbidden Island',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#050908',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
