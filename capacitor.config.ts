import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ourlittleuniverse.app',
  appName: 'Our Little Universe',
  webDir: 'dist',
  backgroundColor: '#080808',
  android: {
    backgroundColor: '#080808',
  },
  ios: {
    contentInset: 'automatic',
  },
  plugins: {
    LocalNotifications: {
      presentationOptions: ['banner', 'list'],
    },
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
};

export default config;
