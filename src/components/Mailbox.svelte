<script lang="ts">
  import { language } from '../language.svelte.ts';
  import { onMount } from 'svelte';
  import {
    Check,
    Inbox,
    ListFilter,
    LoaderCircle,
    Menu,
    Moon,
    Paperclip,
    RefreshCw,
    Search,
    Sun,
    X,
  } from '@lucide/svelte';
  import { folders, type Folder, type Mail, type Page, type Session } from '../../shared/mail.ts';
  import { errors, type ErrorCode } from '../../shared/locale.ts';
  import * as api from '../api.ts';
  import { theme } from '../theme.svelte.ts';
  import { dateText } from '../format.ts';
  import { imagePreferenceKey, readPreferences } from '../image-preferences.ts';
  import Avatar from './Avatar.svelte';
  import Sidebar from './Sidebar.svelte';
  import Reader from './Reader.svelte';

  const t = $derived(language.messages);
  const switchLabel = $derived(theme.dark ? t.lightSwitch : t.darkSwitch);
  $effect(() => {
    document.documentElement.dataset.theme = theme.preference;
    document.documentElement.lang = language.current === 'zh' ? 'zh-CN' : 'en';
  });

  let user = $state<Session>();
  let domain = $state('');
  let folder = $state<Folder>('inbox');
  type FolderPage = Page & { remainingUnread?: number | null };
  let pages = $state<Partial<Record<Folder, FolderPage>>>({});
  let selected = $state<Mail>();
  let seen = $state<Record<string, boolean>>({});
  let search = $state<HTMLInputElement>()!;
  let results = $state<HTMLDivElement>()!;
  let query = $state('');
  const filters = ['all', 'unread', 'attachments'] as const;
  let filter = $state<(typeof filters)[number]>('all');
  let filtersOpen = $state(false);
  let drawer = $state(false);
  let reading = $state(false);
  let loading = $state(false);
  let moving = $state(false);
  let problem = $state<ErrorCode>();
  let notice = $state<Mail>();
  let timer: ReturnType<typeof setTimeout>;
  const page = $derived(pages[folder]);
  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return (page?.messages ?? []).filter(
      (m) =>
        (!q || [m.name, m.from, m.subject, m.to, m.preview].some((v) => v.toLowerCase().includes(q))) &&
        (filter === 'all' || (filter === 'attachments' ? m.attachments : !seen[m.id])),
    );
  });
  const index = $derived(filtered.findIndex((m) => m.id === selected?.id));
  const storageKey = $derived('cfmail:read:' + user?.email + ':' + domain);
  const mobile = () => matchMedia('(max-width: 760px)').matches;
  let trusted = $state<string[]>([]);
  const preferenceKey = $derived(imagePreferenceKey(user?.email || '', domain));

  function trust(address: string, value: boolean) {
    const preferences = new Set(readPreferences(preferenceKey));
    if (value) preferences.add(address);
    else preferences.delete(address);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify([...preferences]));
      trusted = [...preferences];
    } catch {
      problem = 'storage';
    }
  }

  function persistReadState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(seen));
    } catch {
      /* session only */
    }
  }

  function mark(value: boolean) {
    if (!selected) return;
    seen[selected.id] = value;
    persistReadState();
  }

  function open(m: Mail | undefined, explicit = true) {
    selected = explicit || !mobile() ? m : undefined;
    reading = !!selected && explicit;
    if (selected) mark(true);
  }

  function back() {
    reading = false;
    // Unmount the mobile reader so a one-time image grant ends on return to the list.
    if (mobile()) selected = undefined;
  }

  function choose(f: Folder, target?: Mail) {
    drawer = false;
    notice = undefined;
    query = '';
    filter = 'all';
    filtersOpen = false;
    folder = f;
    if (results) results.scrollTop = 0;
    open(target ?? pages[f]?.messages[0], !!target);
  }

  // The browser owns read state. Count the rest without downloading full mail summaries.
  async function countRemaining(f: Folder, view: FolderPage) {
    const start = view.cursor;
    if (!start) return;
    let cursor: string | undefined = start;
    let count = 0;
    try {
      while (cursor) {
        const result = await api.listIds(domain, f, cursor);
        if (view !== pages[f] || start !== view.cursor) return;
        for (const id of result.ids) if (!seen[id]) count++;
        cursor = result.cursor;
      }
      view.remainingUnread = count;
    } catch {
      if (view === pages[f] && start === view.cursor) view.remainingUnread = null;
    }
  }

  async function refresh(newDomain?: string) {
    if (loading || moving) return;
    loading = true;
    problem = undefined;
    notice = undefined;
    try {
      if (newDomain === undefined) {
        const session = await api.session();
        const preferred = session.email.split('@')[1];
        if (!session.domains.includes(domain) || session.email !== user?.email) {
          newDomain = session.domains.includes(preferred) ? preferred : (session.domains[0] ?? '');
        }
        user = session;
      }
      if (newDomain !== undefined) {
        drawer = false;
        pages = {};
        selected = undefined;
        domain = newDomain;
        trusted = domain ? readPreferences(preferenceKey) : [];
        folder = 'inbox';
        reading = false;
        query = '';
        filter = 'all';
        seen = {};
      }
      if (!domain) return;
      const entries = await Promise.all(
        folders.map(async (f) => [f, await api.list(domain, f)] as const),
      );
      pages = Object.fromEntries(entries);
      if (newDomain) {
        try {
          seen = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
        } catch {
          seen = {};
        }
        if (user?.demo && !Object.keys(seen).length) {
          pages.inbox?.messages.forEach((m, i) => {
            if (![1, 2, 4, 7].includes(i)) seen[m.id] = true;
          });
        }
      }
      for (const f of folders) void countRemaining(f, pages[f]!);
      const same = page?.messages.find((m) => m.id === selected?.id);
      if (same) selected = same;
      else open(filtered[0], false);
    } catch (error) {
      problem = api.errorCode(error);
    } finally {
      loading = false;
    }
  }

  async function loadMore() {
    if (!page?.cursor || loading || moving) return;
    loading = true;
    problem = undefined;
    const current = folder;
    try {
      const extra = await api.list(domain, current, page.cursor);
      const list = pages[current]!;
      const known = new Set(list.messages.map((m) => m.id));
      const added = extra.messages.filter((m) => !known.has(m.id));
      list.messages.push(...added);
      list.cursor = extra.cursor;
      if (!extra.cursor) list.remainingUnread = 0;
      else if (typeof list.remainingUnread === 'number') {
        list.remainingUnread = Math.max(
          0,
          list.remainingUnread - added.filter((m) => !seen[m.id]).length,
        );
      } else {
        void countRemaining(current, list);
      }
    } catch (error) {
      problem = api.errorCode(error);
    } finally {
      loading = false;
    }
  }

  async function move() {
    if (!selected || loading || moving) return;
    moving = true;
    problem = undefined;
    notice = undefined;
    const old = selected;
    const position = index;
    try {
      const saved = await api.important(domain, old);
      const origin = pages[old.folder]!;
      origin.messages = origin.messages.filter((m) => m.id !== old.id);
      const destination = pages[saved.folder]!;
      destination.messages.unshift(saved);
      destination.messages.sort((a, b) => b.received - a.received);
      seen[saved.id] = !!seen[old.id];
      delete seen[old.id];
      persistReadState();
      if (selected?.id === old.id) open(filtered[position] ?? filtered.at(-1), false);
      notice = saved;
      clearTimeout(timer);
      timer = setTimeout(() => (notice = undefined), 5000);
    } catch (error) {
      problem = api.errorCode(error);
    } finally {
      moving = false;
    }
  }

  function step(by: number) {
    const m = filtered[index + by];
    if (m) {
      open(m);
      document.getElementById(m.id)?.scrollIntoView({ block: 'nearest' });
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]'))
      return;
    if (event.key === 'Escape') {
      if (filtersOpen) filtersOpen = false;
      else if (drawer) drawer = false;
      else if (document.activeElement === search) {
        query = '';
        search.blur();
      } else back();
    }
    if (drawer || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
      return;
    if (event.key === '/' && search) {
      event.preventDefault();
      back();
      search.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      step(event.key === 'ArrowDown' ? 1 : -1);
    }
  }

  onMount(() => {
    void refresh();
    function sync(event: StorageEvent) {
      language.sync(event);
      if (!event.key || event.key === preferenceKey) trusted = readPreferences(preferenceKey);
    }
    window.addEventListener('storage', sync);
    window.addEventListener('languagechange', language.detect);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('languagechange', language.detect);
      clearTimeout(timer);
    };
  });
</script>

<svelte:head><title>{t.folders[folder]} · CloudMail</title></svelte:head>
<svelte:window
  onkeydown={keys}
  onstorage={theme.sync}
  onclick={(e) => {
    if (!(e.target as Element)?.closest('.filter-wrap')) filtersOpen = false;
  }}
/>

{#if user}
  <main class={{ reading, drawer }}>
    {#if drawer}<button class="shade" aria-label={t.closeSidebar} onclick={() => (drawer = false)}
      ></button>{/if}
    <aside>
      <Sidebar
        {user}
        {domain}
        {folder}
        {pages}
        {seen}
        {trusted}
        {trust}
        disabled={loading || moving || !domain}
        switchDomain={(d) => refresh(d)}
        choose={(f) => choose(f)}
        close={() => (drawer = false)}
      />
    </aside>
    <section class="mail-list" aria-label={t.list}>
      <header class="list-heading">
        <button class="icon mobile" aria-label={t.openNav} onclick={() => (drawer = true)}>
          <Menu size={19} />
        </button>
        <h1>{t.folders[folder]}</h1>
        <div class="spacer"></div>
        <button
          class="icon"
          aria-label={switchLabel}
          title={switchLabel}
          onclick={() => theme.select(theme.dark ? 'light' : 'dark')}
        >
          {#if theme.dark}<Sun size={18} />{:else}<Moon size={18} />{/if}
        </button>
        <button
          class="icon"
          aria-label={t.refreshMail}
          title={t.refreshMail}
          disabled={loading || moving}
          onclick={() => refresh()}
        >
          <RefreshCw size={17} class={loading ? 'spin' : ''} />
        </button>
        <div class="filter-wrap">
          <button
            class={['icon', { filtering: filter !== 'all' }]}
            aria-label={t.filter}
            title={t.filter}
            aria-expanded={filtersOpen}
            onclick={() => (filtersOpen = !filtersOpen)}
          >
            <ListFilter size={19} />
          </button>
          {#if filtersOpen}
            <div class="popover">
              {#each filters as choice}
                <button
                  onclick={() => {
                    filter = choice;
                    filtersOpen = false;
                    results.scrollTop = 0;
                  }}
                >
                  {t.filters[choice]}{#if filter === choice}<Check size={15} />{/if}
                </button>
              {/each}
            </div>
          {/if}
        </div>
      </header>
      <div class="search">
        <Search size={17} />
        <input
          bind:this={search}
          bind:value={query}
          oninput={() => (results.scrollTop = 0)}
          placeholder={t.search}
          aria-label={t.search}
        />
        {#if query}<button aria-label={t.clear} onclick={() => (query = '')}>
            <X size={15} />
          </button>{:else}<kbd>/</kbd>{/if}
      </div>
      {#if filter !== 'all'}<button class="chip" onclick={() => (filter = 'all')}>
          {t.filters[filter]}<X size={13} />
        </button>{/if}
      <div class="results" bind:this={results}>
        {#each filtered as m (m.id)}
          <button
            id={m.id}
            class={['row', { selected: selected?.id === m.id, unread: !seen[m.id] }]}
            aria-current={selected?.id === m.id ? 'true' : undefined}
            onclick={() => open(m)}
          >
            <Avatar name={m.name} from={m.from || t.noSender} />
            <span class="row-main">
              <span class="row-top">
                <b>{m.name || m.from || t.noSender}</b>
                {#if m.attachments}<Paperclip size={13} />{/if}
                <time>{dateText(m.received)}</time>
              </span>
              <span class="subject">{m.subject || t.noSubject}</span>
              <span class="preview">
                {m.previewUnavailable ? t.openPreview : m.preview || t.noBody}
              </span>
            </span>
          </button>
        {:else}
          <div class="empty">
            {#if loading}<LoaderCircle class="spin" size={24} />{t.loading}
            {:else if !domain}<Inbox size={32} />{t.firstMail}
            {:else}<Inbox size={32} />{query || filter !== 'all' ? t.noMatches : t.empty}{/if}
          </div>
        {/each}
        {#if page?.cursor}
          <button class="more" disabled={loading} onclick={loadMore}>
            {query || filter !== 'all' ? t.older : t.loadMore}
          </button>
        {/if}
      </div>
    </section>
    <section class="reader" aria-label={t.reader}>
      {#key selected?.id}
        <Reader
          mail={selected}
          demo={user.demo}
          {trusted}
          {trust}
          {domain}
          read={!!selected && !!seen[selected.id]}
          busy={loading || moving}
          previous={index > 0}
          next={index >= 0 && index < filtered.length - 1}
          {back}
          {move}
          {mark}
          {step}
        />
      {/key}
    </section>
    {#if problem}
      <div class="toast" role="alert">
        {errors[problem][language.current]}<button onclick={() => refresh()}>{t.refresh}</button><button
          aria-label={t.close}
          onclick={() => (problem = undefined)}
        >
          <X size={15} />
        </button>
      </div>
    {:else if notice}
      <div class="toast" role="status">
        <Check size={17} />{t.moved(t.folders[notice.folder])}
        <button onclick={() => notice && choose(notice.folder, notice)}>{t.view}</button>
      </div>
    {/if}
  </main>
{:else}
  <div class="empty">
    {#if problem}{errors[problem][language.current]}<button
        class="more"
        onclick={() => location.reload()}
      >
        {t.login}
      </button>
    {:else}<LoaderCircle class="spin" size={26} />{t.opening}{/if}
  </div>
{/if}
