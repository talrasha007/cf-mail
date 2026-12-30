import { Parser } from 'htmlparser2';
import PostalMime, { type Email, type Attachment } from 'postal-mime';

export const rasterType = /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/i;

export function isInlineImage(file: Attachment) {
  return (
    file.related &&
    !!file.contentId &&
    rasterType.test(file.mimeType) &&
    file.disposition !== 'attachment'
  );
}

export function parseMail(raw: ArrayBuffer) {
  return PostalMime.parse(raw, {
    forceRfc822Attachments: true,
    maxNestingDepth: 32,
    maxHeadersSize: 256 * 1024,
    maxPartCount: 300,
  });
}

// Never attach mail HTML to the DOM, including in the preview.
export function bodyText(mail: Pick<Email, 'text' | 'html'>) {
  if (mail.text?.trim()) return mail.text.trim();
  if (!mail.html) return '';
  let hidden = 0;
  const skip = new Set(['head', 'script', 'style', 'template', 'noscript', 'svg']);
  const lines = new Set(['br', 'p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'blockquote']);
  let result = '';
  let link = '';
  new Parser({
    onopentag(name, attrs) {
      if (skip.has(name)) hidden++;
      if (!hidden && name === 'a') {
        link = '';
        if (/^https?:\/\//i.test(attrs.href) && URL.canParse(attrs.href))
          link = new URL(attrs.href).href;
      }
    },
    ontext(value) {
      if (!hidden) result += value.replace(/\s+/g, ' ');
    },
    onclosetag(name) {
      if (skip.has(name)) hidden--;
      if (!hidden && name === 'a' && link) {
        if (!result.endsWith(link)) result += ' (' + link + ')';
        link = '';
      }
      if (!hidden && lines.has(name)) result += '\n';
    },
  }).end(mail.html);
  return result
    .replace(/ +/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim();
}
