<script lang="ts">
  import Icon from './Icon.svelte'
  import { player as p } from './stores.svelte'
  import { subtitleTracks as tracks } from './subtitle-tracks.svelte'

  let { ondetails }: { ondetails: () => void } = $props()
  const showing = $derived(tracks.selected === 'generated' && p.settings.subtitleMode !== 'off')
  const busy = $derived(p.startingTranscription || p.transcribing)
  const ready = $derived(p.canRegenerate && !!p.cues.length)
  const silent = $derived(p.canRegenerate && !p.cues.length)
  const active = $derived(showing && (busy || ready))
  const progress = $derived(busy ? p.subtitleProgress.progress : undefined)
  const label = $derived.by(() => {
    if (silent) return p.t('noSpeech')
    if (busy) return (progress ?? 0) + '%'
    if (ready) return p.t('subtitlesGenerated')
    if (p.status?.stage === 'partial') return p.t('retryTranslation')
    if (p.status?.stage === 'error' || p.subtitleError) return p.t('retryTranscription')
    if (p.status?.stage === 'paused') return p.t('continueTranscription')
    return p.t('createSubtitles')
  })
  const description = $derived(busy ? p.t('creatingSubtitles') : label)

  async function generate() {
    // Return to an existing transcript without re-running recognition.
    if (ready || busy) return p.act(() => tracks.select('generated'))
    const media = p.media
    await p.startTranscription()
    if (p.media === media && (p.missingSubtitleComponents.length || p.subtitleError)) ondetails()
  }
</script>

<button class="float-button generate-trigger" class:active class:busy
  aria-label={busy ? description + ' ' + label : label} title={p.transcriptionUnavailable || description}
  disabled={!!p.transcriptionUnavailable || tracks.loading || tracks.discovering || p.deletingSubtitles ||
    p.startingTranscription || silent || active}
  onclick={generate}>
  <Icon name="cc" size={19} />
  <span aria-live={busy ? 'off' : 'polite'}>{label}</span>
  {#if busy}
    {#if progress === undefined}
      <progress aria-hidden="true" max="100"></progress>
    {:else}
      <progress aria-hidden="true" max="100" value={progress}></progress>
    {/if}
  {/if}
</button>

<style>
  .generate-trigger.active:disabled { opacity: 1; }
  .generate-trigger.active :global(svg) {
    color: var(--indicator-accent);
    filter: var(--indicator-shadow);
  }
  .generate-trigger.busy span {
    flex: none;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    min-width: 3.5ch;
    text-align: center;
  }
  .generate-trigger progress {
    position: absolute;
    bottom: 2px;
    left: 5px;
    width: calc(100% - 10px);
    height: 3px;
    margin: 0;
    background-color: rgb(255 255 255 / 24%);
  }
</style>
