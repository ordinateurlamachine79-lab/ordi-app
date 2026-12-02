import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ordiapp.chat',
  appName: 'OrdiApp',
  webDir: 'dist/ordi-app/browser',
  server: {
    url: 'https://ordiapp-30f9f.web.app',
    cleartext: false,
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
};

export default config;