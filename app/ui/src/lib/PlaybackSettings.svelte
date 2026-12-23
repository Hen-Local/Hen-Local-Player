<script lang="ts">
  import { player as p } from './stores.svelte'
  import { subtitleTracks as tracks } from './subtitle-tracks.svelte'
  import Icon from './Icon.svelte'

  function updateSpeed(input: HTMLInputElement) {
    if (Number.isFinite(input.valueAsNumber)) {
      p.rate = Math.min(5, Math.max(.25, Math.round(input.valueAsNumber * 20) / 20))
    }
    input.value = String(p.rate)
  }

  function updateDelay(audio: boolean, seconds: number) {
    const ms = Math.round(seconds * 1000)
    if (!Number.isSafeInteger(ms)) return
    if (audio) p.audioDelayMs = ms
    else tracks.setDelay(ms)
  }
</script>

<div class="panel-sections playback-settings">
  <section class="setting-card">
    <h3><Icon name="speed" size={17} />{p.t('speed')}</h3>
    <div class="choices" role="group" aria-label={p.t('speed')}>
      {#each [.5, 1, 1.5, 2] as rate}
        <button aria-pressed={p.rate === rate} onclick={() => p.rate = rate}>{rate}×</button>
      {/each}
    </div>
    <div class="rate-controls">
      <input type="range" aria-label={p.t('speed')} min="0.25" max="5" step="0.05" value={p.rate}
        aria-valuetext={p.rate + '×'} style:--range-fill={(p.rate - .25) / 4.75 * 100 + '%'}
        oninput={e => p.rate = e.currentTarget.valueAsNumber} />
      <label class="numeric"><input type="number" min="0.25" max="5" step="0.05" value={p.rate}
        aria-label={p.t('speed')} onchange={e => updateSpeed(e.currentTarget)} />×</label>
    </div>
  </section>
  {#if !p.audioOnly}
    <section class="setting-card rotation">
      <h3><Icon name="rotate" size={17} />{p.t('videoRotation')}</h3>
      <div class="choices" role="group" aria-label={p.t('videoRotation')}>
        {#each [0, 90, 180, 270] as angle}
          <button aria-pressed={p.rotation === angle} onclick={() => p.rotation = angle}>{angle}°</button>
        {/each}
      </div>
    </section>
  {/if}
  <section class="setting-card sync">
    <h3><Icon name="clock" size={17} />{p.t('synchronization')}</h3>
    {#each ['audioDelay', 'subtitleDelay'] as key}
      {@const audio = key === 'audioDelay'}
      {@const label = p.t(audio ? 'audioDelay' : 'subtitleDelay')}
      {@const value = (audio ? p.audioDelayMs : tracks.delayMs) / 1000}
      {@const limit = Math.max(5, Math.ceil(Math.abs(value)))}
      {@const unavailable = audio && !p.media?.audioTracks.length}
      {@const decrease = audio ? p.t('decreaseSetting').replace('{setting}', label) : p.t('earlier')}
      {@const increase = audio ? p.t('increaseSetting').replace('{setting}', label) : p.t('later')}
      {@const reset = p.t('resetAppearanceValue').replace('{setting}', label).replace('{value}', '0')}
      <div class="delay-setting" class:audio-delay={audio}>
        <label for={key}>{label}</label>
        <label class="numeric">
          <input id={audio ? 'audio-delay-seconds' : 'track-delay-seconds'} type="number" step="0.1" value={value}
            aria-label={label} disabled={unavailable} onchange={e => {
              const input = e.currentTarget
              updateDelay(audio, input.valueAsNumber)
              input.value = String((audio ? p.audioDelayMs : tracks.delayMs) / 1000)
            }} />
        </label>
        <div class="delay-controls">
          <input id={key} type="range" min={-limit} max={limit} step="0.1" value={value} disabled={unavailable}
            aria-label={label} aria-valuetext={value + ' s'} style:--range-fill={50 + value * 50 / limit + '%'}
            oninput={e => updateDelay(audio, e.currentTarget.valueAsNumber)} />
          <div class="appearance-stepper">
            <button aria-label={decrease} title={decrease} disabled={unavailable}
              onclick={() => updateDelay(audio, value - .1)}>−</button>
            <button aria-label={increase} title={increase} disabled={unavailable}
              onclick={() => updateDelay(audio, value + .1)}>+</button>
          </div>
          <button class="icon reset-value" title={reset} aria-label={reset} disabled={!value || unavailable}
            onclick={() => updateDelay(audio, 0)}><Icon name="refresh" size={14} /></button>
        </div>
      </div>
    {/each}
  </section>
</div>

<style>
  .choices {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 2px;
    padding: 3px;
    background: rgb(6 12 20 / 26%);
    border-radius: 10px;
  }
  .choices button { padding: 3px; background: transparent; font-variant-numeric: tabular-nums; }
  .choices button[aria-pressed=true] {
    background: var(--indicator-accent);
    color: var(--on-indicator, #10141b);
    box-shadow: inset 0 1px rgb(255 255 255 / 32%), 0 1px 3px rgb(0 0 0 / 16%);
  }
  .rate-controls, .delay-setting, .delay-controls {
    display: grid;
    align-items: center;
    gap: 6px;
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .delay-controls {
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr) auto auto;
  }
  .delay-setting + .delay-setting { padding-top: 10px; border-top: 1px solid var(--hairline); }
  .numeric {
    width: 66px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    padding: 0 7px;
    color: var(--sub);
    background: rgb(5 9 17 / 32%);
    box-shadow: inset 0 0 0 1px var(--control-edge);
  }
  .numeric input {
    min-width: 0;
    padding: 0;
    border: none;
    height: 28px;
    width: 100%;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    background: transparent;
    appearance: textfield;
  }
  .numeric input::-webkit-inner-spin-button { appearance: none; }
  .appearance-stepper { display: flex; gap: 1px; }
  .delay-controls .reset-value { width: var(--stepper-size); padding: 0; }
  input[type=range]:disabled { opacity: .4; }
</style>
