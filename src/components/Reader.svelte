<script lang="ts">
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
  import { labels, retention } from '../../shared/mail.ts';
  import * as api from '../api.ts';
  import { bytes, dateText } from '../format.ts';
  import Avatar from './Avatar.svelte';
  import HtmlBody from './HtmlBody.svelte';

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
  let problem = $state('');
  let expanded = $state(false);
  let plain = $state(false);
  let fallback = $state(false);
  const files = $derived(
    content?.files.filter((file) => !file.inline || !content?.html || plain || fallback) || [],
  );
  const starred = $derived(mail?.folder === 'important');
  const markLabel = $derived(read ? '标为未读' : '标为已读');

  // Parent keys this component by mail ID. Abandon in-flight downloads on navigation.
  onMount(() => {
    if (!mail) return;
    const controller = new AbortController();
    api
      .read(domain, mail, controller.signal)
      .then((result) => (content = result))
      .catch((error) => {
        if (!controller.signal.aborted)
          problem =
            error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
              ? error.message
              : '无法预览邮件，可尝试下载原文';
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
    <button class="icon mobile" aria-label="返回列表" onclick={back}><ArrowLeft size={20} /></button>
    <button
      class={['tool', { starred }]}
      disabled={busy}
      onclick={move}
      title={starred ? '移回' + labels[mail.category] + '，重新计算保留期' : '保存到重要邮件，永久保留'}
    >
      <Star size={18} fill={starred ? 'currentColor' : 'none'} />{starred ? '取消重要' : '标为重要'}
    </button>
    <span class="divider"></span>
    <button class="icon" aria-label={markLabel} title={markLabel} onclick={() => mark(!read)}>
      {#if read}<Envelope size={18} />{:else}<MailOpen size={18} />{/if}
    </button>
    <a class="icon" title="下载原文 (.eml)" aria-label="下载原文" href={api.url(domain, mail)} download>
      <Download size={18} />
    </a>
    <div class="spacer"></div>
    <button
      class="icon"
      title="上一封"
      aria-label="上一封"
      disabled={!previous}
      onclick={() => step(-1)}
    >
      <ChevronLeft size={20} />
    </button>
    <button class="icon" title="下一封" aria-label="下一封" disabled={!next} onclick={() => step(1)}>
      <ChevronRight size={20} />
    </button>
  </header>
  <div class="article-scroll">
    <article>
      <h2 dir="auto">{content?.subject || mail.subject}</h2>
      <div class="sender">
        <Avatar large from={mail.from} name={mail.name} />
        <div class="addresses">
          <div>
            <strong>{content?.name || mail.name || mail.from}</strong>
            {#if content?.name || mail.name}<span class="address">
                &lt;{content?.from || mail.from}&gt;
              </span>{/if}
          </div>
          <button
            class="recipient"
            aria-label="邮件详情"
            title="邮件详情"
            aria-expanded={expanded}
            onclick={() => (expanded = !expanded)}
          >
            收件人 <bdi>{mail.to}</bdi><ChevronDown size={14} />
          </button>
        </div>
        <time datetime={new Date(mail.received).toISOString()}>{dateText(mail.received, true)}</time>
      </div>
      {#if expanded}
        <dl class="details">
          {#if mail.envelopeFrom !== undefined}<dt>信封发件人</dt>
            <dd>{mail.envelopeFrom || '<>'}</dd>{/if}
          <dt>投递地址</dt>
          <dd>{mail.to}</dd>
          <dt>入站分类</dt>
          <dd>{labels[mail.category]} · {mail.reason}</dd>
          <dt>邮件大小</dt>
          <dd>{bytes(mail.size)}</dd>
          {#if content?.messageId}<dt>Message-ID</dt>
            <dd>{content.messageId}</dd>{/if}
          <dt>R2 对象键</dt>
          <dd>{domain}/{mail.folder}/{mail.id}.eml</dd>
        </dl>
      {/if}
      {#if mail.category !== 'inbox'}
        <div class="warning"><ShieldAlert size={17} />{mail.reason}，请谨慎处理邮件内容和附件。</div>
      {/if}
      {#if problem}
        <p class="error" role="alert">{problem}</p>
      {:else if content}
        {#if content.html && !fallback}
          <button class="view-mode" onclick={() => (plain = !plain)}>
            {plain ? '查看 HTML' : '查看纯文本'}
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
          {#if fallback}<p class="warning">无法显示 HTML 排版，已切换为纯文本。</p>{/if}
          <div class="body-text" dir="auto">
            {#each (content.text || '（无正文）').split(/\r?\n\r?\n/) as paragraph}<p>
                {paragraph}
              </p>{/each}
          </div>
        {/if}
        {#if files.length}
          <section class="attachments">
            <h3><Paperclip size={16} />附件 ({files.length})</h3>
            <div class="files">
              {#each files as file}
                <button
                  class="file"
                  title={'下载 ' + file.name}
                  onclick={() => download(file.name, file.blob)}
                >
                  <span class="filetype">
                    {#if /\.(zip|rar|gz|7z)$/i.test(file.name)}<FileArchive size={23} />{:else}<FileText
                        size={23}
                      />{/if}
                  </span>
                  <span class="file-meta">
                    <b>{file.name}</b><small>{bytes(file.blob.size)}</small>
                  </span>
                  <Download size={17} />
                </button>
              {/each}
            </div>
          </section>
        {/if}
      {:else}
        <div class="skeleton" aria-label="正在加载正文"></div>
      {/if}
      <footer class="expiry">
        {#if mail.expires}
          <Clock3 size={15} />预计于 {dateText(mail.expires, true).split(' ')[0]} 过期（保留 {retention[
            mail.folder
          ]} 天）
        {:else}
          <Star size={15} />永久保留 · 取消重要后移回{labels[mail.category]}，重新保留 {retention[
            mail.category
          ]} 天
        {/if}
      </footer>
    </article>
  </div>
{:else}
  <button class="icon mobile" aria-label="返回列表" onclick={back}><ArrowLeft size={20} /></button>
  <div class="empty"><Inbox size={35} strokeWidth={1.4} />选择一封邮件阅读</div>
{/if}
