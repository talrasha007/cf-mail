// Local-only entry point. No import from the production Worker.
import type { Env } from '../worker/env.ts';
import { serve } from '../worker/http.ts';
import { receive } from '../worker/storage.ts';
import { seed } from './seed.ts';

export default {
  async email(message, env) {
    await receive(message, env);
  },
  async fetch(request, env) {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(request.url).hostname))
      return new Response('Local preview only', { status: 403 });
    if (new URL(request.url).pathname === '/api/session') await seed(env, new URL(request.url).origin);
    return serve(request, env, async () => 'alex@lumen.studio', true);
  },
} satisfies ExportedHandler<Env>;
