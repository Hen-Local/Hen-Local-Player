<script lang="ts">
  import SelectField from './SelectField.svelte'
  import { player as p } from './stores.svelte'
  import { displaySourceLanguage, subtitleTracks as tracks } from './subtitle-tracks.svelte'
  import { languageName } from './languages'
  import LanguageControls from './LanguageControls.svelte'
  import SubtitleAppearance from './SubtitleAppearance.svelte'
  import Icon from './Icon.svelte'

  const source = $derived(displaySourceLanguage(p.settings, p.language))
  const sourceName = $derived(source ? languageName(source, p.locale) : p.t('originalLanguage'))
  const target = $derived(p.settings.targetLanguage)
  const targetName = $derived(languageName(target, p.locale))
  const twoLanguages = $derived(target !== 'none' && source !== target)
  const displayMode = $derived(twoLanguages ? p.settings.subtitleMode : 'original')
  const languagePair = $derived(sourceName + ' + ' + targetName)
  const displayName = $derived(displayMode === 'both' ? languagePair : displayMode === 'translation' ? targetName : sourceName)
</script>

<div class="panel-sections">
  <section class="setting-card">
    <h3><Icon name="globe" size={16} />{p.t('subtitleLanguages')}</h3>
    <div class="expanded-tools">
      <LanguageControls />
      {#if tracks.selected === 'generated'}
        <label class="track-field">
          <span>{p.t('displayLanguage')}</span>
          <SelectField displayLabel={displayName}>
            <select aria-label={p.t('displayLanguage')} title={displayName} value={displayMode}
              onchange={(e) => p.act(() => tracks.setMode(e.currentTarget.value))}>
              <option value="original">{sourceName}</option>
              {#if twoLanguages}
                <option value="translation">{targetName}</option>
                <option value="both">{languagePair}</option>
              {/if}
            </select>
          </SelectField>
        </label>
        {#if twoLanguages && displayMode === 'both'}
          {@const first = p.settings.bilingualOrder === 'translation-first' ? targetName : sourceName}
          <label class="track-field">
            <span>{p.t('order')}</span>
            <SelectField displayLabel={first + ' · ' + p.t('onTop')}>
              <select aria-label={p.t('order')} value={p.settings.bilingualOrder}
                onchange={(e) => p.act(() => p.update({ bilingualOrder: e.currentTarget.value as 'translation-first' | 'original-first' }))}>
                <option value="translation-first">{targetName} · {p.t('onTop')}</option>
                <option value="original-first">{sourceName} · {p.t('onTop')}</option>
              </select>
            </SelectField>
          </label>
        {/if}
      {/if}
    </div>
  </section>
  <section class="setting-card">
    <h3><Icon name="type" size={17} />{p.t('subtitleAppearance')}</h3>
    <SubtitleAppearance />
  </section>
  <button class="models-action" onclick={() => (p.dialog = 'setup')}>
    <Icon name="download" size={16} />{p.t('models')}<Icon name="right" size={16} />
  </button>
</div>
