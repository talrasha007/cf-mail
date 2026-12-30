import { csv, type Category } from '../shared/mail.ts';
import type { Env } from './env.ts';

interface Verdict {
  category: Category;
  reason: string;
}

// These are triage hints only. Neither sender nor custom headers authenticate a user.
export function classify(
  from: string,
  headers: Headers,
  subject: string,
  config: Pick<Env, 'SPAM_SENDERS' | 'SUSPECT_SENDERS'>,
): Verdict {
  const sender = from.trim().toLowerCase();
  const matches = (list?: string) =>
    csv(list).some((rule) => rule === sender || (rule.startsWith('@') && sender.endsWith(rule)));
  if (matches(config.SPAM_SENDERS)) return { category: 'spam', reason: '命中垃圾发件人规则' };
  if (matches(config.SUSPECT_SENDERS)) return { category: 'suspect', reason: '命中疑似发件人规则' };
  const score = Number(headers.get('x-spam-score'));
  if (
    /^(yes|true|1)$/i.test(headers.get('x-spam-flag') || '') ||
    /^yes\b/i.test(headers.get('x-spam-status') || '') ||
    (Number.isFinite(score) && score >= 8)
  )
    return { category: 'spam', reason: '邮件头含垃圾标记或评分 ≥ 8' };
  if (
    (Number.isFinite(score) && score >= 5) ||
    /^(yes|true|1)$/i.test(headers.get('x-suspected-spam') || '')
  )
    return { category: 'suspect', reason: '邮件头含疑似标记或评分 ≥ 5' };
  if (/\[spam\]|立即领取大奖|中奖通知|免费领取奖金|claim your prize|you won a lottery/i.test(subject))
    return { category: 'suspect', reason: '主题命中可疑关键词' };
  return { category: 'inbox', reason: '未命中过滤规则' };
}
