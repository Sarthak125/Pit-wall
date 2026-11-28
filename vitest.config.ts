import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// The push Edge Function (supabase/functions/push) imports packages the Deno way ("npm:name@version"); for its unit
// tests those point at the same packages installed here.
export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: [
        { find: /^npm:web-push@.*$/, replacement: 'web-push' },
        { find: /^npm:@supabase\/supabase-js@.*$/, replacement: '@supabase/supabase-js' },
      ],
    },
  }),
);
