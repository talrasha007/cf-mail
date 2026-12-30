import { Parser } from 'htmlparser2';

export interface InlineFile {
  cid?: string;
  blob: Blob;
}

// Only construct known HTML elements and set individual attributes. The original
// markup never enters innerHTML, srcdoc or a browser HTML parser.
const elements = new Set(
  'a abbr address article aside b bdi bdo blockquote br caption center cite code col colgroup dd del div dl dt em figcaption figure font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li main mark ol p pre q s samp section small span strike strong sub sup table tbody td tfoot th thead tr u ul var wbr'.split(
    ' ',
  ),
);
const skip = new Set(
  'head script style title svg math iframe object embed template noscript video audio canvas'.split(
    ' ',
  ),
);
const styles = new Set(
  'color background-color font-size font-weight font-style font-family text-align text-indent text-transform vertical-align line-height letter-spacing word-spacing white-space word-break overflow-wrap width max-width height max-height border-collapse border-spacing border-radius border-color border-style border-width'.split(
    ' ',
  ),
);
const numbers = new Set([
  'width',
  'height',
  'colspan',
  'rowspan',
  'cellpadding',
  'cellspacing',
  'border',
]);

function style(element: HTMLElement, css: string) {
  for (const part of css.slice(0, 4096).split(';')) {
    const sep = part.indexOf(':');
    if (sep < 1) continue;
    const property = part.slice(0, sep).trim().toLowerCase();
    const value = part.slice(sep + 1).trim();
    if (
      value.length > 256 ||
      !/^[\w\s.,#%'"()-]+$/.test(value) ||
      /(?:url|var|image|attr|expression)\s*\(/i.test(value)
    )
      continue;
    if (property === 'background') element.style.backgroundColor = value;
    else if (
      styles.has(property) ||
      /^(margin|border|padding)(-top|-bottom|-left|-right)?$/.test(property)
    )
      element.style.setProperty(property, value);
  }
}

function urlOf(source: string) {
  const value = source.trim();
  if (!/^(?:https?:)?\/\//i.test(value)) return null;
  try {
    const url = new URL(value.startsWith('//') ? 'https:' + value : value);
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function cid(value: string) {
  return value.trim().replace(/^<|>$/g, '').toLowerCase();
}

export function renderHtml(doc: Document, html: string, files: InlineFile[], demo: boolean) {
  const sources = new Map<string, Blob>();
  const urls = new Map<string, string>();
  const remote: { element: HTMLImageElement; url: string }[] = [];
  for (const file of files) {
    if (file.cid && /^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.blob.type))
      sources.set(cid(file.cid), file.blob);
  }
  function image(element: HTMLImageElement, attrs: Record<string, string>) {
    element.alt = (attrs.alt || '').slice(0, 500);
    element.referrerPolicy = 'no-referrer';
    const src = (attrs.src || attrs.srcset?.trim().split(/[\s,]/)[0] || '').trim();
    if (/^cid:/i.test(src)) {
      let key = src.slice(4);
      try {
        key = decodeURIComponent(key);
      } catch {
        /* match literal ID */
      }
      key = cid(key);
      const data = sources.get(key);
      if (data) {
        if (!urls.has(key)) urls.set(key, URL.createObjectURL(data));
        element.src = urls.get(key)!;
      }
    } else if (/^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i.test(src)) {
      element.src = src;
    } else {
      const url = urlOf(src);
      if (!url) return;
      if (url.origin === location.origin) {
        if (!demo || url.pathname !== '/flight.svg') return;
      } else {
        // Never downgrade an HTTPS mailbox to mixed content.
        url.protocol = 'https:';
        if (url.origin === location.origin) return;
      }
      remote.push({ element, url: url.href });
    }
  }

  const stack: HTMLElement[] = [doc.body];
  let hidden = 0;
  let count = 0;
  doc.body.replaceChildren();
  function dispose() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
  try {
    new Parser({
      onopentag(name, attrs) {
        if (++count > 30000 || stack.length > 100) throw new Error('HTML layout limit');
        if (skip.has(name)) hidden++;
        if (hidden || !elements.has(name)) return;
        const element = doc.createElement(name);
        for (const [attr, value] of Object.entries(attrs)) {
          if (numbers.has(attr) && /^\d{1,4}%?$/.test(value)) element.setAttribute(attr, value);
          if (
            ['align', 'valign', 'dir', 'bgcolor', 'color'].includes(attr) &&
            /^[a-z0-9#]{1,24}$/i.test(value)
          )
            element.setAttribute(attr, value);
        }
        if (attrs.style) style(element, attrs.style);
        if (name === 'a') {
          const url = urlOf(attrs.href || '');
          if (url && url.origin !== location.origin) {
            element.setAttribute('href', url.href);
            element.setAttribute('rel', 'noopener noreferrer nofollow');
            element.setAttribute('target', '_blank');
            element.title = url.href;
          }
        }
        if (name === 'img') image(element as HTMLImageElement, attrs);
        stack.at(-1)!.append(element);
        stack.push(element);
      },
      ontext(value) {
        if (!hidden) stack.at(-1)!.append(value);
      },
      onclosetag(name) {
        if (!hidden && elements.has(name)) stack.pop();
        if (skip.has(name)) hidden--;
      },
    }).end(html);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    count: remote.length,
    setDark(dark: boolean) {
      doc.documentElement.classList.toggle('dark', dark);
    },
    show(allowed: boolean) {
      for (const { element, url } of remote) {
        if (!allowed) element.removeAttribute('src');
        else if (!element.hasAttribute('src')) element.src = url;
      }
    },
    dispose,
  };
}
