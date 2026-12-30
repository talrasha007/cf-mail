import { errors, type ErrorCode, reasons } from '../shared/locale.ts';
import { language } from './language.svelte.ts';
import type { Folder, Mail, Page, Session, IdPage } from '../shared/mail.ts';

class RequestError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode) {
    super(code);
    this.code = code;
  }
}

async function fetchMail(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set('Accept-Language', language.current);
  const response = await fetch(path, { ...init, headers, redirect: 'error' });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const code = problem?.code;
    throw new RequestError(
      typeof code === 'string' && Object.hasOwn(errors, code) ? (code as ErrorCode) : 'network',
    );
  }
  return response;
}

export async function session(): Promise<Session> {
  return (await fetchMail('/api/session')).json();
}

// Early archives used localized placeholders in the summary. Leave actual message content alone.
function normalize(mail: Mail) {
  if (Object.values(reasons).some((reason) => reason.zh === mail.reason)) {
    if (mail.subject === '（无主题）') mail.subject = '';
    if (mail.from === '（未知发件人）') mail.from = '';
    if (mail.preview === '打开邮件查看原文') {
      mail.previewUnavailable = true;
      mail.preview = '';
    }
  }
  return mail;
}

export async function listIds(domain: string, folder: Folder, cursor: string): Promise<IdPage> {
  return (
    await fetchMail(
      '/api/mail/' + domain + '/' + folder + '?ids=1&cursor=' + encodeURIComponent(cursor),
    )
  ).json();
}

export async function list(domain: string, folder: Folder, cursor?: string): Promise<Page> {
  const query = cursor ? '?cursor=' + encodeURIComponent(cursor) : '';
  const page: Page = await (await fetchMail('/api/mail/' + domain + '/' + folder + query)).json();
  page.messages.forEach(normalize);
  return page;
}

export function url(domain: string, mail: Mail) {
  return '/api/mail/' + domain + '/' + mail.folder + '/' + mail.id;
}

export async function important(domain: string, mail: Mail): Promise<Mail> {
  const response = await fetchMail(url(domain, mail) + '/important', {
    method: 'POST',
    headers: { 'X-Mail-Action': 'important' },
  });
  return normalize(await response.json());
}

export async function read(domain: string, mail: Mail, signal: AbortSignal) {
  const [response, { parseMail, bodyText, rasterType, isInlineImage }, { authenticatedSender }] =
    await Promise.all([
      fetchMail(url(domain, mail), { signal }),
      import('../shared/mime.ts'),
      import('./image-policy.ts'),
    ]);
  const data = await parseMail(await response.arrayBuffer());
  return {
    text: bodyText(data),
    html: data.html?.trim(),
    verified: data.html ? authenticatedSender(data) : null,
    subject: data.subject || mail.subject,
    messageId: data.messageId,
    name: data.from?.name || mail.name,
    from: data.from?.address || mail.from,
    files: data.attachments.map((part, i) => {
      const name = (part.filename || '').replace(
        /[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,
        '_',
      );
      const content = part.content instanceof Uint8Array ? part.content.slice() : part.content;
      const type = rasterType.test(part.mimeType) ? part.mimeType : 'application/octet-stream';
      return {
        name,
        index: i + 1,
        blob: new Blob([content], { type }),
        cid: part.contentId,
        inline: isInlineImage(part),
      };
    }),
  };
}

export function errorCode(error: unknown, fallback: ErrorCode = 'network'): ErrorCode {
  return error instanceof RequestError ? error.code : fallback;
}
