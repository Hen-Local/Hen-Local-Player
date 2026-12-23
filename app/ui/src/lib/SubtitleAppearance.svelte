<script lang="ts">
  import { player as p } from './stores.svelte'
  import { subtitleAppearanceDefaults } from './defaults'
  import Icon from './Icon.svelte'

  const controls = [
    { key: 'subtitleScale', label: 'scale', min: 0.6, max: 2, step: 0.1 },
    { key: 'subtitleBottomOffset', label: 'offset', min: 0, max: 0.4, step: 0.01 },
    { key: 'subtitleBackground', label: 'background', min: 0, max: 0.8, step: 0.05 },
  ] as const

  function adjust(control: typeof controls[number], direction: -1 | 1) {
    const { key, min, max, step } = control
    const next = Math.round((p.settings[key] + direction * step) * 100) / 100
    const value = Math.min(max, Math.max(min, next))
    p.settings[key] = value
    void p.act(() => p.update({ [key]: value }))
  }
</script>

<div class="subtitle-appearance">
  {#each controls as control}
    {@const value = Math.round(p.settings[control.key] * 100) / 100}
    {@const percent = Math.round(value * 100) + '%'}
    {@const span = control.max - control.min}
    {@const original = subtitleAppearanceDefaults[control.key]}
    {@const label = p.t(control.label)}
    {@const decrease = control.key === 'subtitleScale' ? p.t('sizeDown') : p.t('decreaseSetting').replace('{setting}', label)}
    {@const increase = control.key === 'subtitleScale' ? p.t('sizeUp') : p.t('increaseSetting').replace('{setting}', label)}
    {@const reset = p.t('resetAppearanceValue')
      .replace('{setting}', label)
      .replace('{value}', Math.round(original * 100) + '%')}
    <div class="appearance-row" class:video-background={control.key === 'subtitleBackground'}>
      <label class="slider-setting" for={control.key}>
        <span>{label}<b>{percent}</b></span>
      </label>
      <span class="slider-rail" style:--default-position={100 * (original - control.min) / span + '%'}>
        <input
          id={control.key}
          type="range"
          min={control.min}
          max={control.max}
          step={control.step}
          value={value}
          style:--range-fill={100 * (value - control.min) / span + '%'}
          aria-label={label}
          aria-valuetext={percent}
          oninput={(e) => { p.settings[control.key] = e.currentTarget.valueAsNumber }}
          onchange={(e) => {
            const value = e.currentTarget.valueAsNumber
            void p.act(() => p.update({ [control.key]: value }))
          }}
        />
      </span>
      <div class="appearance-stepper">
        <button type="button" aria-label={decrease} title={decrease} disabled={value <= control.min}
          onclick={() => adjust(control, -1)}>−</button>
        <button type="button" aria-label={increase} title={increase} disabled={value >= control.max}
          onclick={() => adjust(control, 1)}>+</button>
      </div>
      <button type="button" class="icon reset-value" aria-label={reset} title={reset}
        disabled={value === original}
        onclick={() => p.act(() => p.update({ [control.key]: original }))}>
        <Icon name="refresh" size={14} />
      </button>
    </div>
  {/each}
</div>

<style>
  .appearance-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 2px 6px;
    align-items: center;
  }
  :global(.app:has(.movie-viewport.audio-only)) .video-background { display: none; }
  .slider-setting { grid-column: 1 / -1; }
  .appearance-stepper { display: flex; gap: 1px; }
  .slider-rail { position: relative; display: flex; }
  .slider-rail::after {
    content: '';
    position: absolute;
    inset: auto 7px -1px;
    height: 3px;
    background: linear-gradient(currentColor, currentColor) var(--default-position) / 2px 100% no-repeat;
    opacity: 0.7;
    pointer-events: none;
  }
  .reset-value { width: var(--stepper-size); min-height: var(--stepper-size); padding: 0; }
</style>
