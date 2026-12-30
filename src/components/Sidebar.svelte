<script lang="ts">
  import {
    ChevronDown,
    Globe2,
    Inbox,
    Monitor,
    Moon,
    Settings2,
    ShieldCheck,
    ShieldQuestion,
    Star,
    Sun,
    Trash2,
    X,
  } from '@lucide/svelte';
  import { theme } from '../theme.svelte.ts';
  import {
    folders,
    labels,
    retention,
    type Folder,
    type Page,
    type Session,
  } from '../../shared/mail.ts';
  let {
    user,
    domain,
    folder,
    pages,
    trusted,
    trust,
    switchDomain,
    choose,
    close,
    disabled,
  }: {
    user: Session;
    domain: string;
    folder: Folder;
    pages: Partial<Record<Folder, Page>>;
    trusted: string[];
    trust: (address: string, value: boolean) => void;
    switchDomain: (value: string) => void;
    choose: (f: Folder) => void;
    close: () => void;
    disabled: boolean;
  } = $props();
  const icons = { inbox: Inbox, important: Star, suspect: ShieldQuestion, spam: Trash2 };
  const themes = [
    { value: 'system', label: '跟随系统', Icon: Monitor },
    { value: 'light', label: '浅色', Icon: Sun },
    { value: 'dark', label: '深色', Icon: Moon },
  ] as const;
  let settings: HTMLDialogElement;
</script>

<div class="brand">
  <img src="/logo.svg" alt="" width="34" height="34" />CloudMail
  <button class="icon mobile drawer-close" aria-label="关闭导航" onclick={close}>
    <X size={18} />
  </button>
</div>
<label class="domain">
  <Globe2 size={17} /><span>{domain || '暂无收件域名'}</span><ChevronDown size={16} />
  <select
    aria-label="切换域名"
    value={domain}
    {disabled}
    onchange={(e) => switchDomain(e.currentTarget.value)}
  >
    {#each user.domains as name}<option value={name}>{name}</option>{/each}
  </select>
</label>
<nav aria-label="邮件文件夹">
  <h2>邮箱</h2>
  {#each folders.map((f) => ({ f, Icon: icons[f], page: pages[f] })) as { f, Icon, page } (f)}
    <button
      aria-current={folder === f ? 'page' : undefined}
      class={{ active: folder === f }}
      {disabled}
      onclick={() => choose(f)}
    >
      <Icon size={19} />{labels[f]}
      <span class="count">{page ? page.messages.length + (page.cursor ? '+' : '') : ''}</span>
    </button>
  {/each}
</nav>
<div class="sky"></div>
<div class="profile">
  <span class="profile-avatar">{user.email[0].toUpperCase()}</span>
  <div class="identity" title={user.email}>
    <b>{user.email.split('@')[0]}</b>
    <span>{user.email}</span>
  </div>
  <button class="icon" aria-label="邮箱设置" title="邮箱设置" onclick={() => settings.showModal()}>
    <Settings2 size={18} />
  </button>
</div>

<dialog bind:this={settings} aria-label="邮箱设置">
  <header>
    <h2>邮箱设置</h2>
    <button class="icon" aria-label="关闭设置" onclick={() => settings.close()}><X size={18} /></button>
  </header>
  <div class="settings-body">
    <strong><ShieldCheck size={18} />{user.demo ? '本地演示' : 'Cloudflare Access'}</strong>
    <p>{user.email} · {user.demo ? '模拟 R2 存储' : '已通过白名单验证'}</p>
    <h3 id="appearance">外观</h3>
    <div class="themes" role="group" aria-labelledby="appearance">
      {#each themes as { value, label, Icon }}
        <button aria-pressed={theme.preference === value} onclick={() => theme.select(value)}>
          <Icon size={16} />{label}
        </button>
      {/each}
    </div>
    <h3>自动显示远程图片</h3>
    <p>仅对当前浏览器中{domain || '当前域名'}收到的正常邮件生效。疑似和垃圾邮件始终需要手动显示。</p>
    {#each trusted as address (address)}
      <div class="trusted">
        <bdi>{address}</bdi><button
          onclick={() => trust(address, false)}
          aria-label={'移除 ' + address}
        >
          移除
        </button>
      </div>
    {:else}
      <p>还没有信任的发件人。</p>
    {/each}
    <h3>邮件保留策略</h3>
    {#each folders as f}
      <div class="rule">
        <span>{labels[f]}</span><code>{f}/</code><b>{retention[f] ? retention[f] + ' 天' : '永久'}</b>
      </div>
    {/each}
    <p>
      以上为预期保留时间，实际删除由 R2
      桶的生命周期规则执行。取消重要后，邮件移回原分类并重新计算保留时间。
    </p>
    <p>已读状态仅保存在当前浏览器。搜索范围为当前文件夹的发件人、收件人、主题和摘要。</p>
    {#if !user.demo}<a href="/cdn-cgi/access/logout">退出登录</a>{/if}
  </div>
</dialog>
