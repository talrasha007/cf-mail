const two = (n: number) => n.toString().padStart(2, '0');
export function dateText(ms: number, full = false) {
  const d = new Date(ms);
  const date = d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  const time = two(d.getHours()) + ':' + two(d.getMinutes());
  if (full) return date + ' ' + time;
  const today = new Date();
  if (today.toDateString() === d.toDateString()) return time;
  today.setDate(today.getDate() - 1);
  if (today.toDateString() === d.toDateString()) return '昨天';
  return d.getMonth() + 1 + '月' + d.getDate() + '日';
}

export function bytes(n: number) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
