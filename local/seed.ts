import { strToU8, zipSync } from 'fflate';
import type { Env } from '../worker/env.ts';
import { receive, toggleImportant } from '../worker/storage.ts';

type Sample = [number, string, string, string, string, ('important' | 'file' | 'suspect')?];
const samples: Sample[] = [
  [
    5,
    '林知夏',
    'zhixia@atelier.example',
    '品牌视觉升级方案与设计资源',
    `Hi Alex，

新一版的品牌视觉方案已经整理好了，设计资源也一起打包放在附件里了。这次主要更新了以下几个部分：

•  品牌标志的比例与安全间距
•  主色、辅助色及深浅模式下的配色方案
•  官网首页和移动端的视觉规范

麻烦你在周五之前过一下，有任何想法都可以直接回复这封邮件。期待你的反馈！

谢谢，
林知夏
Atelier Design Studio`,
    'file',
  ],
  [
    26,
    'GitHub',
    'notifications@github.com',
    '[lumen/web] Update dependencies (#128)',
    'A new pull request is ready for your review.\n\nThe update includes refreshed dependencies and the latest build configuration.',
  ],
  [
    65,
    '周明远',
    'mingyuan@lumen.studio',
    '产品周会纪要及下周计划',
    '大家好，以下是本周产品例会的会议纪要和接下来的工作安排。\n\n本周已完成首轮用户访谈，下周一同步详细结论，周三进行原型评审。',
  ],
  [
    119,
    'Figma',
    'updates@figma.com',
    'New comments on Design System',
    'Mia left 3 comments in Design System.\n\n“Can we also check this in dark mode?”',
  ],
  [
    216,
    'Cloudflare',
    'noreply@cloudflare.com',
    'Your weekly domain report',
    'Here is your weekly summary for lumen.studio.\n\nTotal requests: 38,241\nData served: 1.8 GB',
  ],
  [
    950,
    '陈一帆',
    'yifan@north.example',
    '关于项目合作的初步沟通',
    '你好，很高兴上周在设计分享会上认识你。我们希望邀请你们一起参与春季项目，方便约时间聊聊吗？',
  ],
  [
    1430,
    'Linear',
    'notifications@linear.app',
    'Weekly updates for Lumen',
    'Here’s what happened in your workspace this week.\n\n12 issues completed, 4 new projects created.',
  ],
  [
    1630,
    'Vercel',
    'notifications@vercel.com',
    'Production deployment successful',
    'Your deployment of lumen-web is now live.',
  ],
  [
    2230,
    '许安',
    'an@ink.example',
    '年度插画合作邀请',
    '想邀请你们为新一年的日历绘制一组插画，请问近期有档期吗？',
  ],
  [
    3200,
    '林知夏',
    'zhixia@atelier.example',
    '设计评审时间确认',
    '下周三下午两点线上评审，届时会一起过一下新版标志。',
  ],
  [4320, '吴清', 'qing@north.example', '十一月结算明细', '本月结算已经完成，请核对。'],
  [
    5420,
    'GitHub',
    'notifications@github.com',
    'New release for lumen/ui',
    'Version 1.4.0 was published.',
  ],
  [
    180,
    '宋佳',
    'jia@lumen.studio',
    '年度项目排期确认',
    '本年度的排期已经确认，请保留此邮件以备参考。',
    'important',
  ],
  [
    3600,
    'Cloudflare',
    'noreply@cloudflare.com',
    'Domain registration confirmed',
    'Your domain registration is complete.',
    'important',
  ],
  [
    4600,
    '陈一帆',
    'yifan@north.example',
    '合作协议确认',
    '很高兴达成合作，项目将于下个月启动。',
    'important',
  ],
  [
    98,
    '账户中心',
    'verify@secure.example',
    '您的账户需要重新验证',
    '我们检测到异常活动，请确认您的身份。',
  ],
  [260, '活动助手', 'gifts@offers.example', '限时优惠即将结束', '确认您的优惠资格。', 'suspect'],
  ...[
    '本周独家优惠',
    'Special offer just for you',
    '会员折扣大放送',
    'Claim a free voucher',
    '限时推广',
  ].map((title, i): Sample => [
    60 * (i + 1),
    'Promotions',
    'offers@promo.example',
    title,
    '今日限时活动，立即参与。',
  ]),
];

function resources() {
  const files = zipSync({
    'brand/colors.json': strToU8(
      JSON.stringify({ primary: '#316AFF', accent: '#5AD6C3', ink: '#192B45' }, null, 2),
    ),
    'brand/guide.txt': strToU8(
      'Lumen Studio · Brand Guide\n标志四周请预留 24px 安全间距。移动端最小尺寸 32px。',
    ),
    'brand/logo.svg': strToU8(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle fill="#316aff" cx="32" cy="32" r="32"/><path fill="white" d="M20 14h9v28h17v8H20z"/></svg>',
    ),
  });
  return btoa(String.fromCharCode(...files));
}

function encode(value: string) {
  return '=?UTF-8?B?' + btoa(String.fromCharCode(...new TextEncoder().encode(value))) + '?=';
}

async function add(env: Env, to: string, [minutes, name, from, title, text, kind]: Sample) {
  const now = Date.now() - minutes * 60000;
  const headers = new Headers({ subject: encode(title) });
  const parts = [
    'From: ' + encode(name) + ' <' + from + '>',
    'To: ' + to,
    'Subject: ' + encode(title),
    'Date: ' + new Date(now).toUTCString(),
    'Message-ID: <' + crypto.randomUUID() + '@example.com>',
    'MIME-Version: 1.0',
  ];
  if (kind === 'suspect') {
    headers.set('X-Spam-Score', '6');
    parts.push('X-Spam-Score: 6');
  }
  if (kind === 'file') parts.push('Content-Type: multipart/mixed; boundary="lumen"', '', '--lumen');
  parts.push(
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    text.replaceAll('\n', '\r\n'),
  );
  if (kind === 'file')
    parts.push(
      '',
      '--lumen',
      'Content-Type: application/zip',
      'Content-Disposition: attachment; filename="' + encode('品牌视觉设计资源.zip') + '"',
      'Content-Transfer-Encoding: base64',
      '',
      resources()
        .match(/.{1,76}/g)!
        .join('\r\n'),
      '--lumen--',
    );
  const raw = new Response(parts.join('\r\n')).body!;
  const key = await receive(
    {
      raw,
      headers,
      from,
      to,
      setReject(reason) {
        throw Error(reason);
      },
    },
    env,
    now,
  );
  if (kind === 'important' && key)
    await toggleImportant(env.EMAIL, 'lumen.studio', 'inbox', key.split('/')[2].slice(0, -4));
}

// Raster copy of public/logo.svg for a real Content-ID MIME part.
const logo =
  'iVBORw0KGgoAAAANSUhEUgAAACgAAAAoBAMAAAB+0KVeAAAAMFBMVEVMaXE7gPQ7gfU/hvYrZ+1Kl/oycvE7f/RDi/crZu5So/3///8kW+t+qfesyfvc6P144nfwAAAABXRSTlMAYBuozvM8ZHUAAAAJcEhZcwAACxMAAAsTAQCanBgAAAHlSURBVCiRVZMxaxRRFIWvmz8gBAxYbSdYxUYknY34B548FtRCueuUEZw3Wgiis3ON6HYLF6ZdhBGxCgiPzBJNE3i9C0FSqcWCqSWsynkzs9HbDHycc+7ZvTNERL31qqqqgTHGvLjSpzi9LbDp1BhjjTxv6MUzlovIM7BzYNUAbmtFiuL8f8JcBHCbqFettlgrkmXO9WltxRqhc26TLndu6CRzhXMPYyR0BjopoNymLeimxgxO/iwlc8654T1qN5uF934Jlqb3Ce6pMXc85gtYylRNwexRhLtwMyDc708jrCNjioEfIvLezx0Dovjtjnn/I0II353B2Yh5ArtFnW6+MydQ5q+bNZglsyoZk+fStPTe7/GQJ0rG2vE3adfX6YOfSVTKq9m8iOXrdLioVZWsyNjP3mYL7+vR8Mg30MrY+7p4cjq7xcfe7wGKyJv4Ax+NGMkfVQ9h34ldUr6L5y/VQPi3Y/nfJ7HASw2A4p52Nb3f1bIMFM9y3LH6cVmGQDcLHGbna5x5ohrCAV1r7sLMiapqGQA3suYuzEmiWsK9T5fiVZl5MlHVwxBC+ERrLWOwBm5S718WEBn6RBtt4gSJYPt4aYFYVyzgpaUL7ZaySYSQqHe17Rh1n7vPY/1GNJchHFwH+wu6Pq4mzEmIswAAAABJRU5ErkJggg==';

async function imageSample(env: Env, origin: string) {
  const from = 'news@lumen.studio';
  const to = 'alex@lumen.studio';
  const subject = encode('图片显示示例 · 云端来信');
  const html = `<table width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#f2f7ff;border-radius:14px;padding:24px;text-align:center">
  <img alt="CloudMail" src="cid:brand@lumen.studio" width="40"/>
  <h2 style="color:#234877;margin:10px 0 4px">云端来信</h2>
  <p style="margin:0;color:#5b7396;font-size:14px">你的图片，由你决定何时加载。</p>
  <img src="${origin}/flight.svg" width="235" alt="蓝天与纸飞机">
  </td></tr></table>
  <p>上方的蓝色图标随邮件一起送达，无需联网。点击「显示图片」，就能看到从本地演示站点加载的纸飞机插图。</p>`;
  const raw = new Response(
    [
      'Authentication-Results: mx.cloudflare.net; dmarc=pass header.from=lumen.studio',
      'From: CloudMail <' + from + '>',
      'To: ' + to,
      'Subject: ' + subject,
      'Message-ID: <images@lumen.studio>',
      'MIME-Version: 1.0',
      'Content-Type: multipart/related; boundary="images"',
      '',
      '--images',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      html,
      '--images',
      'Content-Type: image/png',
      'Content-ID: <brand@lumen.studio>',
      'Content-Disposition: inline; filename="brand.png"',
      'Content-Transfer-Encoding: base64',
      '',
      logo.match(/.{1,76}/g)!.join('\r\n'),
      '--images--',
      '',
    ].join('\r\n'),
  ).body!;
  await receive(
    {
      raw,
      from,
      to,
      headers: new Headers({ subject }),
      setReject(reason) {
        throw Error(reason);
      },
    },
    env,
    Date.now() - 42 * 60000,
  );
}

export async function seed(env: Env, origin: string) {
  if (!(await env.EMAIL.head('_demo/pictures'))) {
    await imageSample(env, origin);
    await env.EMAIL.put('_demo/pictures', 'ok');
  }
  if (await env.EMAIL.head('_demo/ready')) return;
  for (const sample of samples) await add(env, 'alex@lumen.studio', sample);
  await add(env, 'hello@example.com', [
    42,
    '林知夏',
    'zhixia@atelier.example',
    '测试邮件',
    '这是发往另一个域名的邮件。',
  ]);
  await env.EMAIL.put('_demo/ready', 'ok');
}
