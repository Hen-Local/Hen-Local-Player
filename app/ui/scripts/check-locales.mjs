import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})

try {
  const { interfaceLanguages, resolveUiLanguage, loadMessages, uiLanguageTag } =
    await server.ssrLoadModule('/src/lib/i18n/index.ts')
  const { defaultSubtitleLanguages } = await server.ssrLoadModule('/src/lib/languages.ts')
  for (const [locales, targetLanguage] of [
    [['zh-Hans-CN', 'en-US'], 'zh'],
    [['zh-TW'], 'zh-Hant'],
    [['en-US', 'ja-JP'], 'en'],
    [['sv-SE', 'de-DE'], 'de'],
    [[], 'en'],
  ]) {
    assert.deepEqual(defaultSubtitleLanguages(locales), { sourceLanguage: 'auto', targetLanguage })
  }
  const codes = Object.keys(interfaceLanguages)
  assert.deepEqual(codes.toSorted(), ['de', 'en', 'es', 'fr', 'ja', 'ko', 'nb', 'ru', 'zh', 'zh-Hant'])
  const catalogs = readdirSync(new URL('../src/lib/i18n/locales/', import.meta.url))
    .filter(file => file.endsWith('.json')).sort()
  assert.deepEqual(catalogs, codes.filter(code => !['en', 'zh'].includes(code)).map(code => code + '.json').sort())
  const plist = readFileSync(new URL('../../Info.plist', import.meta.url), 'utf8')
  const localizations = plist.match(/<key>CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/)[1]
  const tags = Array.from(localizations.matchAll(/<string>([^<]+)<\/string>/g), match => match[1])
  assert.deepEqual(tags.sort(), codes.map(uiLanguageTag).sort())
  const english = await loadMessages('en')
  const keys = Object.keys(english).sort()
  const tokens = value => (value.match(/\{\w+\}/g) ?? []).sort()
  for (const code of codes) {
    assert.ok(interfaceLanguages[code].trim())
    const messages = await loadMessages(code)
    assert.deepEqual(Object.keys(messages).sort(), keys, code + ' has missing or unexpected strings')
    for (const key of keys) {
      assert.equal(typeof messages[key], 'string', code + '.' + key)
      assert.ok(messages[key].trim(), code + '.' + key + ' is empty')
      assert.deepEqual(tokens(messages[key]), tokens(english[key]), code + '.' + key)
    }
    assert.equal(messages.app, 'Hen Local Player', code + '.app')
    assert.equal(resolveUiLanguage(code, ['en']), code)
  }
  assert.equal(resolveUiLanguage('system', ['hi-IN', 'en-IN', 'fr-CA']), 'en')
  assert.equal(resolveUiLanguage('system', ['ar-SA', 'fr-CA', 'en-US']), 'fr')
  assert.equal(resolveUiLanguage('system', ['pt-BR', 'pl-PL', 'yue-HK', 'de-AT']), 'de')
  assert.equal(resolveUiLanguage('system', ['hi', 'ar', 'zz']), 'en')
  for (const tag of ['zh-CN', 'zh-SG', 'zh-Hans-HK']) {
    assert.equal(resolveUiLanguage('system', [tag]), 'zh', tag)
  }
  for (const tag of ['zh-Hant', 'zh-Hant-TW', 'zh_TW', 'zh-HK', 'zh-MO', 'ZH_hant_CN']) {
    assert.equal(resolveUiLanguage('system', [tag]), 'zh-Hant', tag)
  }
  for (const tag of ['nb-NO', 'no', 'no-NO', 'NB_NO.UTF-8']) {
    assert.equal(resolveUiLanguage('system', [tag]), 'nb', tag)
  }
  console.log(`Checked ${keys.length} messages in each of ${codes.length} interface languages.`)
} finally {
  await server.close()
}
