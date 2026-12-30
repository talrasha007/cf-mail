# CloudMail

**English** · [简体中文](README.cn.md)

[Local preview](#local-preview) · [GitHub Actions](#deploy-with-github-actions) · [Manual setup](#manual-deployment-and-cloudflare-setup) · [Retention](#2-configure-r2-retention) · [Classification](#classification-and-storage) · [Tests](#run-the-tests)

CloudMail is a shared, receive-only inbox for multiple domains. Cloudflare Email Routing delivers messages to a single Worker's `email()` handler. The Worker stores the original MIME message and a summary in a private R2 bucket named `email`. Its `fetch()` handler verifies Cloudflare Access before serving the API and the Astro + Svelte web interface. The interface supports English and Simplified Chinese.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/inbox-en-dark.png">
  <img src="docs/inbox-en.png" alt="Desktop inbox with sample messages">
</picture>

[Light mode](docs/inbox-en.png) · [Dark mode](docs/inbox-en-dark.png) · [Mobile reader](docs/mobile.png) · [HTML email with images](docs/images.png)

**Everyone on the sign-in allowlist can read and move mail across all domains in the bucket**, including messages from domains whose routing rules have been disabled. Use a dedicated bucket. The allowlist controls who can sign in. It places no restrictions on senders. CloudMail does not send or automatically forward mail.

## Local preview

Use Node.js 24.14 or later and npm.

```sh
npm ci
npm run dev
```

Open the [local inbox](http://127.0.0.1:8787/). The first visit populates a local R2 simulation with sample mail for two domains. `npm run dev` builds the site and starts Wrangler. After editing the frontend, run `npm run build` in another terminal and refresh the page.

- Keep `wrangler.local.jsonc` and `local/` on your machine. The demo uses a fixed identity and a separate local bucket. Never deploy this configuration or import private mail into the demo.
- Production uses `wrangler.jsonc` and `worker/index.ts`. It denies web access if authentication settings are missing and has no sign-in bypass.
- Press `/` to focus search and use the up and down arrows to switch messages. Select the recipient to see delivery details. Select the star to move a message to Important. On mobile, open the top-left menu to switch domains or folders.
- The browser stores read status separately for each account and domain. Messages appear newest first, up to 50 per page. Folder badges count unread messages across all pages and disappear at zero. For folders with more than one page, the browser requests the remaining message IDs in the background and compares them with local read status. Search checks the sender, recipient, subject and preview of loaded messages. Load older messages to extend the search.
- Switch between HTML and plain text. Select an attachment to download it or use the toolbar to save the entire `.eml` file. Treat unfamiliar attachments and raw messages with caution.

### Language and appearance

By default CloudMail checks your browser’s preferred languages in order. The first Chinese or English locale selects Simplified Chinese or English. If neither matches, CloudMail uses English. To override this choice, go to **Mailbox settings → Language**. Choose **System** to follow your browser again. Changing the interface language leaves message content and attachment names intact.

CloudMail follows your system color scheme by default. Select the moon or sun above the message list to switch between dark and light mode. To restore automatic switching, open **Mailbox settings → Appearance** and select **System**. The browser saves your choice and syncs it across tabs on the same site.

Dark mode adjusts text and background colors in HTML messages while preserving image colors. Switching themes leaves remote image permissions and the original message intact. Return to light mode to see the sender's colors allowed by the HTML filter.

### Images and privacy

Open the sample message **图片显示示例 · 云端来信**. The blue icon is a CID image embedded in the message. The paper plane simulates a remote image served by the local site. Try **Show images** and **Always show images from this sender**.

| Image or message type | Behavior |
| --- | --- |
| Embedded CID images and inline base64 bitmaps | PNG, JPEG, GIF, WebP, AVIF and BMP display without an external request. |
| Remote images | Blocked by default. **Show images** grants access for the current view. Switching messages or returning to the list on mobile ends that permission. |
| Normal mail from a trusted address | Remote images load automatically only when the sender's domain passes DMARC. Select **Stop loading automatically** or remove the address in settings to revoke trust. |
| Suspect mail and spam | Remote images always require manual approval, even for trusted senders or messages marked important. |
| Unverified senders | Only one-time approval is available. |

Trust settings apply to an exact `From` address and are stored separately for each browser, signed-in account and receiving domain. The check assumes Cloudflare handles incoming mail as the MX. It uses only the first `Authentication-Results` header in the original message and requires the result from `mx.cloudflare.net`. See [Cloudflare's authentication guidance](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/#authentication-results). DMARC verifies a domain and cannot guarantee that message content is safe.

The reader rebuilds HTML using an allowlist in a sandbox with scripts disabled. It preserves basic formatting, tables and some inline styles. It removes scripts, external stylesheets, CSS background images and forms, so the layout may change. The browser requests remote images directly over HTTPS and tries to upgrade HTTP URLs. Even without a referrer, the image host can see your IP address, the time of the request and any tracking IDs in the URL. Hiding images or revoking trust cannot undo requests already sent.

### Simulate delivery

With the local server running, call [Wrangler's local email endpoint](https://developers.cloudflare.com/email-service/observability/local-development/routing/) from a second terminal. Open Suspect under `lumen.studio` and refresh. Look for the subject `Test message`.

```sh
node -e "fetch('http://127.0.0.1:8787/cdn-cgi/local/email?from=hi%40sender.example&to=alex%40lumen.studio',{method:'POST',body:'From: hi@sender.example\r\nTo: alex@lumen.studio\r\nMessage-ID: <'+crypto.randomUUID()+'@sender.example>\r\nSubject: Test message\r\nX-Spam-Score: 6\r\n\r\nHello world'}).then(async r=>console.log(r.status,await r.text()))"
```

## Deploy with GitHub Actions

[Deploy CloudMail](.github/workflows/deploy.yml) runs on pushes to `main`. To run it manually, go to **Actions → Deploy CloudMail → Run workflow** and select `main`. The workflow uses Node.js 24 to install locked dependencies, check types, run unit tests and build the Astro site. It then uses the project's Wrangler version to deploy the `cf-mail` Worker and static assets together.

### First deployment

1. Create a private R2 bucket named `email`. Set up [three expiration rules per receiving domain](#2-configure-r2-retention). Create a self-hosted Access application covering every path on the web inbox hostname, add an Allow policy and record the team name and application AUD.
2. Add the secrets below in **Settings → Secrets and variables → Actions → New repository secret** in your GitHub repository. Start with Cloudflare's [Edit Cloudflare Workers token template](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/). Scope the token to the target account and grant permission to deploy Workers and bind R2.
3. Push to `main` or start the workflow manually. **Changing secrets alone does not trigger deployment.** The workflow disables `workers.dev` and preview URLs. After the first deployment, go to **Workers & Pages → cf-mail → Settings → Domains & Routes** and add the [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) protected by Access. Use a dedicated hostname to avoid conflicts with existing sites.
4. For each receiving domain, enable Email Routing, verify the MX and TXT records and open **Email Routing → Routing Rules**. Choose **Send to a Worker → cf-mail** for individual addresses or the catch-all rule. Enabled address-specific rules take precedence over the catch-all. See [Cloudflare routing rules](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/).

| GitHub secret | Required | Value |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | No | Omit if Wrangler can discover exactly one account. Specify the Worker's account ID if several accounts are available or the token cannot list accounts. |
| `CLOUDFLARE_API_TOKEN` | Yes | API token for deployment |
| `ACCESS_TEAM` | Yes | Team name only, such as `my-team` |
| `ACCESS_AUD` | Yes | Application Audience (AUD) Tag for the web inbox's Access application |
| `ALLOWED_EMAILS` | Yes | Comma-separated list of full email addresses allowed to sign in |

To [find the AUD tag](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/#get-your-aud-tag), go to **Zero Trust → Access controls → Applications**. Select **Edit** for the web inbox application and copy **Application Audience (AUD) Tag** from **Additional settings**.

### Change which addresses receive mail

Add or disable routing rules in Cloudflare Email Routing. You can do this without changing GitHub secrets or redeploying. Each new domain still needs three R2 lifecycle rules for automatic expiration.

When you open the inbox or select **Refresh mail**, CloudMail lists top-level prefixes in R2. A new domain appears after its first message arrives. Disabling routing stops future deliveries through that rule. The domain remains visible as long as it has archived mail.

The workflow omits Wrangler's `addresses` and `routes` and leaves MX records, Access policies and R2 lifecycle rules under your control. It uploads `ACCESS_TEAM`, `ACCESS_AUD` and `ALLOWED_EMAILS` as Worker secrets with each deployment. You can set `SPAM_SENDERS` and `SUSPECT_SENDERS` in the Worker dashboard. The workflow preserves these optional variables.

## Manual deployment and Cloudflare setup

If you use GitHub Actions, skip the local production configuration and secrets files. The Access, storage and routing instructions below apply to both deployment methods.

### 1. Choose hostnames and configure access

This example uses `mail.example.com` for the web inbox and `example.com` for incoming mail. The hostnames can differ. In Cloudflare Zero Trust, add a self-hosted Access application covering **all paths** on the web inbox hostname. Create an Allow policy for the intended users and configure a sign-in provider. Record the team name and application AUD. Use a separate sign-in mailbox so that a one-time code cannot get stuck in the very inbox you are trying to open.

Copy `wrangler.jsonc` to `wrangler.production.jsonc`, uncomment `routes` and set the web hostname. Keep `workers_dev: false`, `preview_urls: false` and `assets.run_worker_first: true`. Set the following variables.

| Variable | Example | Purpose |
| --- | --- | --- |
| `ACCESS_TEAM` | `my-team` | Team name from `https://my-team.cloudflareaccess.com` |
| `ACCESS_AUD` | Application AUD tag | Checks that the token was issued for this application |
| `SPAM_SENDERS` | `junk@example.org,@spam.example` | Optional. Classify an exact envelope sender or sender domain as spam. |
| `SUSPECT_SENDERS` | `@review.example` | Optional. Use the same matching rules to flag suspect mail. |

Create `.secrets.json` in the repository root. Git ignores this file. The Worker checks `ALLOWED_EMAILS` after verifying the Access token. Addresses are case-insensitive and must match in full. Wildcards are unsupported.

```json
{ "ALLOWED_EMAILS": "alice@example.org,bob@example.net" }
```

Following [Cloudflare Access guidance](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), the Worker fetches rotating public keys from the configured team endpoint. It verifies the RS256 signature, issuer, audience, expiration and optional not-before time of `Cf-Access-Jwt-Assertion`, then checks the email address. These checks cover pages, assets and all API endpoints. Moving a message also requires a same-origin POST with a custom header.

### 2. Configure R2 retention

```sh
npx wrangler login
npx wrangler r2 bucket create email
npx wrangler r2 bucket lifecycle list email
npm run lifecycle -- example.com example.net
```

Skip the create command if the `email` bucket already exists. Keep the bucket private with public `r2.dev` access and public custom domains disabled. The last command **only prints commands**. Review existing rules, then run each generated `lifecycle add` command or add the prefix rules under **Object Lifecycle Rules** in the bucket settings. Verify the result with `npx wrangler r2 bucket lifecycle list email`.

| Example object key | Retention |
| --- | --- |
| `example.com/spam/<id>.eml` | 3 days |
| `example.com/suspect/<id>.eml` | 7 days |
| `example.com/inbox/<id>.eml` | 90 days |
| `example.com/important/<id>.eml` | No expiration rule |

Omit the leading `/` from R2 keys and keep the trailing `/` on each prefix. Configure three rules per receiving domain. **A bucket-wide or domain-wide expiration rule would also delete important mail.** Check for overlaps with existing data and rules. R2 supports up to 1,000 rules per bucket. Deletion usually completes within 24 hours after expiration. See [R2 object lifecycles](https://developers.cloudflare.com/r2/buckets/object-lifecycles/).

R2 handles deletion without a scheduled Worker. The interface estimates expiration from each object's upload time and the retention periods in `shared/mail.ts`. It does not read live rules. **Without R2 lifecycle rules, mail never expires automatically.** The local simulation does not run remote lifecycle tasks.

Marking a message important copies its original bytes and summary to `important/`. The Worker verifies the size, ETag and source before deleting the old object. Removing the star restores the original category and restarts the retention period while preserving the original receipt time. Moves across prefixes are not atomic. If the copy succeeds and deletion fails, you may see two copies. Retry from the original folder and refresh.

### 3. Deploy the Worker and configure Email Routing

```sh
npm run build
npx wrangler deploy -c wrangler.production.jsonc --dry-run
npx wrangler deploy -c wrangler.production.jsonc --secrets-file .secrets.json
```

To update the allowlist later, run `npx wrangler secret put ALLOWED_EMAILS -c wrangler.production.jsonc`. Keep production configuration and secrets out of Git. Deploying again with `--secrets-file` reapplies the values in that file.

Enable Email Routing for the receiving domain and verify MX and TXT records as prompted. If another provider already handles incoming mail, check how switching MX records will affect delivery. Choose one way to manage the rules.

- **Cloudflare dashboard** — Create an address-specific or catch-all rule in Email Routing. Choose **Send to a Worker** and select `cf-mail`. Start with a single test address if you prefer. See [Email Routing rules](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/).
- **Wrangler** — After enabling Email Routing, add `"addresses": ["hello@example.com"]` at the top level of the production configuration and redeploy. Use `"*@example.com"` for a catch-all on the root domain and specific addresses for subdomains. Wrangler synchronizes the rules it manages during deployment. See [Wrangler addresses](https://developers.cloudflare.com/workers/wrangler/configuration/#top-level-only-keys).

CloudMail can archive only [messages Cloudflare delivers to email()](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/). Messages rejected upstream never reach the Worker. The SMTP envelope recipient `message.to` determines the R2 domain prefix. The message's `To` header has no effect on storage.

### 4. Verify the deployment

1. Visit the site and `/api/session` with both an allowed and an unlisted account. Only the allowed account should see session data.
2. Send a test message to a routed address and check the R2 key, body, attachments and original message. Try the subject `[spam] test` to exercise the suspect rule.
3. Star a message and refresh. Verify that the original is readable in `important/` and gone from the original folder. Remove the star and check the restored category and retention period.
4. Configure three R2 lifecycle rules and Email Routing for a new domain. Send a message and select **Refresh mail**. Verify that the domain is available in the switcher.

## Classification and storage

The first matching rule in [worker/classify.ts](worker/classify.ts) wins.

| Condition | Folder |
| --- | --- |
| Sender matches `SPAM_SENDERS` | Spam |
| Sender matches `SUSPECT_SENDERS` | Suspect |
| Positive `X-Spam-Flag`, `X-Spam-Status` starting with Yes, or `X-Spam-Score ≥ 8` | Spam |
| Positive `X-Suspected-Spam`, score ≥ 5, or a suspicious subject keyword | Suspect |
| Everything else | Inbox |

These rules are heuristics. Custom headers can be missing or supplied by the sender. Do not use them for authentication or assume they contain a trusted Cloudflare spam score. Adjust the rules if you see false positives.

Each message occupies one R2 object, with attachments inside the original MIME message. Lists use object metadata and cursor pagination without a separate database. Only objects written with CloudMail's metadata appear in the message list. For messages larger than 2 MiB or messages that fail to parse, CloudMail preserves the original and shows a shorter summary. Attachment indicators may be incomplete. The browser fetches and parses the full message when opened. You can download the original even if its MIME structure is malformed.

## Run the tests

```sh
npm run check
npm test
npx playwright install chromium
npm run test:e2e
```

End-to-end tests use isolated local R2 data at `127.0.0.1:8796`. Set `PLAYWRIGHT_CHANNEL=chrome` to use an installed copy of Chrome. Tests use sample mail or locally signed tokens and require no production secrets.

[Back to top](#cloudmail) · [简体中文](README.cn.md)
