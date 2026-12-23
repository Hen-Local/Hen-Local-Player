<script lang="ts">
  import { player as p } from './stores.svelte'
  import Icon from './Icon.svelte'

  let { cached }: { cached: boolean } = $props()
  let expanded = $state(false)
  const { status, audio, transcribed, translated, translate, progress } = $derived(p.subtitleProgress)
  const paused = $derived(cached || status?.stage === 'paused')
  const failed = $derived(status?.stage === 'error')
</script>

<section class="coverage-summary" aria-label={p.t('subtitleProgress')}>
  <button class="status-line" aria-expanded={expanded} onclick={() => expanded = !expanded}>
    <span role="status">{failed ? p.t('errors') : paused ? p.t('generationPaused') : p.t('creatingSubtitles')}</span>
    {#if progress !== undefined}<span class="progress-value">{progress}%</span>{/if}
    <Icon name="down" size={15} />
  </button>
  {#if progress === undefined}
    <progress max="100" aria-label={p.t('subtitleProgress')}></progress>
  {:else}
    <progress max="100" value={progress} aria-label={p.t('subtitleProgress')}></progress>
  {/if}
  {#if expanded}
    <dl class="progress-stages">
      <div><dt>{p.t('audio')}</dt><dd>{audio}%</dd></div>
      <div><dt>{p.t('asr')}</dt><dd>{transcribed}%</dd></div>
      {#if translate}<div><dt>{p.t('translated')}</dt><dd>{translated}%</dd></div>{/if}
    </dl>
    {#if status && status.asrRtf > 0}<small>{p.t('transcriptionSpeed')} · {Number(status.asrRtf.toFixed(1))}×</small>{/if}
  {/if}
</section>

<style>
  .coverage-summary .status-line {
    width: 100%;
    padding: 0 2px;
    background: transparent;
    justify-content: flex-start;
  }
  .status-line :global(svg) { margin-left: auto; }
  .status-line .progress-value + :global(svg) { margin-left: 0; }
  .status-line[aria-expanded=true] :global(svg) { transform: rotate(180deg); }
</style>
