import { folders, validDomain, type Folder, type Session } from '../shared/mail.ts';
import { listDomains, listMail, openMail, toggleImportant, validId } from './storage.ts';
import { type Env, HttpError } from './env.ts';

async function route(request: Request, env: Env, email: string, demo: boolean) {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (request.method === 'GET' && pathname === '/api/session')
    return Response.json({ email, domains: await listDomains(env.EMAIL), demo } satisfies Session);
  // This is an empty, sandboxed document. Message bytes never enter the response.
  if (request.method === 'GET' && pathname === '/api/reader') {
    return new Response(
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
      <style>
        body{margin:0;display:flow-root;font:15px/1.75 system-ui,'PingFang SC','Noto Sans SC','Microsoft YaHei',sans-serif;color:#303e55;overflow-wrap:anywhere}
        table,img,td,th,div{max-width:100%!important;box-sizing:border-box}
        img{height:auto!important;vertical-align:middle}
        img:not([src]){display:none!important}
        a{color:#2563db}
        html.dark{color-scheme:dark;background:#101827}
        .dark body{color:#d0dbeb}
        .dark body *{color:inherit!important;background-color:transparent!important;border-color:#435169!important}
        .dark body a{color:#90baff!important}
        .dark body mark{background-color:#624b24!important}
        pre{white-space:pre-wrap}body>:first-child{margin-top:0}body>:last-child{margin-bottom:0}
      </style></head><body></body></html>`,
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
  const match = /^\/api\/mail\/([^/]+)\/([^/]+)(?:\/([^/]+)(\/important)?)?$/.exec(pathname);
  if (!match) throw new HttpError(404, '接口不存在');
  const [, domain, name, id, move] = match;
  const folder = name as Folder;
  if (!validDomain(domain) || !folders.includes(folder) || (id && !validId(id)))
    throw new HttpError(400, '域名、文件夹或邮件编号无效');
  if (request.method === 'GET' && !id)
    return Response.json(
      await listMail(env.EMAIL, domain, folder, searchParams.get('cursor') || undefined),
    );
  if (request.method === 'GET' && !move) {
    const object = await openMail(env.EMAIL, domain + '/' + folder + '/' + id + '.eml');
    return new Response(object.body, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="' + id + '.eml"',
      },
    });
  }
  if (request.method === 'POST' && move) {
    if (
      request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('X-Mail-Action') !== 'important'
    )
      throw new HttpError(403, '仅允许本站操作');
    return Response.json(await toggleImportant(env.EMAIL, domain, folder, id));
  }
  throw new HttpError(405, '请求方式无效');
}

export async function serve(request: Request, env: Env, identity: () => Promise<string>, demo = false) {
  let response: Response;
  try {
    const email = await identity();
    response = await route(request, env, email, demo);
  } catch (error) {
    if (error instanceof HttpError)
      response = Response.json({ error: error.message }, { status: error.status });
    else {
      console.error('Mailbox request failed', error instanceof Error ? error.name : 'Unknown error');
      response = Response.json({ error: '邮箱服务暂时不可用，请稍后重试' }, { status: 500 });
    }
  }
  const out = new Response(response.body, response);
  out.headers.set('Cache-Control', 'private, no-store');
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('Referrer-Policy', 'no-referrer');
  const frame = response.ok && new URL(request.url).pathname === '/api/reader';
  out.headers.set('X-DNS-Prefetch-Control', 'off');
  out.headers.set(
    'Content-Security-Policy',
    frame
      ? "default-src 'none'; img-src " +
          (demo ? "'self' " : '') +
          "blob: data: https:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'; sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      : "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  );
  return out;
}
