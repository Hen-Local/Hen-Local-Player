<script lang="ts">
  import { player as p } from './stores.svelte'
  import { mediaKind, type QueueItem } from './playlist'
  import type { MediaPreview, playlistObserver } from './playlist-previews'
  import { clock } from './format'
  import Icon from './Icon.svelte'

  let { item, current, observe }: {
    item: QueueItem
    current: boolean
    observe: ReturnType<typeof playlistObserver>
  } = $props()
  let preview = $state.raw<MediaPreview | null>(null)
  let frameUrl = $state('')
  const kind = $derived(preview?.kind ?? (current && p.audioOnly ? 'audio' : mediaKind(item.title)))
  const duration = $derived(preview?.durationMs || (current ? p.duration : 0))

  function watch(node: HTMLElement) {
    const stop = observe(node, item, result => preview = result)
    return { destroy: stop }
  }
  $effect(() => {
    const url = preview?.frame ? URL.createObjectURL(preview.frame) : ''
    frameUrl = url
    return () => { if (url) URL.revokeObjectURL(url) }
  })
</script>

<span class="queue-preview" class:sound={kind === 'audio'} use:watch aria-hidden="true">
  {#if frameUrl}
    <img src={frameUrl} alt="" draggable="false" />
  {:else}
    <Icon name={kind === 'audio' ? 'audio' : 'film'} size={kind === 'audio' ? 26 : 21} />
  {/if}
  {#if current}
    <span class="playing-mark"><Icon name={p.playing ? 'volume' : 'play'} size={13}/></span>
  {/if}
</span>
<span class="queue-copy">
  <span class="queue-name" dir="auto">{item.title}</span>
  <span class="queue-meta">
    <Icon name={kind === 'audio' ? 'audio' : 'film'} size={13} />{p.t(kind)}
    {#if duration > 0}<span aria-hidden="true">·</span><time>{clock(duration)}</time>{/if}
  </span>
</span>

<style>
  .queue-preview {
    display: grid;
    place-items: center;
    flex: none;
    width: clamp(76px, 28cqi, 94px);
    aspect-ratio: 16 / 9;
    border-radius: 7px;
    background: rgb(4 8 16 / 58%);
    color: var(--sub);
    position: relative;
    overflow: hidden;
  }
  .queue-preview.sound {
    background: linear-gradient(140deg, rgb(255 255 255 / 13%), rgb(255 255 255 / 3%)),
      color-mix(in srgb, var(--accent) 16%, #202431);
    color: var(--ink);
  }
  .queue-preview img { width: 100%; height: 100%; position: absolute; object-fit: contain; }
  .playing-mark {
    position: absolute;
    bottom: 3px;
    right: 3px;
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-on-solid);
    display: grid;
    place-items: center;
    box-shadow: 0 1px 3px rgb(0 0 0 / 32%);
  }
  .queue-copy { min-width: 0; display: grid; gap: 5px; }
  .queue-name {
    overflow-wrap: anywhere;
    overflow: hidden;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    line-height: 1.3;
  }
  .queue-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    color: var(--sub);
    font-size: var(--panel-meta);
    font-weight: 450;
    flex-wrap: wrap;
  }
  .queue-meta time { font: inherit; font-variant-numeric: tabular-nums; }
</style>
