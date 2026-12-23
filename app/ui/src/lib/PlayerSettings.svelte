<script module lang="ts">
  const tabs = [
    { name: 'subtitleSettings', label: 'subtitleSettings', short: 'tabSubtitles' },
    { name: 'subtitleList', label: 'subtitleList', short: 'tabList' },
    { name: 'playbackSettings', label: 'playbackSettings', short: 'tabPlayback' },
  ] as const
  export type InspectorTab = typeof tabs[number]['name']
</script>

<script lang="ts">
  import { player as p } from './stores.svelte'
  import InspectorTabs from './InspectorTabs.svelte'
  import SubtitlePanel from './SubtitlePanel.svelte'
  import PlaybackSettings from './PlaybackSettings.svelte'
  import { finishPanelSlide } from './panel-transition'

  let { open, tab = $bindable(), onfocus, onclose }: {
    open: boolean
    tab: InspectorTab
    onfocus: () => void
    onclose: () => void
  } = $props()
</script>

{#if open}
  <aside id="player-settings" class="inspector right-inspector" aria-label={p.t('playerSettings')}
    onfocusin={onfocus} out:finishPanelSlide>
    <InspectorTabs label={p.t('playerSettings')} {tabs} active={tab} onchange={value => tab = value} {onclose}>
      {#if tab === 'playbackSettings'}
        <PlaybackSettings />
      {:else}
        <SubtitlePanel settings={tab === 'subtitleSettings'} />
      {/if}
    </InspectorTabs>
  </aside>
{/if}
