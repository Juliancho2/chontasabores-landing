// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';

// https://astro.build/config
export default defineConfig({
  output: 'static',
  // edgeFunctions en dev exige instalar Deno: lo apagamos para no levantar el
  // servidor local de Edge Functions (solo afecta a `astro dev`, no al build).
  adapter: netlify({
    devFeatures: { images: true, environmentVariables: false, edgeFunctions: false }
  }),
  server: {
    // Permite probar el webhook de Wompi a través de un túnel (ngrok/cloudflared)
    // en `astro dev`. No afecta al build ni a producción.
    allowedHosts: true
  },
  vite: {
    plugins: [tailwindcss()]
  }
});
