<script lang="ts" generics="T extends string">
  import type { Snippet } from 'svelte'
  import type { MessageKey } from './i18n'
  import { player as p } from './stores.svelte'
  import Icon from './Icon.svelte'

  let { label, tabs, active, onchange, onclose, children }: {
    label: string
    tabs: readonly { name: T; label: MessageKey; short: MessageKey }[]
    active: T
    onchange: (name: T) => void
    onclose: () => void
    children: Snippet
  } = $props()
  const index = $derived(tabs.findIndex(item => item.name === active))

  function moveTab(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const key = event.key
    const next = key === 'Home' ? 0 : key === 'End' ? tabs.length - 1
      : key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
      : key === 'ArrowRight' ? (index + 1) % tabs.length : -1
    if (next < 0) return
    event.preventDefault()
    onchange(tabs[next].name)
    document.getElementById('tab-' + tabs[next].name)?.focus()
  }
</script>

<div class="inspector-nav">
  <button class="panel-close" title={p.t('close')} aria-label={p.t('close')}
    onclick={onclose}><Icon name="right" size={20} /></button>
  <div class="glass-tabs" role="tablist" aria-label={label} style:--index={index} style:--count={tabs.length}>
    {#each tabs as item}
      <button role="tab" id={'tab-' + item.name} aria-controls={'pane-' + item.name}
        aria-label={p.t(item.label)} title={p.t(item.label)}
        tabindex={active === item.name ? 0 : -1} aria-selected={active === item.name}
        onkeydown={moveTab} onclick={() => onchange(item.name)}>
        <span>{p.t(item.short)}</span>
      </button>
    {/each}
  </div>
</div>

{#each tabs as item}
  <div role="tabpanel" id={'pane-' + item.name} aria-labelledby={'tab-' + item.name}
    class="settings-pane" hidden={active !== item.name}>
    {#if active === item.name}
      {@render children()}
    {/if}
  </div>
{/each}

<style>
  .glass-tabs {
    flex: 1;
    min-width: 0;
    height: var(--nav-height);
    padding: 4px;
    display: flex;
  }
  .glass-tabs::before {
    content: '';
    position: absolute;
    inset: 4px auto 4px 4px;
    width: calc((100% - 8px) / var(--count));
    transform: translateX(calc(100% * var(--index)));
    transition: transform 280ms cubic-bezier(.22,.9,.26,1.09);
    background: linear-gradient(173deg, rgb(255 255 255 / 28%), rgb(230 238 252 / 16%));
    border-radius: inherit;
    box-shadow: inset 0 1px 1px rgb(255 255 255 / 58%), inset 0 -1px 1px rgb(255 255 255 / 26%),
      inset 0 0 0 1px rgb(255 255 255 / 15%), 0 1px 4px rgb(0 0 0 / 18%);
    pointer-events: none;
  }
  .inspector-nav .glass-tabs button {
    position: relative;
    flex: 1 1 0;
    min-width: 0;
    padding: 0;
    border-radius: inherit;
    background: transparent;
    color: var(--sub);
    font-size: var(--panel-text);
    font-weight: 500;
    white-space: nowrap;
  }
  .glass-tabs button span { overflow: hidden; text-overflow: ellipsis; }
  .inspector-nav .glass-tabs button[aria-selected=true] { color: white; font-weight: 660; }
  .inspector-nav .glass-tabs button:hover:not(:disabled) { background: rgb(255 255 255 / 9%); }
  .settings-pane:not([hidden]) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  @container (max-width: 309px) {
    .inspector-nav .glass-tabs button { font-size: 12px; }
  }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active) {
    .glass-tabs::before { background: var(--surface-selection); border: 1px solid currentColor; }
  }
</style>
