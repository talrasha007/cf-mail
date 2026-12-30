<script lang="ts">
  import github from 'simple-icons/icons/github.svg?url';
  import linear from 'simple-icons/icons/linear.svg?url';
  import cloudflare from 'simple-icons/icons/cloudflare.svg?url';
  import vercel from 'simple-icons/icons/vercel.svg?url';

  let { name, from, large = false }: { name: string; from: string; large?: boolean } = $props();
  const logos = new Map([
    ['github.com', github],
    ['linear.app', linear],
    ['cloudflare.com', cloudflare],
    ['vercel.com', vercel],
  ]);
  const host = $derived(from.split('@').at(-1)?.toLowerCase() || '');
  const initial = $derived(Array.from(name || from)[0]?.toUpperCase() || '?');
  const color = $derived(initial.charCodeAt(0) % 6);
</script>

<span
  class={['avatar', { large, logo: logos.has(host) || host === 'figma.com' }]}
  data-host={host}
  data-color={color}
  aria-hidden="true"
>
  {#if host === 'figma.com'}
    <svg width="19" height="26" viewBox="0 0 20 30">
      <path fill="#f24e1e" d="M10 0H5a5 5 0 0 0 0 10h5z" /><path
        fill="#ff7262"
        d="M10 0h5a5 5 0 0 1 0 10h-5z"
      />
      <path fill="#a259ff" d="M10 10H5a5 5 0 0 0 0 10h5z" /><circle
        fill="#1abcfe"
        cx="15"
        cy="15"
        r="5"
      />
      <path fill="#0acf83" d="M10 20H5a5 5 0 1 0 5 5z" />
    </svg>
  {:else if logos.has(host)}
    <img src={logos.get(host)} width="23" height="23" alt="" />
  {:else}
    {initial}
  {/if}
</span>

<style>
  .avatar {
    display: grid;
    place-items: center;
    width: 37px;
    height: 37px;
    flex-shrink: 0;
    border-radius: 50%;
    font-size: 16px;
    font-weight: 600;
    color: #3b63d4;
    background: #e0eaff;
  }
  .large {
    width: 43px;
    height: 43px;
    font-size: 18px;
  }
  [data-color='1'] {
    background: #ffead8;
    color: #ae5c2d;
  }
  [data-color='2'] {
    background: #e8e3ff;
    color: #6d51c5;
  }
  [data-color='3'] {
    background: #fbe1e8;
    color: #c54e70;
  }
  [data-color='4'] {
    background: #d9f5ee;
    color: #23866c;
  }
  [data-color='5'] {
    background: #fff0ce;
    color: #a97618;
  }
  .logo {
    background: #20242c;
  }
  img {
    filter: brightness(0) invert(1);
  }
  [data-host='github.com'] img {
    width: 25px;
    height: 25px;
  }
  [data-host='cloudflare.com'] {
    background: #fff1e3;
  }
  [data-host='cloudflare.com'] img {
    filter: brightness(0) saturate(100%) invert(55%) sepia(90%) saturate(2080%) hue-rotate(351deg)
      brightness(100%);
    width: 27px;
    height: 27px;
  }
  [data-host='linear.app'] {
    background: #6269e8;
  }
  [data-host='vercel.com'] {
    background: #111;
  }
  [data-host='vercel.com'] img {
    width: 19px;
  }
</style>
