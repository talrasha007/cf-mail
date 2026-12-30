export type Language = 'zh' | 'en';

export function matchLanguage(tags: readonly string[]): Language {
  for (const tag of tags) {
    const base = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (base === 'zh' || base === 'en') return base;
  }
  return 'en';
}

export function requestLanguage(header: string | null): Language {
  const preferences = (header ?? '').split(',').map((entry) => {
    const [tag, weight] = entry.split(/;\s*q=/i);
    return { tag, quality: weight === undefined ? 1 : Number(weight) };
  });
  return matchLanguage(
    preferences
      .filter((p) => p.quality > 0 && p.quality <= 1)
      .sort((a, b) => b.quality - a.quality)
      .map((p) => p.tag),
  );
}

export const errors = {
  unconfigured: {
    zh: '尚未配置 Cloudflare Access 或邮箱白名单',
    en: 'Cloudflare Access or the sign-in allowlist is not configured.',
  },
  signIn: {
    zh: '请通过 Cloudflare Access 登录',
    en: 'Sign in through Cloudflare Access.',
  },
  expired: {
    zh: '登录已失效，请刷新页面重新登录',
    en: 'Your session has expired. Refresh the page to sign in again.',
  },
  forbidden: {
    zh: '此账号不在邮箱白名单中',
    en: 'This account does not have access to the mailbox.',
  },
  notFound: {
    zh: '接口不存在',
    en: 'Endpoint not found.',
  },
  invalid: {
    zh: '域名、文件夹或邮件编号无效',
    en: 'Invalid domain, folder or message ID.',
  },
  origin: {
    zh: '仅允许本站操作',
    en: 'This action must come from the mailbox site.',
  },
  method: {
    zh: '请求方式无效',
    en: 'Unsupported request method.',
  },
  unavailable: {
    zh: '邮箱服务暂时不可用，请稍后重试',
    en: 'The mailbox is temporarily unavailable. Try again later.',
  },
  missing: {
    zh: '邮件已过期或移动，请刷新列表',
    en: 'This message has expired or moved. Refresh the list.',
  },
  metadata: {
    zh: '邮件元数据无效',
    en: 'Invalid message metadata.',
  },
  move: {
    zh: '邮件移动未确认，原件已保留，请刷新后重试',
    en: 'Could not confirm the move. The original was kept. Refresh and try again.',
  },
  network: {
    zh: '请求失败，请检查网络或刷新页面重新登录',
    en: 'Check your connection or refresh the page to sign in again.',
  },
  preview: {
    zh: '无法预览邮件，可尝试下载原文',
    en: 'Unable to preview this message. Try downloading the original.',
  },
  storage: {
    zh: '无法保存图片偏好，请允许浏览器使用本地存储',
    en: 'Allow local storage in your browser to save image preferences.',
  },
};
export type ErrorCode = keyof typeof errors;

export const reasons = {
  spamSender: {
    zh: '命中垃圾发件人规则',
    en: 'Sender matched a spam rule',
  },
  suspectSender: {
    zh: '命中疑似发件人规则',
    en: 'Sender matched a suspect rule',
  },
  spamHeader: {
    zh: '邮件头含垃圾标记或评分 ≥ 8',
    en: 'Spam flag or score of 8 or higher',
  },
  suspectHeader: {
    zh: '邮件头含疑似标记或评分 ≥ 5',
    en: 'Suspect flag or score of 5 or higher',
  },
  subject: {
    zh: '主题命中可疑关键词',
    en: 'Suspicious subject keyword',
  },
  clean: {
    zh: '未命中过滤规则',
    en: 'No filters matched',
  },
};
export type Reason = keyof typeof reasons;

// Older R2 summaries stored the Chinese description directly.
export function reasonText(value: string, lang: Language) {
  if (Object.hasOwn(reasons, value)) return reasons[value as Reason][lang];
  return Object.values(reasons).find((reason) => reason.zh === value)?.[lang] ?? value;
}
