import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lifeos.commandcenter',
  appName: 'Kendra',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
