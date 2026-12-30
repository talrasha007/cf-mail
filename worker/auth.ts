import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { csv } from '../shared/mail.ts';
import { type Env, HttpError } from './env.ts';

let cache: { issuer: string; keys: JWTVerifyGetKey } | undefined;

function signingKeys(issuer: string) {
  if (cache?.issuer !== issuer) {
    cache = { issuer, keys: createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs')) };
  }
  return cache.keys;
}

export async function authenticate(request: Request, env: Env, getKeys = signingKeys) {
  const team = env.ACCESS_TEAM?.trim().toLowerCase();
  const audience = env.ACCESS_AUD?.trim();
  const allowed = csv(env.ALLOWED_EMAILS);
  if (!team || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(team) || !audience || !allowed.length)
    throw new HttpError(503, '尚未配置 Cloudflare Access 或邮箱白名单');
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) throw new HttpError(401, '请通过 Cloudflare Access 登录');
  const issuer = 'https://' + team + '.cloudflareaccess.com';
  let email: unknown;
  try {
    const { payload } = await jwtVerify(token, getKeys(issuer), {
      algorithms: ['RS256'],
      audience,
      issuer,
      requiredClaims: ['exp', 'email'],
    });
    email = payload.email;
  } catch {
    throw new HttpError(401, '登录已失效，请刷新页面重新登录');
  }
  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+$/.test(email) ||
    !allowed.includes(email.toLowerCase())
  )
    throw new HttpError(403, '此账号不在邮箱白名单中');
  return email.toLowerCase();
}
