import { csv, folders, retention, validDomain } from '../shared/mail.ts';

const domains = csv(process.argv.slice(2).join(','));
if (!domains.length || !domains.every(validDomain)) {
  throw new Error(
    '用法：npm run lifecycle -- example.com [example.net ...]，国际化域名请先转 Punycode',
  );
}
if (domains.length * 3 > 1000) throw new Error('超过 R2 单桶 1000 条规则上限');
for (const domain of domains) {
  for (const folder of folders) {
    const days = retention[folder];
    if (days !== null) {
      console.log(
        `npx wrangler r2 bucket lifecycle add email cf-mail-${domain}-${folder} ${domain}/${folder}/ --expire-days ${days}`,
      );
    }
  }
}
