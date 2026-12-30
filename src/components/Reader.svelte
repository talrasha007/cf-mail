<script lang="ts">
  import { language } from '../language.svelte.ts';
  import { onMount } from 'svelte';
  import {
    ArrowLeft,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Download,
    FileArchive,
    FileText,
    Inbox,
    Mail as Envelope,
    MailOpen,
    Paperclip,
    ShieldAlert,
    Star,
  } from '@lucide/svelte';
  import type { Mail } from '../../shared/mail.ts';
  import { retention } from '../../shared/mail.ts';
  import { reasonText, errors, type ErrorCode } from '../../shared/locale.ts';
  import * as api from '../api.ts';
  import { bytes, dateText, calendarDate } from '../format.ts';
  import Avatar from './Avatar.svelte';
  import HtmlBody from './HtmlBody.svelte';

  const t = $derived(language.messages);
  let {
    mail,
    domain,
    demo,
    trusted,
    trust,
    read,
    busy,
    previous,
    next,
    back,
    move,
    mark,
    step,
  }: {
    mail: Mail | undefined;
    domain: string;
    demo: boolean;
    trusted: string[];
    trust: (address: string, value: boolean) => void;
    read: boolean;
    busy: boolean;
    previous: boolean;
    next: boolean;
    back: () => void;
    move: () => void;
    mark: (value: boolean) => void;
    step: (by: number) => void;
  } = $props();

  let content = $state.raw<Awaited<ReturnType<typeof api.read>>>();
  let problem = $state<ErrorCode>();
  const reason = $derived(mail ? reasonText(mail.reason, language.current) : '');
  let expanded = $state(false);
  let plain = $state(false);
  let fallback = $state(false);
  const files = $derived(
    content?.files
      .filter((file) => !file.inline || !content?.html || plain || fallback)
      .map((file) => ({ ...file, filename: file.name || t.attachment + ' ' + file.index })) || [],
  );
  const starred = $derived(mail?.folder === 'important');
  const markLabel = $derived(read ? t.markUnread : t.markRead);

  // Parent keys this component by mail ID. Abandon in-flight downloads on navigation.
  onMount(() => {
    if (!mail) return;
    const controller = new AbortController();
    api
      .read(domain, mail, controller.signal)
      .then((result) => (content = result))
      .catch((error) => {
        if (!controller.signal.aborted) problem = api.errorCode(error, 'preview');
      });
    return () => controller.abort();
  });

  function download(name: string, blob: Blob) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
</script>

{#if mail}
  <header class="reader-toolbar">
    <button class="icon mobile" aria-label={t.back} onclick={back}><ArrowLeft size={20} /></button>
    <button
      class={['tool', { starred }]}
      disabled={busy}
      onclick={move}
      title={starred ? t.unstarTitle(t.folders[mail.category]) : t.starTitle}
    >
      <Star size={18} fill={starred ? 'currentColor' : 'none'} />{starred ? t.unstar : t.star}
    </button>
    <span class="divider"></span>
    <button class="icon" aria-label={markLabel} title={markLabel} onclick={() => mark(!read)}>
      {#if read}<Envelope size={18} />{:else}<MailOpen size={18} />{/if}
    </button>
    <a
      class="icon"
      title={t.original + ' (.eml)'}
      aria-label={t.original}
      href={api.url(domain, mail)}
      download
    >
      <Download size={18} />
    </a>
    <div class="spacer"></div>
    <button
      class="icon"
      title={t.previous}
      aria-label={t.previous}
      disabled={!previous}
      onclick={() => step(-1)}
    >
      <ChevronLeft size={20} />
    </button>
    <button class="icon" title={t.next} aria-label={t.next} disabled={!next} onclick={() => step(1)}>
      <ChevronRight size={20} />
    </button>
  </header>
  <div class="article-scroll">
    <article>
      <h2 dir="auto">{content?.subject || mail.subject || t.noSubject}</h2>
      <div class="sender">
        <Avatar large from={mail.from || t.noSender} name={mail.name} />
        <div class="addresses">
          <div>
            <strong>{content?.name || mail.name || mail.from || t.noSender}</strong>
            {#if content?.name || mail.name}<span class="address">
                &lt;{content?.from || mail.from || t.noSender}&gt;
              </span>{/if}
          </div>
          <button
            class="recipient"
            aria-label={t.details}
            title={t.details}
            aria-expanded={expanded}
            onclick={() => (expanded = !expanded)}
          >
            {t.to} <bdi>{mail.to}</bdi><ChevronDown size={14} />
          </button>
        </div>
        <time datetime={new Date(mail.received).toISOString()}>{dateText(mail.received, true)}</time>
      </div>
      {#if expanded}
        <dl class="details">
          {#if mail.envelopeFrom !== undefined}<dt>{t.envelope}</dt>
            <dd>{mail.envelopeFrom || '<>'}</dd>{/if}
          <dt>{t.delivered}</dt>
          <dd>{mail.to}</dd>
          <dt>{t.category}</dt>
          <dd>{t.folders[mail.category]} · {reason}</dd>
          <dt>{t.size}</dt>
          <dd>{bytes(mail.size)}</dd>
          {#if content?.messageId}<dt>Message-ID</dt>
            <dd>{content.messageId}</dd>{/if}
          <dt>{t.key}</dt>
          <dd>{domain}/{mail.folder}/{mail.id}.eml</dd>
        </dl>
      {/if}
      {#if mail.category !== 'inbox'}
        <div class="warning"><ShieldAlert size={17} />{t.warning(reason)}</div>
      {/if}
      {#if problem}
        <p class="error" role="alert">{errors[problem][language.current]}</p>
      {:else if content}
        {#if content.html && !fallback}
          <button class="view-mode" onclick={() => (plain = !plain)}>
            {plain ? t.html : t.plain}
          </button>
        {/if}
        {#if content.html && !plain && !fallback}
          <HtmlBody
            html={content.html}
            files={content.files}
            sender={mail.category === 'inbox' ? content.verified : null}
            normal={mail.category === 'inbox'}
            {demo}
            {trusted}
            {trust}
            failed={() => (fallback = true)}
          />
        {:else}
          {#if fallback}<p class="warning">{t.plainFallback}</p>{/if}
          <div class="body-text" dir="auto">
            {#each (content.text || t.noBody).split(/\r?\n\r?\n/) as paragraph}<p>
                {paragraph}
              </p>{/each}
          </div>
        {/if}
        {#if files.length}
          <section class="attachments">
            <h3><Paperclip size={16} />{t.attachments} ({files.length})</h3>
            <div class="files">
              {#each files as { filename, blob }}
                <button
                  class="file"
                  title={t.download + ' ' + filename}
                  onclick={() => download(filename, blob)}
                >
                  <span class="filetype">
                    {#if /\.(zip|rar|gz|7z)$/i.test(filename)}<FileArchive size={23} />{:else}<FileText
                        size={23}
                      />{/if}
                  </span>
                  <span class="file-meta">
                    <b>{filename}</b><small>{bytes(blob.size)}</small>
                  </span>
                  <Download size={17} />
                </button>
              {/each}
            </div>
          </section>
        {/if}
      {:else}
        <div class="skeleton" aria-label={t.loadingBody}></div>
      {/if}
      <footer class="expiry">
        {#if mail.expires}
          <Clock3 size={15} />{t.expires(calendarDate(mail.expires), retention[mail.folder]!)}
        {:else}
          <Star size={15} />{t.permanent(t.folders[mail.category], retention[mail.category])}
        {/if}
      </footer>
    </article>
  </div>
{:else}
  <button class="icon mobile" aria-label={t.back} onclick={back}><ArrowLeft size={20} /></button>
  <div class="empty"><Inbox size={35} strokeWidth={1.4} />{t.selectMail}</div>
{/if}
