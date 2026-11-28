// The push Edge Function (supabase/functions/push) imports packages the Deno way. For type checking its tests, those
// names stand for the same packages installed here (vitest.config.ts maps them the same way at run time).
declare module 'npm:web-push@3.6.7' {
  import webpush from 'web-push';
  export default webpush;
}
declare module 'npm:@supabase/supabase-js@2' {
  export * from '@supabase/supabase-js';
}
