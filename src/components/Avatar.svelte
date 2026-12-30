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
    color: light-dark(#3b63d4, #9dbdff);
    background: light-dark(#e0eaff, #223e67);
  }
  .large {
    width: 43px;
    height: 43px;
    font-size: 18px;
  }
  [data-color='1'] {
    background: light-dark(#ffead8, #4f3023);
    color: light-dark(#ae5c2d, #ffc193);
  }
  [data-color='2'] {
    background: light-dark(#e8e3ff, #392f5c);
    color: light-dark(#6d51c5, #c4afff);
  }
  [data-color='3'] {
    background: light-dark(#fbe1e8, #50283e);
    color: light-dark(#c54e70, #ffa8c2);
  }
  [data-color='4'] {
    background: light-dark(#d9f5ee, #193e40);
    color: light-dark(#23866c, #83e4ce);
  }
  [data-color='5'] {
    background: light-dark(#fff0ce, #48391e);
    color: light-dark(#a97618, #f9d080);
  }
  .logo {
    background: light-dark(#20242c, #293448);
  }
  img {
    filter: brightness(0) invert(1);
  }
  [data-host='github.com'] img {
    width: 25px;
    height: 25px;
  }
  [data-host='cloudflare.com'] {
    background: light-dark(#fff1e3, #432f23);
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
    background: light-dark(#111, #293448);
  }
  [data-host='vercel.com'] img {
    width: 19px;
  }
</style>
