<script lang="ts">
  import { language } from '../language.svelte.ts';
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
  import { folders, retention, type Folder, type Page, type Session } from '../../shared/mail.ts';
  const t = $derived(language.messages);
  let {
    user,
    domain,
    folder,
    pages,
    seen,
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
    pages: Partial<Record<Folder, Page & { remainingUnread?: number | null }>>;
    seen: Record<string, boolean>;
    trusted: string[];
    trust: (address: string, value: boolean) => void;
    switchDomain: (value: string) => void;
    choose: (f: Folder) => void;
    close: () => void;
    disabled: boolean;
  } = $props();
  const icons = { inbox: Inbox, important: Star, suspect: ShieldQuestion, spam: Trash2 };
  const navigation = $derived(
    folders.map((f) => {
      const page = pages[f];
      const pending = page?.cursor && page.remainingUnread == null;
      const unread = page
        ? page.messages.filter((m) => !seen[m.id]).length + (page.remainingUnread ?? 0)
        : 0;
      const failed = page?.remainingUnread === null;
      return { f, Icon: icons[f], pending, unread, failed };
    }),
  );
  const themes = [
    { value: 'system', Icon: Monitor },
    { value: 'light', Icon: Sun },
    { value: 'dark', Icon: Moon },
  ] as const;
  let settings: HTMLDialogElement;
</script>

<div class="brand">
  <img src="/logo.svg" alt="" width="34" height="34" />CloudMail
  <button class="icon mobile drawer-close" aria-label={t.closeNav} onclick={close}>
    <X size={18} />
  </button>
</div>
<label class="domain">
  <Globe2 size={17} /><span>{domain || t.noDomain}</span><ChevronDown size={16} />
  <select
    aria-label={t.switchDomain}
    value={domain}
    {disabled}
    onchange={(e) => switchDomain(e.currentTarget.value)}
  >
    {#each user.domains as name}<option value={name}>{name}</option>{/each}
  </select>
</label>
<nav aria-label={t.folderNav}>
  <h2>{t.mailbox}</h2>
  {#each navigation as { f, Icon, pending, unread, failed } (f)}
    <button
      aria-current={folder === f ? 'page' : undefined}
      class={{ active: folder === f }}
      {disabled}
      onclick={() => choose(f)}
    >
      <Icon size={19} />{t.folders[f]}
      {#if pending}
        <span class="count" title={failed ? t.countFailed : t.counting}>
          {failed ? '–' : '…'}
        </span>
      {:else if unread}
        <span class="count" title={t.unread(unread)}>{unread}</span>
      {/if}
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
  <button class="icon" aria-label={t.settings} title={t.settings} onclick={() => settings.showModal()}>
    <Settings2 size={18} />
  </button>
</div>

<dialog bind:this={settings} aria-label={t.settings}>
  <header>
    <h2>{t.settings}</h2>
    <button class="icon" aria-label={t.closeSettings} onclick={() => settings.close()}>
      <X size={18} />
    </button>
  </header>
  <div class="settings-body">
    <strong><ShieldCheck size={18} />{user.demo ? t.demo : 'Cloudflare Access'}</strong>
    <p>{user.email} · {user.demo ? t.simulated : t.verified}</p>
    <label class="language">
      {t.language}
      <select
        value={language.preference}
        onchange={(event) => language.select(event.currentTarget.value)}
      >
        <option value="system">{t.system}</option>
        <option value="zh" lang="zh-CN">简体中文</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
    <h3 id="appearance">{t.appearance}</h3>
    <div class="themes" role="group" aria-labelledby="appearance">
      {#each themes as { value, Icon }}
        <button aria-pressed={theme.preference === value} onclick={() => theme.select(value)}>
          <Icon size={16} />{t[value]}
        </button>
      {/each}
    </div>
    <h3>{t.autoImages}</h3>
    <p>{t.imageHelp(domain)}</p>
    {#each trusted as address (address)}
      <div class="trusted">
        <bdi>{address}</bdi><button
          onclick={() => trust(address, false)}
          aria-label={t.remove + ' ' + address}
        >
          {t.remove}
        </button>
      </div>
    {:else}
      <p>{t.noTrusted}</p>
    {/each}
    <h3>{t.retention}</h3>
    {#each folders as f}
      <div class="rule">
        <span>{t.folders[f]}</span><code>{f}/</code><b>
          {retention[f] ? t.days(retention[f]) : t.forever}
        </b>
      </div>
    {/each}
    <p>{t.retentionHelp}</p>
    <p>{t.localHelp}</p>
    {#if !user.demo}<a href="/cdn-cgi/access/logout">{t.logout}</a>{/if}
  </div>
</dialog>
