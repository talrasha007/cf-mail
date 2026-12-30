import { readFileSync, writeFileSync } from 'node:fs';
import { parse, type ParseError } from 'jsonc-parser';
import { csv } from '../shared/mail.ts';

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error('Missing GitHub secret: ' + name);
  return value;
}

const team = required('ACCESS_TEAM').toLowerCase();
if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(team)) throw new Error('Invalid ACCESS_TEAM');
const emails = csv(required('ALLOWED_EMAILS'));
if (!emails.length || !emails.every((email) => /^[^\s@*]+@[^\s@*]+$/.test(email)))
  throw new Error('ALLOWED_EMAILS must contain exact email addresses');

const secrets = {
  ACCESS_TEAM: team,
  ACCESS_AUD: required('ACCESS_AUD'),
  ALLOWED_EMAILS: emails.join(','),
};

const errors: ParseError[] = [];
const config = parse(readFileSync('wrangler.jsonc', 'utf8'), errors, { allowTrailingComma: true });
if (errors.length || config?.main !== 'worker/index.ts') throw new Error('Invalid production template');

// Omit addresses entirely. An empty array would remove Worker-managed mail rules.
delete config.addresses;
delete config.routes;
delete config.route;
// Supply Access bindings as encrypted secrets. Preserve optional
// sender lists managed in the Cloudflare dashboard across deployments.
delete config.vars;
config.keep_vars = true;
config.secrets = { required: Object.keys(secrets) };

const options = { mode: 0o600, flag: 'wx' };
writeFileSync('wrangler.production.jsonc', JSON.stringify(config), options);
writeFileSync('.secrets.json', JSON.stringify(secrets), options);
