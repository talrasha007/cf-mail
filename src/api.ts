import type { Folder, Mail, Page, Session } from '../shared/mail.ts';

async function fetchMail(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, redirect: 'error' });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error || '请求失败，请刷新页面后重试');
  }
  return response;
}

export async function session(): Promise<Session> {
  return (await fetchMail('/api/session')).json();
}

export async function list(domain: string, folder: Folder, cursor?: string): Promise<Page> {
  const query = cursor ? '?cursor=' + encodeURIComponent(cursor) : '';
  return (await fetchMail('/api/mail/' + domain + '/' + folder + query)).json();
}

export function url(domain: string, mail: Mail) {
  return '/api/mail/' + domain + '/' + mail.folder + '/' + mail.id;
}

export async function important(domain: string, mail: Mail): Promise<Mail> {
  return (
    await fetchMail(url(domain, mail) + '/important', {
      method: 'POST',
      headers: { 'X-Mail-Action': 'important' },
    })
  ).json();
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
      const name = (part.filename || '附件 ' + (i + 1)).replace(
        /[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,
        '_',
      );
      const content = part.content instanceof Uint8Array ? part.content.slice() : part.content;
      const type = rasterType.test(part.mimeType) ? part.mimeType : 'application/octet-stream';
      return {
        name,
        blob: new Blob([content], { type }),
        cid: part.contentId,
        inline: isInlineImage(part),
      };
    }),
  };
}

export function errorMessage(error: unknown) {
  return error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
    ? error.message
    : '请求失败，请检查网络或刷新页面重新登录';
}
