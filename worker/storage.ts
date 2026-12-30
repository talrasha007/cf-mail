import { decodeWords, type Email } from 'postal-mime';
import {
  validDomain,
  retention,
  type Summary,
  type Mail,
  type Folder,
  type Page,
  type IdPage,
} from '../shared/mail.ts';
import { parseMail, bodyText, isInlineImage } from '../shared/mime.ts';
import { classify } from './classify.ts';
import { type Env, HttpError } from './env.ts';

const MAX_DATE = 9999999999999;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function listDomains(bucket: R2Bucket): Promise<string[]> {
  const names = new Set<string>();
  let cursor: string | undefined;
  do {
    const page: R2Objects = await bucket.list({ delimiter: '/', cursor });
    for (const prefix of page.delimitedPrefixes) {
      const domain = prefix.slice(0, -1);
      if (prefix.endsWith('/') && validDomain(domain)) names.add(domain);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return [...names].sort();
}

export function mailId(received: number) {
  // R2 sorts lexically. Reverse the timestamp, preserving receipt order across moves.
  return String(MAX_DATE - received).padStart(13, '0') + '-' + crypto.randomUUID();
}

export function validId(id: string) {
  return /^\d{13}-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
}

function clipped(text: string, bytes: number) {
  const clean = text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
  const data = encoder.encode(clean.slice(0, bytes + 1));
  return data.length <= bytes
    ? clean
    : decoder.decode(data.slice(0, bytes - 3)).replace(/�$/, '') + '…';
}

// Keep metadata within a conservative 2 KiB budget, including JSON escaping and base64.
export function encodeSummary(summary: Summary) {
  const limits = { name: 100, subject: 300, from: 254, envelopeFrom: 254, to: 254, preview: 220 };
  const trimmed = { ...summary };
  for (let scale = 1; scale > 0.05; scale /= 2) {
    for (const key of Object.keys(limits) as (keyof typeof limits)[])
      if (summary[key] !== undefined)
        trimmed[key] = clipped(summary[key], Math.floor(limits[key] * scale));
    const bytes = encoder.encode(JSON.stringify(trimmed));
    if (bytes.length <= 1380) return btoa(String.fromCharCode(...bytes));
  }
  throw new Error('Invalid summary size');
}

function describe(object: R2Object, folder: Folder): Mail {
  const data = object.customMetadata?.summary;
  if (!data) throw new Error('Missing mail metadata');
  const summary: Summary = JSON.parse(
    decoder.decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))),
  );
  const id = object.key.split('/')[2].slice(0, -4);
  const days = retention[folder];
  return {
    ...summary,
    id,
    folder,
    received: MAX_DATE - Number(id.slice(0, 13)),
    expires: days ? object.uploaded.getTime() + days * 86400000 : null,
    size: object.size,
  };
}

type Envelope = Pick<ForwardableEmailMessage, 'from' | 'to' | 'headers' | 'raw' | 'setReject'>;

export async function receive(message: Envelope, env: Env, received = Date.now()) {
  const at = message.to.lastIndexOf('@');
  const domain = message.to.slice(at + 1).toLowerCase();
  if (at <= 0 || !validDomain(domain)) {
    message.setReject('Invalid recipient domain');
    return;
  }
  const raw = await new Response(message.raw).arrayBuffer();
  let parsed: Email | undefined;
  let subject = message.headers.get('subject') || '';
  let preview = '';
  try {
    // Large messages are parsed in the browser on demand to bound Worker memory.
    if (raw.byteLength <= 2 * 1024 * 1024) parsed = await parseMail(raw);
    subject = parsed?.subject || decodeWords(subject);
    if (parsed) preview = bodyText(parsed).replace(/\s+/g, ' ');
  } catch {
    // A parser failure must not discard the original.
  }
  const verdict = classify(message.from, message.headers, subject, env);
  const summary = encodeSummary({
    ...verdict,
    subject,
    name: parsed?.from?.name || '',
    from: parsed?.from?.address || message.from,
    to: message.to,
    envelopeFrom: message.from,
    preview,
    previewUnavailable: !parsed,
    attachments: parsed
      ? parsed.attachments.some((file) => !isInlineImage(file))
      : /multipart\/mixed/i.test(message.headers.get('content-type') || ''),
  });
  const key = domain + '/' + verdict.category + '/' + mailId(received) + '.eml';
  await env.EMAIL.put(key, raw, {
    httpMetadata: { contentType: 'message/rfc822' },
    customMetadata: { summary, next: mailId(received) },
  });
  return key;
}

// Unread state is browser-local. For the remaining pages, send only IDs, never message bodies.
export async function listIds(
  bucket: R2Bucket,
  domain: string,
  folder: Folder,
  cursor: string,
): Promise<IdPage> {
  const prefix = domain + '/' + folder + '/';
  const result = await bucket.list({ prefix, cursor, limit: 1000, include: ['customMetadata'] });
  const ids = result.objects
    .filter((obj) => isMail(obj, prefix))
    .map((obj) => obj.key.slice(prefix.length, -4));
  return { ids, cursor: result.truncated ? result.cursor : undefined };
}

function isMail(obj: R2Object, prefix: string) {
  return (
    obj.key.startsWith(prefix) &&
    obj.key.endsWith('.eml') &&
    validId(obj.key.slice(prefix.length, -4)) &&
    !!obj.customMetadata?.summary
  );
}

export async function listMail(
  bucket: R2Bucket,
  domain: string,
  folder: Folder,
  cursor?: string,
): Promise<Page> {
  const prefix = domain + '/' + folder + '/';
  const result = await bucket.list({ prefix, limit: 50, cursor, include: ['customMetadata'] });
  const messages = result.objects
    .filter((obj) => isMail(obj, prefix))
    .map((obj) => describe(obj, folder));
  return { messages, cursor: result.truncated ? result.cursor : undefined };
}

export async function openMail(bucket: R2Bucket, key: string) {
  const object = await bucket.get(key);
  if (!object || !object.customMetadata?.summary) throw new HttpError(404, 'missing');
  return object;
}

export async function toggleImportant(bucket: R2Bucket, domain: string, folder: Folder, id: string) {
  const source = await openMail(bucket, domain + '/' + folder + '/' + id + '.eml');
  const { summary, next } = source.customMetadata!;
  const mail = describe(source, folder);
  const destination = folder === 'important' ? mail.category : 'important';
  if (!validId(next) || !['inbox', 'suspect', 'spam', 'important'].includes(destination))
    throw new HttpError(409, 'metadata');
  // Stable per-source destination makes simultaneous moves converge. Never reuse the old
  // key on undo, so a delayed delete from a previous move cannot erase the restored mail.
  const key = domain + '/' + destination + '/' + next + '.eml';
  const created = await bucket.put(key, source.body, {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: source.httpMetadata,
    customMetadata: { summary, next: mailId(mail.received), previous: id },
  });
  const copy = created ?? (await bucket.head(key));
  if (
    !copy ||
    copy.customMetadata?.previous !== id ||
    copy.size !== source.size ||
    copy.etag !== source.etag
  )
    throw new HttpError(409, 'move');
  await bucket.delete(source.key);
  return describe(copy, destination);
}
