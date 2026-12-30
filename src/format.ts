import { language } from './language.svelte.ts';

const dates = {
  en: new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
  zh: new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }),
};
const shortDates = {
  en: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }),
  zh: new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }),
};

export function calendarDate(ms: number) {
  return dates[language.current].format(ms);
}

const two = (n: number) => n.toString().padStart(2, '0');
export function dateText(ms: number, full = false) {
  const d = new Date(ms);
  const time = two(d.getHours()) + ':' + two(d.getMinutes());
  if (full) return calendarDate(ms) + ' ' + time;
  const today = new Date();
  if (today.toDateString() === d.toDateString()) return time;
  today.setDate(today.getDate() - 1);
  if (today.toDateString() === d.toDateString()) return language.messages.yesterday;
  return shortDates[language.current].format(ms);
}

export function bytes(n: number) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
