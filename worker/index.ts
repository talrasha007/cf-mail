import { authenticate } from './auth.ts';
import type { Env } from './env.ts';
import { serve } from './http.ts';
import { receive } from './storage.ts';

export default {
  async email(message, env) {
    await receive(message, env);
  },
  fetch(request, env) {
    return serve(request, env, () => authenticate(request, env));
  },
} satisfies ExportedHandler<Env>;
