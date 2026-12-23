<script lang="ts">
  import Disclosure from './Disclosure.svelte'
  import SelectField from './SelectField.svelte'
  import UpdateButton from './UpdateButton.svelte'
  import { appUpdates as updates, player as p } from './stores.svelte'

  let historyOpen = $state(false)
  let notesOpen = $state(false)
  const release = $derived(updates.releases?.find(item => item.version === updates.selected))

  function openHistory(open: boolean) {
    if (open && !updates.releases && !updates.error) void updates.check()
  }
</script>

<section class="software-update" aria-labelledby="software-update-heading">
  <div class="version-row">
    <span id="software-update-heading">{p.t('softwareVersion')}</span>
    <bdi dir="ltr">{updates.version || '…'}</bdi>
    <UpdateButton selected={historyOpen && release?.installable ? release.version : undefined} />
  </div>

  <label class="update-preference" title={p.t('automaticUpdatesHelp')}>
    {p.t('automaticUpdates')}
    <input type="checkbox" role="switch" checked={p.settings.autoDownloadUpdates} aria-describedby="auto-update-help"
      onchange={e => { const enabled = e.currentTarget.checked; void p.act(() => p.update({ autoDownloadUpdates: enabled })) }} />
  </label>
  <span id="auto-update-help" class="accessible-hint">{p.t('automaticUpdatesHelp')}</span>

  <Disclosure label={p.t('releaseVersion')} bind:expanded={historyOpen} ontoggle={openHistory}>
    <div class="history-content">
      <SelectField>
        <select aria-label={p.t('releaseVersion')} bind:value={updates.selected} disabled={updates.task !== 'idle' || !updates.releases?.length}>
          {#each updates.releases ?? [] as item (item.version)}
            <option value={item.version}>{item.version}{item.version === updates.version ? ' · ' + p.t('installed') : ''}</option>
          {:else}
            <option value="">{updates.task === 'checking' ? p.t('checkingUpdates') : '—'}</option>
          {/each}
        </select>
      </SelectField>
      <Disclosure label={p.t('releaseNotes')} bind:expanded={notesOpen} disabled={!release?.notes && !notesOpen}>
        <div class="notes">{release?.notes || '—'}</div>
      </Disclosure>
    </div>
  </Disclosure>
</section>

<style>
  .software-update {
    display: grid;
    gap: 8px;
    padding-block: 16px 8px;
    font-size: 13px;
    font-weight: 550;
  }
  .version-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto fit-content(54%);
    align-items: center;
    gap: 8px 12px;
    overflow-wrap: anywhere;
  }
  .version-row bdi { color: var(--sub); font-variant-numeric: tabular-nums; font-weight: 500; }
  .update-preference {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 32px;
    cursor: pointer;
  }
  .update-preference input {
    appearance: none;
    flex: none;
    width: 36px;
    height: 21px;
    padding: 2px;
    margin: 0;
    border: 0;
    border-radius: 12px;
    background: var(--line);
    cursor: pointer;
  }
  .update-preference input::before {
    content: '';
    display: block;
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 3px #0004;
  }
  .update-preference input:checked { background: var(--accent); }
  .update-preference input:checked::before { margin-inline-start: auto; background: var(--accent-on-solid); }
  @media (forced-colors: active) {
    .update-preference input { appearance: auto; }
    .update-preference input::before { content: none; }
  }
  .accessible-hint { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  .software-update > :global(.disclosure) { margin-inline-start: -8px; }
  .history-content { display: grid; gap: 4px; padding: 3px 4px 6px 8px; }
  .notes { height: min(10em, 24dvh); overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 4px; line-height: 1.45; font-weight: 400; font-size: 12px; }
  @media (max-width: 575px), (max-height: 505px) {
    .software-update { gap: 4px; padding-block: 10px 4px; }
  }
</style>
