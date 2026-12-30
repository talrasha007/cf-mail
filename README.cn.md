# CloudMail

[English](README.md) · **简体中文**

[本地体验](#本地体验) · [GitHub Actions 部署](#用-github-actions-部署到-cloudflare) · [手动部署](#手动部署与-cloudflare-配置) · [保留策略](#2-配置-r2-保留策略) · [分类规则](#分类与存储边界) · [检查](#检查)

用一个 Cloudflare Worker 接收和阅读多域名邮件。Email Routing 把来信交给 `email()`，原始 MIME 和列表摘要存放在私有 R2 桶 `email`。同一个 Worker 在 `fetch()` 中验证 Cloudflare Access，再提供 Astro + Svelte 中英双语界面和 API。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/inbox-dark.png">
  <img src="docs/inbox.png" alt="桌面收件箱，使用本地模拟数据">
</picture>

[浅色模式](docs/inbox.png) · [深色模式](docs/inbox-dark.png) · [手机阅读页](docs/mobile.png) · [HTML 图片示例](docs/images.png)

这是共享收件箱。**所有白名单账号都能查看和移动 `email` 桶内所有域名的归档邮件，包括已停用路由的历史邮件**。建议使用专用桶。白名单限制登录者，不限制发件人。当前版本只收件，不发信、不自动转发。

## 本地体验

使用 Node.js 24.14 或更高版本和 npm。

```sh
npm ci
npm run dev
```

打开 [本地收件箱](http://127.0.0.1:8787/)。首次访问会在本地模拟 R2 内写入两个测试域名的示例邮件。`npm run dev` 先构建静态页面，再启动 Wrangler。修改前端后可在另一终端执行 `npm run build` 并刷新。

- `wrangler.local.jsonc` 和 `local/` 仅用于本机演示，使用固定身份和独立的本地桶。不要部署这份配置或向演示环境导入私信。
- 生产使用 `wrangler.jsonc` 与 `worker/index.ts`，没有免登录开关。缺少鉴权配置会拒绝 Web 访问。
- 按 `/` 聚焦搜索，方向键切换邮件。点收件人展开投递详情，点星标将整封邮件移入重要邮件。移动端点左上角菜单切换域名和文件夹。
- 已读状态按账号和域名存入当前浏览器。列表按收件时间倒序，每页最多 50 封。文件夹旁只显示未读数，未读为零时隐藏。若有多页，浏览器会在后台获取剩余邮件的编号，与本地已读记录比对后统计。搜索已加载的发件人、收件人、主题和摘要，可以继续搜索更早的邮件。
- 支持 HTML 阅读和纯文本切换。点附件可下载，工具栏下载按钮保存完整 `.eml`。陌生来源的附件和原文仍可能有风险。

### 语言与外观

默认按浏览器语言偏好顺序匹配，中文地区变体使用简体中文，英文地区变体使用英文。都不匹配时显示英文。在「邮箱设置 → 界面语言」中可手动选择语言，选择「跟随系统」可恢复自动匹配。切换界面语言不会修改邮件内容或附件名。

默认跟随系统配色。点击邮件列表顶部的月亮或太阳可切换深色和浅色。在「邮箱设置 → 外观」选择「跟随系统」可恢复自动切换。偏好保存在当前浏览器，同一站点的标签页会同步更新。

深色模式会调整 HTML 邮件的文字和背景色，保留图片原色。切换主题不会改变远程图片授权或修改原始邮件。切回浅色可查看邮件中允许保留的原始配色。

### 邮件图片与隐私

打开本地收件箱里的「图片显示示例 · 云端来信」，蓝色图标是随邮件送达的 CID 图片，纸飞机插图由本地站点模拟远程图片。可以分别试用「显示图片」和「始终显示此发件人的图片」。

| 图片来源或邮件类型 | 行为 |
| --- | --- |
| MIME 内嵌的 CID 图片或内联 base64 位图 | 支持 PNG、JPEG、GIF、WebP、AVIF 和 BMP，无需外部请求 |
| 正文里的远程图片 | 默认拦截。点击「显示图片」仅授权当前阅读，切换邮件或在手机上返回列表后失效 |
| 可信地址发来的正常邮件 | 仅在发件域名通过 DMARC 验证时自动加载。点击「取消自动显示」或在邮箱设置里移除地址以撤销 |
| 疑似和垃圾邮件 | 每次都需手动加载，即使发件人已受信任或邮件被标为重要 |
| 未验证的发件人 | 只能单次加载 |

信任设置按当前浏览器、登录账号和收件域名分别保存，匹配完整的 From 邮箱。该判断假定 Cloudflare 是收件 MX，按照[官方验证说明](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/#authentication-results)，仅采用原始邮件中第一条 Authentication-Results 的 mx.cloudflare.net 结果。DMARC 验证发件域名，无法保证邮件内容安全。

HTML 正文在禁用脚本的沙箱中按允许列表重建，保留基础排版、表格及部分行内样式，过滤脚本、外部样式、CSS 背景图及表单。原始排版可能略有不同。远程图片由浏览器直接通过 HTTPS 请求，HTTP 地址会尝试升级为 HTTPS。虽然不发送来源页地址，图片服务方仍可能获知 IP、阅读时间和图片 URL 中的跟踪标识。隐藏或撤销授权无法收回已发出的请求。

### 模拟来信

启动本地服务后，可用下列命令从另一个终端调用 [Wrangler 本地收件接口](https://developers.cloudflare.com/email-service/observability/local-development/routing/)。打开 `lumen.studio` 的疑似邮件并刷新，应收到一封主题为 `Test message` 的邮件。

```sh
node -e "fetch('http://127.0.0.1:8787/cdn-cgi/local/email?from=hi%40sender.example&to=alex%40lumen.studio',{method:'POST',body:'From: hi@sender.example\r\nTo: alex@lumen.studio\r\nMessage-ID: <'+crypto.randomUUID()+'@sender.example>\r\nSubject: Test message\r\nX-Spam-Score: 6\r\n\r\nHello world'}).then(async r=>console.log(r.status,await r.text()))"
```

## 用 GitHub Actions 部署到 Cloudflare

[Deploy CloudMail](.github/workflows/deploy.yml) 在推送到 `main` 时执行，也可以在 GitHub 的 Actions → Deploy CloudMail → Run workflow 选择 `main` 手动运行。它用 Node.js 24 安装锁定的依赖，执行类型检查、单元测试和 Astro 构建，最后用项目内的 Wrangler 一起发布 `cf-mail` Worker 和静态资源。

### 首次部署

1. 先在 Cloudflare 创建私有 R2 桶 `email`，[为每个收件域名配置三条过期规则](#2-配置-r2-保留策略)。为阅读站点的所有路径配置 Access 自托管应用和 Allow 策略，记录团队名与 AUD。
2. 在 GitHub 仓库的 **Settings → Secrets and variables → Actions → New repository secret** 中填写下表。建议从 Cloudflare 的 [Edit Cloudflare Workers 令牌模板](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) 创建令牌，限定目标账户，允许部署 Worker 和绑定 R2。
3. 推送到 `main` 或手动运行工作流。**只更新 Secrets 不会触发发布**。工作流默认关闭 workers.dev 和预览链接。首次部署后，在 **Workers & Pages → cf-mail → Settings → Domains & Routes** 添加受 Access 保护的[网页自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)。选择专用主机名，避免与现有网站冲突。
4. 部署成功后，分别进入各收件域名的 **Email Routing → Routing Rules**，启用收件并核对 MX、TXT 记录。为具体地址或 Catch-all 选择 **Send to a Worker → cf-mail**。已有的启用地址规则优先于 Catch-all。参考 [Cloudflare 路由规则](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/)。

| GitHub Secret | 必填 | 内容 |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | 否 | Wrangler 能自动识别唯一可用账户时可省略。若能访问多个账户或令牌无法列出账户，填写 Worker 所属账户 ID |
| `CLOUDFLARE_API_TOKEN` | 是 | 用于部署的 API 令牌 |
| `ACCESS_TEAM` | 是 | 例如 `my-team`，只填团队名 |
| `ACCESS_AUD` | 是 | 上述 Access 应用的 AUD Tag |
| `ALLOWED_EMAILS` | 是 | 登录白名单，用英文逗号分隔完整地址 |

要[获取 AUD](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/#get-your-aud-tag)，进入 **Zero Trust → Access controls → Applications**，找到阅读站点的应用，点击 **Edit**，在 **Additional settings** 中复制 **Application Audience (AUD) Tag**。

### 日后调整收件范围

在 Cloudflare 的 Email Routing 中添加或停用地址或域名的路由即可，无需修改 GitHub Secrets 或重新部署。新域名仍需单独设置三条 R2 生命周期规则，否则邮件不会自动过期。

打开邮箱或点击「刷新邮件」时，应用从 R2 的顶层前缀获取域名列表。新域名收到第一封邮件后就会出现。停用路由只影响新邮件，只要桶里还有该域名的历史邮件，界面就会保留它。

工作流不写 Wrangler 的 `addresses` 和 `routes`，也不修改 MX、Access 策略或 R2 生命周期。它将 `ACCESS_TEAM`、`ACCESS_AUD` 和 `ALLOWED_EMAILS` 作为 Worker Secrets 随版本上传。可选的 `SPAM_SENDERS` 和 `SUSPECT_SENDERS` 可在 Worker 控制台配置，工作流保留这些变量。

## 手动部署与 Cloudflare 配置

使用 GitHub Actions 时，无需在本地创建生产配置或密钥文件。以下步骤也说明 Access、存储和路由的具体配置。

### 1. 规划域名与权限

下面以 `mail.example.com` 作为阅读站点，以 `example.com` 作为收件域名。两者可不同。登录 Cloudflare，在 Zero Trust 的 Access 中添加覆盖阅读站点**所有路径**的自托管应用。创建 Allow 策略，指定允许登录的邮箱和身份提供方。记录组织团队名和应用的 AUD。建议使用独立的登录邮箱，避免首次登录的验证码被投递到尚未解锁的收件箱。

在本地复制 `wrangler.jsonc` 为 `wrangler.production.jsonc`，取消 `routes` 一行的注释并填入站点域名。保留 `workers_dev: false`、`preview_urls: false` 和 `assets.run_worker_first: true`。替换以下变量。

| 参数 | 示例 | 用途 |
| --- | --- | --- |
| `ACCESS_TEAM` | `my-team` | 对应 `https://my-team.cloudflareaccess.com`，只填团队名 |
| `ACCESS_AUD` | 应用的 AUD Tag | 校验令牌的目标应用 |
| `SPAM_SENDERS` | `junk@example.org,@spam.example` | 可选，按信封发件人或精确域名判为垃圾 |
| `SUSPECT_SENDERS` | `@review.example` | 可选，按同样的规则判为疑似 |

在根目录创建被 Git 忽略的 `.secrets.json`，其中 `ALLOWED_EMAILS` 是 Worker 再次校验的邮箱白名单。完整地址不区分大小写，不支持通配符。

```json
{ "ALLOWED_EMAILS": "alice@example.org,bob@example.net" }
```

Worker 按 [Cloudflare Access 文档](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) 从固定团队地址读取轮换的公钥，验证 `Cf-Access-Jwt-Assertion` 的 RS256 签名、签发方、AUD、过期时间和可选的生效时间，再检查 email。网页、资源和所有 API 均经过校验。移动邮件还需同源 POST 和自定义请求头。

### 2. 配置 R2 保留策略

```sh
npx wrangler login
npx wrangler r2 bucket create email
npx wrangler r2 bucket lifecycle list email
npm run lifecycle -- example.com example.net
```

若已有 `email` 桶，跳过创建。保持桶为私有，关闭公开的 r2.dev 和公开自定义域名。最后一行**只生成命令**。检查已有规则后，逐条执行输出的 `lifecycle add` 命令，或在 R2 桶设置的 Object Lifecycle Rules 中添加以下前缀规则。完成后用 `npx wrangler r2 bucket lifecycle list email` 核对。

| 对象键示例 | 保留策略 |
| --- | --- |
| `example.com/spam/<id>.eml` | 3 天 |
| `example.com/suspect/<id>.eml` | 7 天 |
| `example.com/inbox/<id>.eml` | 90 天 |
| `example.com/important/<id>.eml` | 不设置到期删除 |

R2 键不带开头的 `/`，前缀末尾保留 `/`。每个收件域名分别配置三条规则。**不要设置覆盖整个桶或整个域名的到期规则**，否则重要邮件也会被删除。检查既有数据和规则的影响范围，避免覆盖其他业务的配置。R2 单桶最多 1000 条规则，删除通常在到期后 24 小时内完成。详见 [R2 生命周期规则](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)。

Worker 不需要 Cron 扫桶。界面根据对象的上传时间和 `shared/mail.ts` 中的天数估算到期时间，并不读取线上规则。**没有配置 R2 生命周期就不会自动删除**。本地模拟也不执行远端生命周期任务。

标记重要会将原始字节和摘要复制到 `important/`，核对大小、ETag 和来源后删除旧对象。取消重要会恢复原分类，原始收件时间不变，保留期从移回时重新计算。跨前缀移动没有事务，遇到复制成功、源删除失败可能短暂出现两份，请从原文件夹重试并刷新。

### 3. 部署 Worker 和设置 Email Routing

```sh
npm run build
npx wrangler deploy -c wrangler.production.jsonc --dry-run
npx wrangler deploy -c wrangler.production.jsonc --secrets-file .secrets.json
```

之后可用 `npx wrangler secret put ALLOWED_EMAILS -c wrangler.production.jsonc` 更新白名单。不要提交生产配置和密钥文件，再次带 `--secrets-file` 部署会重新写入该文件的值。

在收件域名上启用 Email Routing，按控制台提示核对 MX、TXT 记录。如果域名已有其他收信服务，先确认 MX 切换的影响。可从以下两种方式中选一种。

- **控制台管理**。在 Email Routing 创建指定地址或 Catch-all，动作选择 **Send to a Worker**，目标选择 `cf-mail`。可先用单个测试地址验收。参考 [Email Routing 规则](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/)。
- **Wrangler 管理**。已启用 Email Routing 后，在生产配置顶层添加 `"addresses": ["hello@example.com"]`，再次部署。根域名全收可用 `"*@example.com"`，子域名使用具体收件地址。部署时会同步由它管理的路由，详见 [Wrangler addresses](https://developers.cloudflare.com/workers/wrangler/configuration/#top-level-only-keys)。

程序只处理 [Cloudflare 实际传给 email() 的来信](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/)，上游拒收的邮件无法归档。分域依据是 SMTP 信封 `message.to`，不采用邮件正文里的 `To` 头。

### 4. 验收

1. 用白名单账号和非白名单账号分别访问站点和 `/api/session`，确认只有授权账号能读到会话。
2. 向已配置的收件地址投递测试邮件，核对 R2 键、正文、附件和原文。可用主题 `[spam] test` 测试疑似分类。
3. 标记重要后刷新，确认 `important/` 中能读到原文、原分类中不再显示。取消重要，再检查原分类与保留时间。
4. 为新域名设置三条 R2 规则和 Email Routing，投递一封邮件，点击「刷新邮件」确认能切换到新域名。

## 分类与存储边界

按以下顺序匹配，命中第一条即返回。规则位于 [worker/classify.ts](worker/classify.ts)。

| 条件 | 分类 |
| --- | --- |
| 命中 `SPAM_SENDERS` | 垃圾 |
| 命中 `SUSPECT_SENDERS` | 疑似 |
| `X-Spam-Flag` 肯定值、`X-Spam-Status` 以 Yes 开头或 `X-Spam-Score ≥ 8` | 垃圾 |
| `X-Suspected-Spam` 肯定值、评分 ≥ 5 或主题命中可疑关键词 | 疑似 |
| 其余 | 收件箱 |

这些是本应用的启发式规则。自定义邮件头可能缺失或由发件方提供，不能用于身份认证，也不代表 Cloudflare 提供了可信的垃圾评分。建议根据误判情况调整。

每封邮件只存一个 R2 对象，附件保留在原始 MIME 内。列表使用对象自定义元数据和游标分页，不额外维护数据库。只索引本应用写入并带有相应元数据的对象。大于 2 MiB 或解析失败的邮件保留原件，列表使用精简摘要，附件标识可能不完整。打开邮件时浏览器获取完整原文并解析，异常 MIME 仍可下载。

## 检查

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
```

端到端测试在 `127.0.0.1:8796` 使用独立的本地 R2 数据。也可设置环境变量 `PLAYWRIGHT_CHANNEL=chrome` 使用本机 Chrome。所有测试使用模拟邮件或本地签名令牌，不需要生产密钥。

[返回顶部](#cloudmail) · [English](README.md)
