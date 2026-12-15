<script lang="ts">
  import { player as p } from './stores.svelte'
  import { interfaceLanguages, uiLanguageTag } from './i18n'

  function change(uiLanguage: string) {
    void p.act(() => p.update({ uiLanguage }))
  }
</script>

<select aria-label={p.t('uiLang')} title={p.t('uiLang')} value={p.settings.uiLanguage}
  onchange={event => change(event.currentTarget.value)}>
  <option value="system">{p.t('system')}</option>
  {#each Object.entries(interfaceLanguages) as [code, name] (code)}
    <option value={code} lang={uiLanguageTag(code)} dir="auto">{name}</option>
  {/each}
</select>
