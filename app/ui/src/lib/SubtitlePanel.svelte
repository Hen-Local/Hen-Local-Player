<script module lang="ts">
  const introducedFiles = new Set<string>()

  function introduce(node: HTMLElement, file: string) {
    if (!file || introducedFiles.has(file)) return
    introducedFiles.add(file)
    node.dataset.firstOffer = ''
  }
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import SubtitleSettings from './SubtitleSettings.svelte'
  import { player as p } from './stores.svelte'
  import Icon from './Icon.svelte'
  import SubtitleTracks from './SubtitleTracks.svelte'
  import SubtitleProgress from './SubtitleProgress.svelte'
  import TranscriptPanel from './TranscriptPanel.svelte'
  import { subtitleTracks as tracks } from './subtitle-tracks.svelte'
  import { componentNames } from './component-names'
  import { size } from './format'

  let { settings }: { settings: boolean } = $props()
  let workspace: HTMLDivElement
  let off = $derived(
    tracks.selected === 'off' ||
      (tracks.selected === 'generated' && p.settings.subtitleMode === 'off'),
  )
  let generated = $derived(!off && tracks.selected === 'generated')
  let missing = $derived(p.missingSubtitleComponents)
  let translationOnly = $derived(
    missing.length > 0 &&
      missing.every((id) => ['mt-hy-mt2-1.8b', 'llama-runtime-b11429'].includes(id)),
  )
  let stage = $derived(p.status?.stage ?? 'idle')
  let fileKey = $derived(p.media?.sourcePath || p.currentPath || p.media?.sessionId || '')
  let unavailable = $derived(p.transcriptionUnavailable)
  let installing = $derived(
    !!p.installingSubtitleComponent ||
      p.components.some((c) => c.state === 'downloading' || c.state === 'verifying'),
  )
  let hasLines = $derived(!!(generated ? p.cues.length : tracks.authored?.cues.length))
  let canCreate = $derived(
    !p.cues.length && !tracks.loading && !tracks.discovering &&
      !p.transcriptionRequested && !p.startingTranscription && !p.canRegenerate &&
      !p.subtitleError && !missing.length && (stage === 'idle' || stage === 'needs-setup'),
  )
  let cached = $derived(
    generated && hasLines && !p.transcriptionRequested && p.status?.stage === 'idle' &&
    (!p.status.vadComplete || p.status.uttDone + p.status.uttNoSpeech < p.status.uttTotal || p.status.trPendingSpans.length > 0 || p.status.translationFailed > 0),
  )
  let retry = $derived(
    generated &&
      (['error', 'needs-setup', 'paused', 'partial'].includes(stage) || (stage !== 'processing' && !!p.subtitleError)) &&
      !missing.length &&
      !p.startingTranscription,
  )
  let showActions = $derived(off || canCreate || (generated && (missing.length > 0 || cached || retry)))
  let showProgress = $derived(generated && !missing.length &&
    (p.startingTranscription || (stage !== 'complete' && (p.transcribing || cached || stage === 'error' || stage === 'paused'))))
  const canManage = $derived(p.canDeleteSubtitles && tracks.selected === 'generated')

  async function generate(regenerate = false) {
    const request = p.startTranscription({ regenerate })
    await tick()
    workspace?.focus({ preventScroll: true })
    await request
  }
</script>

<div class="subtitle-workspace" bind:this={workspace} tabindex="-1">
  {#if settings}
    <div class="subtitle-settings">
      <SubtitleSettings />
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="subtitle-options" role="region" aria-label={p.t('subtitles')} tabindex="0">
      <SubtitleTracks />
      {#if canCreate && !unavailable}
        <div class="empty-captions">
          <Icon name="captions" size={36} />
          <span>{p.t('emptySubtitles')}</span>
        </div>
      {/if}
      {#if !off && (hasLines || (generated && p.transcribing))}
        {#key (p.media?.sessionId ?? '') + '/' + tracks.selected}
          <TranscriptPanel />
        {/key}
      {/if}
      {#if generated && stage === 'complete' && !hasLines}
        <p class="empty-note" role="status">{p.t('noSpeech')}</p>
      {/if}
    </div>
  {/if}
  {#if showActions || showProgress || canManage}
    <div class="subtitle-footer">
      {#if showActions}
        <div class="generation-actions">
          {#if off}<p>{p.t('subtitlesOff')}</p>{/if}
          {#if canCreate}
            <button
              class="create-subtitles generate-subtitles"
              disabled={!!unavailable || p.startingTranscription}
              onclick={() => generate()}
            >
              {#if !unavailable}
                {#key fileKey}
                  <span class="reflection" aria-hidden="true" use:introduce={fileKey}></span>
                {/key}
              {/if}
              <Icon name="cc" size={16} /><span>{p.t('createSubtitles')}</span>
            </button>
            {#if unavailable}<p>{unavailable}</p>{/if}
          {:else if generated}
            {#if missing.length}
              <strong>{p.t('neededComponents')}</strong>
              {#each missing as id}
                {@const component = p.components.find((c) => c.id === id)}
                {@const state = component?.state}
                <div class="missing-component">
                  <span
                    >{componentNames[id] || id}{#if component}<small>{size(component.bytesTotal)}</small
                      >{/if}</span
                  >
                  <button
                    disabled={installing}
                    aria-label={p.t('downloadOne') + ' · ' + (componentNames[id] || id)}
                    onclick={() => p.installSubtitleComponent(id)}
                    >{typeof state === 'object' ? p.t('retry') : p.t('download')}</button
                  >
                </div>
                {#if state === 'downloading' || state === 'verifying'}
                  <small role="status">{p.t(state)} · {size(component?.bytesDone ?? 0)}</small>
                {:else if typeof state === 'object'}<small class="form-error" role="alert"
                    >{state.failed}</small
                  >{/if}
              {/each}
              {#if translationOnly && p.settings.targetLanguage !== 'none'}
                <button
                  disabled={installing || p.startingTranscription}
                  onclick={() => p.startTranscription({ originalOnly: true })}>{p.t('originalOnly')}</button
                >
              {/if}
            {:else if retry || cached}
              {#if stage === 'partial'}
                <p role="status">{p.t('untranslatedLines')} · {p.status?.translationFailed}</p>
              {/if}
              <button class="create-subtitles" onclick={() => generate()}
                >{p.t(
                  stage === 'partial' ? 'retryTranslation' :
                    cached || stage === 'paused' ? 'continueTranscription' : 'retryTranscription',
                )}</button
              >
            {/if}
            {#if p.subtitleError && stage !== 'processing'}<small class="form-error" role="alert">{p.subtitleError}</small>{/if}
          {/if}
        </div>
      {/if}
      {#if showProgress}
        <SubtitleProgress {cached} />
      {/if}
      {#if canManage}
        <div class="regenerate-footer">
          {#if p.canRegenerate}
            <button class="regenerate-button" aria-label={p.t('regenerateSubtitles')} title={p.t('regenerateSubtitles')}
              disabled={p.deletingSubtitles} onclick={() => generate(true)}>
              <Icon name="refresh" size={15} />{p.t('regenerate')}
            </button>
          {/if}
          <button class="delete-button" aria-label={p.t('deleteGeneratedSubtitles')} title={p.t('deleteGeneratedSubtitles')}
            disabled={p.deletingSubtitles} aria-haspopup="dialog" onclick={() => p.confirmSubtitleDeletion()}>
            <Icon name="trash" size={15} />{p.t('deleteAction')}
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .subtitle-workspace {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
  .subtitle-settings, .subtitle-options {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    min-width: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
  }
  .subtitle-footer {
    flex: none;
    max-height: 52%;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--panel-gap) var(--inspector-inset);
    display: grid;
    gap: var(--panel-gap);
  }
  .regenerate-footer {
    display: flex;
    gap: var(--panel-gap);
  }
  .regenerate-footer button {
    gap: 4px;
    flex: 1;
    padding: 5px 8px;
    overflow-wrap: anywhere;
  }
  .empty-captions {
    flex: 1;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 9px;
    color: var(--muted);
    text-align: center;
    padding: 20px 14px 6px;
  }
  .empty-captions :global(svg) { opacity: .68; }
  .generation-actions {
    display: grid;
    align-content: start;
    gap: var(--panel-gap);
    flex-shrink: 0;
  }
  .generation-actions p {
    margin: 0;
    line-height: 1.45;
    color: var(--muted);
  }
  .generation-actions .create-subtitles {
    width: 100%;
    min-height: var(--field-height);
    padding-block: 5px;
    border: 0;
    color: var(--ink);
    background: var(--surface-selection);
  }
  .generation-actions .generate-subtitles {
    position: relative;
    isolation: isolate;
    overflow: hidden;
  }
  .generation-actions .generate-subtitles:enabled {
    color: var(--accent-on-solid);
    background: linear-gradient(112deg, color-mix(in srgb, var(--accent) 90%, white), var(--accent));
    box-shadow: inset 0 1px rgb(255 255 255 / 28%);
  }
  .generation-actions .generate-subtitles:enabled:hover {
    color: var(--accent-on-solid);
    background: color-mix(in srgb, var(--accent) 92%, white);
  }
  @media (prefers-reduced-motion: no-preference) and (forced-colors: none) {
    .reflection:global([data-first-offer]) {
      position: absolute;
      z-index: -1;
      inset: 0;
      pointer-events: none;
      background: linear-gradient(108deg, transparent 32%, rgb(151 246 255 / 16%) 43%, rgb(255 255 255 / 22%) 49%, rgb(254 187 255 / 16%) 55%, transparent 67%);
      transform: translateX(-100%);
      animation: glint 1050ms 140ms ease-in-out;
    }
    @keyframes glint {
      to { transform: translateX(100%); }
    }
  }
  @media (forced-colors: active) {
    .generation-actions .generate-subtitles:enabled { border: 1px solid ButtonText; }
  }
  .missing-component {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .missing-component span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .missing-component small {
    display: block;
    margin-top: 2px;
  }
</style>
