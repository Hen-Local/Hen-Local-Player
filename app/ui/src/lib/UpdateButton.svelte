<script lang="ts">
  import Icon from './Icon.svelte'
  import { appUpdates as updates, player as p } from './stores.svelte'
  import { size } from './format'

  let { home = false, selected }: { home?: boolean; selected?: string } = $props()
  const busy = $derived(updates.task !== 'idle')
  const target = $derived(selected ?? updates.latest ?? updates.prepared)
  const progress = $derived(updates.progress)
  const percent = $derived(progress?.total ? Math.min(100, Math.floor(100 * progress.downloaded / progress.total)) : null)
  const current = $derived(updates.releases?.length && !updates.releases[0].newer)
  const feedback = $derived.by(() => {
    if (updates.error === 'UPDATE_RATE_LIMITED') return p.t('updateRateLimit')
    if (updates.error === 'UPDATE_FEED_UNAVAILABLE') return p.t('updateFeedUnavailable')
    if (updates.error) return p.t('updateFailed')
    if (busy || target) return ''
    if (updates.releases?.length === 0) return p.t('noReleases')
    if (updates.releases?.[0].newer) return p.t('noUpdatePackage')
    return ''
  })
  const label = $derived.by(() => {
    if (updates.task === 'checking') return p.t('checkingUpdates')
    if (updates.task === 'installing') return p.t('restarting')
    if (updates.task === 'downloading') {
      const amount = percent !== null ? percent + '%' : progress ? size(progress.downloaded) : '…'
      return p.t('downloading') + ' ' + amount
    }
    if (target && target === updates.prepared) return 'v' + target + ' · ' + p.t('restartInstall')
    if (target) return p.t('confirmUpdate').replace('{version}', target)
    if (updates.error) return p.t('retry')
    return p.t(current ? 'noUpdates' : 'checkUpdates')
  })

  async function activate() {
    if (busy) return
    const version = target
    if (version) {
      const session = p.media?.sessionId
      await updates.apply(version, () => {
        // Don't interrupt a file opened while the update was downloading.
        if (p.media && p.media.sessionId !== session) {
          p.toast(p.t('updateReady').replace('{version}', version))
          return false
        }
        p.remember(true)
        return true
      })
    } else {
      await updates.check()
    }
    if (home && feedback) p.toast(feedback)
  }
</script>

<button class="check-updates" class:home class:available={!!target && !busy}
  aria-disabled={busy} aria-live="polite" aria-atomic="true"
  onclick={activate} title={feedback || (current && !target && !busy ? p.t('checkUpdates') : label)}>
  {#if home}
    <Icon name={busy ? 'refresh' : target ? 'download' : current ? 'check' : 'refresh'} size={15} />
  {/if}
  <span>{label}</span>
  {#if updates.task === 'downloading'}
    <progress aria-hidden="true" max="100" value={percent ?? undefined}></progress>
  {/if}
</button>
{#if feedback && !home}
  <span class="update-feedback" role="status" class:error={!!updates.error}>{feedback}</span>
{/if}

<style>
  button.check-updates {
    position: relative;
    min-width: 0;
    max-width: 100%;
    min-height: 34px;
    padding: 6px 12px;
    gap: 5px;
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-wrap: balance;
    overflow-wrap: anywhere;
    color: var(--glass-accent);
  }
  button.check-updates.home {
    pointer-events: auto;
    min-height: 28px;
    padding: 4px 8px;
    background: transparent;
    color: #d6d9e3;
    font-weight: 550;
  }
  .home :global(svg) { flex: none; }
  button.check-updates.home:hover { background: rgb(255 255 255 / 12%); color: white; }
  .check-updates[aria-disabled='true'] { cursor: progress; }
  :global(.app) button.check-updates.available {
    color: var(--accent-on-solid);
    background: var(--accent);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 18%);
  }
  :global(.app) button.check-updates.available:hover {
    background: color-mix(in srgb, var(--accent) 85%, white);
  }
  progress {
    position: absolute;
    inset: auto 8px 2px;
    width: calc(100% - 16px);
    height: 3px;
    margin: 0;
    --indicator-accent: var(--glass-accent);
  }
  .update-feedback { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
  .error { color: #ffaeaa; }
</style>
