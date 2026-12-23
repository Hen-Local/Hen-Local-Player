<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { player as p, cueAt } from './stores.svelte'
  import Icon from './Icon.svelte'
  import { clock } from './format'
  import { generatedLines, subtitleTracks } from './subtitle-tracks.svelte'
  import { lastStartedCue, visibleIndices } from './subtitle-tracks'

  let browsing = $state(false)
  let viewport = $state<HTMLDivElement>()
  let authored = $derived(subtitleTracks.authored)
  let count = $derived(authored?.cues.length ?? p.cues.length)
  let activeAuthored = $derived(authored ? visibleIndices(authored, p.ms) : [])
  let activeRow = $derived(authored ? activeAuthored.at(-1) ?? -1
    : cueAt(p.cues, p.ms - subtitleTracks.delayMs))
  const followRow = $derived(activeRow >= 0 ? activeRow : Math.max(0, authored
    ? lastStartedCue(authored.cues, p.ms)
    : lastStartedCue(p.cues, p.ms - subtitleTracks.delayMs)))
  let pending = $derived(!authored && p.transcriptionRequested ? p.status?.asrPendingSpans ?? [] : [])

  // Unseen groups reserve space in the panel's own scroll flow. Once read,
  // reserve their measured height, including every wrapped line of text.
  const groupSize = 16
  const nearby = new SvelteSet<number>()
  const heights = new Map<number, number>()
  let observer: IntersectionObserver | undefined
  function observeGroup(node: HTMLDivElement, index: number) {
    observer ??= new IntersectionObserver(entries => {
      if (!viewport) return
      const atEnd = viewport.scrollTop > 0 && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 1
      const panel = viewport.getBoundingClientRect()
      const topRow = document.elementFromPoint(panel.left + panel.width / 2, panel.top + 1)
        ?.closest<HTMLElement>('[data-row], [data-group]')
      const anchor = topRow && viewport.contains(topRow) ? topRow : null
      const anchorTop = anchor?.getBoundingClientRect().top
      for (const entry of entries) {
        const group = entry.target as HTMLDivElement
        const i = Number(group.dataset.group)
        if (entry.isIntersecting) {
          nearby.add(i)
        } else if (!group.contains(document.activeElement)) {
          if (group.firstElementChild) heights.set(i, group.getBoundingClientRect().height)
          nearby.delete(i)
        }
      }
      // WebKit does not consistently anchor scrolling when a preceding group
      // grows. Keep the reader on the same line, including an explicit End.
      void tick().then(() => {
        if (!viewport) return
        if (atEnd) viewport.scrollTop = viewport.scrollHeight
        else if (anchor?.isConnected && anchorTop !== undefined) {
          const delta = anchor.getBoundingClientRect().top - anchorTop
          if (Math.abs(delta) >= 1) viewport.scrollTop += delta
        }
      })
    }, { root: node.parentElement, rootMargin: '100% 0px' })
    observer.observe(node)
    return { destroy() { observer?.unobserve(node); nearby.delete(index) } }
  }
  onDestroy(() => observer?.disconnect())

  function rows(start: number) {
    return authored
      ? authored.cues.slice(start, start + groupSize).map((cue, i) => ({
          id: 'authored-' + (start + i), startMs: cue.startMs,
          original: cue.text, translation: null, stale: false,
        }))
      : p.cues.slice(start, start + groupSize)
  }

  function followCurrent() {
    if (!viewport || browsing) return
    const row = viewport.querySelector<HTMLElement>('[data-row="' + followRow + '"]')
    if (!row) return
    const panel = viewport.getBoundingClientRect(), current = row.getBoundingClientRect()
    if (current.top < panel.top || current.bottom > panel.bottom) {
      const margin = Math.max(0, Math.min(panel.height / 3, panel.height - current.height))
      viewport.scrollTop += current.top - panel.top - margin
    }
  }

  function scrollByKey(event: KeyboardEvent) {
    if (!viewport || event.metaKey || event.ctrlKey || event.altKey) return
    const page = viewport.clientHeight * .9
    const distance: Record<string, number> = {
      ArrowUp: -40, ArrowDown: 40, PageUp: -page, PageDown: page,
      Home: -viewport.scrollHeight, End: viewport.scrollHeight,
    }
    if (!(event.key in distance)) return
    event.preventDefault()
    browsing = true
    viewport.scrollTop += distance[event.key]
  }

  $effect(() => {
    void p.track
    void p.seekRevision
    browsing = false
  })
  $effect(() => {
    if (!viewport || browsing) return
    void followRow
    void count
    const frame = requestAnimationFrame(followCurrent)
    return () => cancelAnimationFrame(frame)
  })
</script>

<div class="list-tools">
  <span class="row-count">{count} {p.t('lines')}</span>
  {#if browsing && count}
    <button class="resume-follow" onclick={() => browsing = false} title={p.t('followCaption')}>
      <Icon name="focus" size={15} />{p.t('followCaption')}
    </button>
  {/if}
  {#if !authored && p.cues.length}
    <button class="export-captions" onclick={() => (p.dialog = 'export')} title={p.t('exportSubs')}
      aria-label={p.t('exportSubs')}><Icon name="export" size={14} /><span>{p.t('exportSubs')}</span></button>
  {/if}
</div>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div bind:this={viewport} role="region" tabindex="0" aria-label={p.t('subtitleList')} class="cue-list"
  onkeydown={scrollByKey}
  onwheel={event => { if (event.deltaY) browsing = true }}
  ontouchmove={() => browsing = true}
  onpointerdown={(e) => { if (e.target === viewport) browsing = true }}
  onfocusin={e => { if (e.target !== viewport && e.target instanceof HTMLElement && e.target.matches(':focus-visible')) browsing = true }}>
    {#each Array(Math.ceil(count / groupSize)) as _, group}
      {@const start = group * groupSize}
      {@const visible = nearby.has(group) || (!browsing && followRow >= start && followRow < start + groupSize)}
      <div data-group={group} use:observeGroup={group}
        style:height={visible ? undefined : (heights.get(group) ?? Math.min(count - start, groupSize) * 54) + 'px'}>
        {#if visible}
          {#each rows(start) as cue, i (cue.id)}
            {@const index = start + i}
            {@const active = authored ? activeAuthored.includes(index) : activeRow === index}
            {@const text = authored ? [cue.original] : generatedLines(cue, p.settings)}
            {@const time = authored ? cue.startMs : Math.max(0, cue.startMs + subtitleTracks.delayMs)}
            <button class="cue-row" class:active data-row={index} aria-current={active}
              onclick={() => { browsing = false; p.seek(time) }}>
              <time>{clock(time)}</time>
              <span>
                <strong dir="auto" style:white-space={authored ? 'pre-line' : undefined}>
                  {text[0] ?? p.t('translating')}</strong>
                {#if text[1]}<span dir="auto">{text[1]}</span>{/if}
                {#if cue.stale}<small>{p.t('stale')}</small>{/if}
              </span>
            </button>
          {/each}
        {/if}
      </div>
    {/each}
    {#each pending.slice(0, 4) as span}
      <button class="cue-row pending" onclick={() => p.seek(span[0])}>
        <time>{clock(span[0])}</time><span>{p.t('transcribing')}</span>
      </button>
    {/each}
    {#if !count && !pending.length}<p class="empty-note">{p.t('waiting')}</p>{/if}
  </div>

<style>
  .row-count {
    margin-inline-end: auto;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .cue-list {
    flex: 1 0 108px;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    overflow-anchor: none;
    border-radius: var(--panel-radius);
  }
  .list-tools:has(.resume-follow) .export-captions span { display: none; }
</style>
