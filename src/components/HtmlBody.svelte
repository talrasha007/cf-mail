<script lang="ts">
  import { language } from '../language.svelte.ts';
  import { onDestroy } from 'svelte';
  import { ImageOff, Image as Picture } from '@lucide/svelte';
  import { renderHtml, type InlineFile } from '../mail-html.ts';
  import { theme } from '../theme.svelte.ts';

  const t = $derived(language.messages);
  let {
    html,
    files,
    sender,
    normal,
    demo,
    trusted,
    trust,
    failed,
  }: {
    html: string;
    files: InlineFile[];
    sender: string | null;
    normal: boolean;
    demo: boolean;
    trusted: string[];
    trust: (address: string, value: boolean) => void;
    failed: () => void;
  } = $props();

  let rendered = $state.raw<ReturnType<typeof renderHtml>>();
  let observer: ResizeObserver | undefined;
  let once = $state(false);
  const automatic = $derived(!!sender && trusted.includes(sender));
  const show = $derived(automatic || once);

  function dispose() {
    observer?.disconnect();
    rendered?.dispose();
  }
  onDestroy(dispose);

  function ready(frame: HTMLIFrameElement) {
    dispose();
    try {
      const doc = frame.contentDocument;
      if (!doc?.body || doc.location.pathname !== '/api/reader' || doc.contentType !== 'text/html') {
        failed();
        return;
      }
      rendered = renderHtml(doc, html, files, demo);
      observer = new ResizeObserver(() => {
        const height = Math.min(
          30000,
          Math.max(1, Math.ceil(doc.body.getBoundingClientRect().height) + 1),
        );
        if (frame.height !== String(height)) frame.height = String(height);
      });
      observer.observe(doc.body);
    } catch {
      failed();
    }
  }

  $effect(() => rendered?.setDark(theme.dark));
  $effect(() => rendered?.show(show));
</script>

{#if rendered?.count}
  <section class={['images', { show }]} aria-label={t.remote}>
    <div class="status">
      {#if show}<Picture size={18} />{:else}<ImageOff size={18} />{/if}
      <span>
        {automatic ? t.automatic : once ? t.once : t.blocked(rendered.count)}
      </span>
    </div>
    {#if !show}
      <p>
        {t.imageRisk}
        {normal && !sender ? t.unverified : ''}
      </p>
    {/if}
    <div class="actions">
      {#if !automatic}
        <button class="once" onclick={() => (once = !once)}>{once ? t.hide : t.show}</button>
      {/if}
      {#if sender}
        <button
          class="always"
          title={sender}
          onclick={() => {
            if (sender) {
              once = false;
              trust(sender, !automatic);
            }
          }}
        >
          {automatic ? t.stop : t.always}
        </button>
      {/if}
    </div>
  </section>
{/if}
<iframe
  title={t.htmlBody}
  src="/api/reader"
  height="1"
  sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  referrerpolicy="no-referrer"
  onload={(event) => ready(event.currentTarget as HTMLIFrameElement)}
></iframe>

<style>
  iframe {
    width: 100%;
    border: 0;
    display: block;
    margin: 18px 0 28px;
  }
  .images {
    padding: 15px 17px;
    border: 1px solid light-dark(#dae6fc, #314a6c);
    border-radius: 10px;
    background: light-dark(#f3f7ff, #172942);
    color: light-dark(#324768, #d2e4ff);
    margin: 12px 0 22px;
    font-size: 13px;
  }
  .status,
  .actions,
  .show {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
  }
  .status {
    font-weight: 550;
  }
  .status :global(svg) {
    color: var(--blue);
  }
  p {
    margin: 7px 0 12px;
    line-height: 1.7;
    font-size: 12.5px;
    color: light-dark(#55657c, #b5c5da);
  }
  .actions {
    gap: 6px 15px;
  }
  .actions button {
    min-height: 32px;
    color: light-dark(#205bce, #93bcff);
    font-weight: 500;
    font-size: 13px;
  }
  .actions button:hover {
    text-decoration: underline;
  }
  .actions .once {
    padding: 0 13px;
    color: white;
    background: #2867ed;
    border-radius: 7px;
  }
  .actions .once:hover {
    background: #1b57d1;
    text-decoration: none;
  }
  .show {
    padding-block: 9px;
    justify-content: space-between;
  }
  @media (max-width: 500px) {
    .images {
      padding-inline: 13px;
    }
    .actions {
      gap: 6px 11px;
    }
  }
</style>
