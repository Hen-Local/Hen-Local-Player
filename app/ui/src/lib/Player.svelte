<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte'
  import { backend, mockMode, player as p } from './stores.svelte'
  import { offsetAudio } from './audio-sync'
  import AudioLyrics from './AudioLyrics.svelte'
  import SubtitleOverlay from './SubtitleOverlay.svelte'
  import Controls from './Controls.svelte'
  import Icon from './Icon.svelte'
  import { inPiP, supportsPiP, togglePiP, updatePiPCaptions } from './picture-in-picture'
  import { subtitleTracks } from './subtitle-tracks.svelte'
  import { activeAuthoredFrame, lastStartedCue } from './subtitle-tracks'
  let { panelOpen, children }: { panelOpen: boolean; children: Snippet } = $props()
  let surface: HTMLDivElement, stage: HTMLDivElement
  let pictureBottomGap = $state(0)
  let video = $state<HTMLVideoElement>()
  let box = $state({ width: 0, height: 0, left: 0, top: 0 }),
    buffered = $state.raw<[number, number][]>([]),
    idle = $state(false),
    pointerAway = $state(false),
    controlsHeight = $state(0),
    controlsHeld = $state(false),
    controlsPressed = $state(false),
    pipActive = $state(false),
    pipAvailable = $state(false)
  let lastReport = 0,
    idleTimer = 0,
    clickTimer = 0,
    wakeTap = false
  let url = $derived(p.prep?.mediaUrl || p.media?.mediaUrl || null)
  let controlsVisible = $derived(
    panelOpen || controlsPressed || (!pointerAway && (!idle || !p.playing || controlsHeld)),
  )
  function measure() {
    if (!stage || !surface || !video) return
    const { clientWidth: w, clientHeight: h } = stage,
      aspect = p.quarterTurn ? (video.videoHeight || 9) / (video.videoWidth || 16)
        : (video.videoWidth || 16) / (video.videoHeight || 9)
    const width = Math.min(w, h * aspect), height = width / aspect
    const top = (h - height) / 2
    box = { width, height, left: (w - width) / 2, top }
    pictureBottomGap = surface.clientHeight - stage.offsetTop - top - height
  }
  function intrinsicSizeChanged(element: HTMLVideoElement) {
    if (element !== video || element.dataset.session !== p.media?.sessionId || element.readyState < 1) return
    p.audioOnly = !element.videoWidth || !element.videoHeight
    measure()
    p.syncVideoWindowAspect(element)
  }
  function updateBuffered(element: HTMLVideoElement) {
    if (element !== video || element.dataset.session !== p.media?.sessionId) return
    const ranges = element.buffered
    buffered = Array.from({ length: ranges.length }, (_, i) => [ranges.start(i) * 1000, ranges.end(i) * 1000])
  }
  let videoPageEnd = $state<number | null>(null), audioPageEnd = $state<number | null>(null)
  let advancing = $state(false), clockRevision = $state(0)
  let scheduling = $derived(p.startingTranscription || p.status?.stage === 'processing' || p.status?.stage === 'paused')

  // Native timeupdate drives the transport. Wake precisely at subtitle edges
  // between those events, including gaps, overlapping imports and overflow pages.
  let nextBoundary = $derived.by(() => {
    if (subtitleTracks.selected === 'off') return Infinity
    const authored = subtitleTracks.authored
    if (authored) return activeAuthoredFrame(authored, p.ms).until
    if (p.settings.subtitleMode === 'off') return Infinity
    const delay = subtitleTracks.delayMs, now = p.ms - delay
    const index = lastStartedCue(p.cues, now)
    const end = p.cues[index]?.endMs ?? Infinity
    const next = p.cues[index + 1]?.startMs ?? Infinity
    const page = p.audioOnly ? audioPageEnd : videoPageEnd
    return Math.min((end > now ? Math.min(end, next) : next) + delay,
      page !== null && page > p.ms ? page : Infinity)
  })
  $effect(() => {
    const element = video, boundary = nextBoundary, rate = p.rate
    // A seek within one cue changes the wall time of the same boundary.
    void clockRevision
    if (!element || !advancing || !Number.isFinite(boundary)) return
    let timer = 0
    function wake() {
      if (!element || element.paused || element.seeking) return
      const time = element.currentTime * 1000
      const wait = (boundary - time) / rate
      if (wait > 0) timer = window.setTimeout(wake, Math.max(8, Math.ceil(wait)))
      else p.ms = time
    }
    wake()
    return () => clearTimeout(timer)
  })

  function sync(force = false) {
    if (!video || video.dataset.session !== p.media?.sessionId) return
    p.ms = video.currentTime * 1000
    if (force && Number.isFinite(video.duration) && video.duration > 0) {
      p.duration = video.duration * 1000
      navigator.mediaSession?.setPositionState?.({
        duration: video.duration,
        playbackRate: video.playbackRate,
        position: Math.min(video.currentTime, video.duration),
      })
    }
    p.remember()
    if (force || (scheduling && p.playing && performance.now() - lastReport >= 200)) {
      lastReport = performance.now()
      void p.act(() => p.reportPlayhead())
    }
  }
  function resync() {
    clockRevision++
    sync(true)
  }
  $effect(() => {
    if (scheduling) untrack(() => sync(true))
  })
  function activity() {
    idle = false
    clearTimeout(idleTimer)
    if (p.playing && !controlsHeld && !panelOpen)
      idleTimer = window.setTimeout(() => (idle = true), 2500)
  }
  function wakeControls() {
    if (!controlsVisible && video) p.ms = video.currentTime * 1000
    pointerAway = false
    activity()
  }
  function mouseEnter(e: PointerEvent) {
    if (e.pointerType === 'mouse') wakeControls()
  }
  function mouseLeave(e: PointerEvent) {
    if (e.pointerType === 'mouse') pointerAway = true
  }
  function pointerMove(e: PointerEvent) {
    if (e.pointerType === 'touch') return
    // A captured seek/volume slider still receives moves beyond the window.
    if (e.clientX < 0 || e.clientX >= innerWidth || e.clientY < 0 || e.clientY >= innerHeight) {
      mouseLeave(e)
    } else wakeControls()
  }
  $effect(() => {
    activity()
  })
  function play() {
    p.playing = true
    sync(true)
    activity()
  }
  function pause() {
    p.playing = false
    p.remember(true)
    advancing = false
    activity()
    sync(true)
  }
  function loaded(element: HTMLVideoElement) {
    if (element !== video || element.dataset.session !== p.media?.sessionId) return
    intrinsicSizeChanged(element)
    updateBuffered(element)
    for (const track of Array.from(element.textTracks)) {
      if (track.kind === 'captions' || track.kind === 'subtitles') track.mode = 'disabled'
    }
    p.restoreVideo(element)
    sync(true)
  }
  function reportError() {
    if (!p.media || !video?.error) return
    if (mockMode && p.media.sourcePath?.startsWith('browser:')) {
      p.message(p.t('browserUnsupported'))
      return
    }
    void p.act(() =>
      backend.call('report_playback_error', {
        sessionId: p.media!.sessionId,
        code: video!.error!.code,
      }),
    )
  }
  $effect(() => {
    p.video = video ?? null
    if (video) {
      video.volume = p.volume
      video.playbackRate = p.rate
    }
  })
  $effect(() => {
    const id = p.media?.sessionId
    if (id) {
      buffered = []
      idle = false
    }
  })
  $effect(() => {
    const element = video
    if (!element) {
      pipActive = pipAvailable = false
      return
    }
    const update = () => {
      pipActive = inPiP(element)
      pipAvailable = !!element.videoWidth && supportsPiP(element)
    }
    const events = [
      'loadedmetadata',
      'resize',
      'emptied',
      'enterpictureinpicture',
      'leavepictureinpicture',
      'webkitpresentationmodechanged',
    ]
    update()
    for (const event of events) element.addEventListener(event, update)
    return () => {
      for (const event of events) element.removeEventListener(event, update)
    }
  })
  $effect(() => {
    void p.quarterTurn
    if (video && video.readyState >= 1) intrinsicSizeChanged(video)
  })
  const needsOffset = $derived(p.audioDelayMs !== 0)
  let shifted = $state.raw<ReturnType<typeof offsetAudio>>()
  $effect(() => {
    if (!video || !url || !needsOffset || !p.media?.audioTracks.length) return
    const output = offsetAudio(video, url, () => {
      p.audioDelayMs = 0
      p.toast(p.t('audioDelayFailed'))
    })
    shifted = output
    return () => { output.dispose(); shifted = undefined }
  })
  $effect(() => { shifted?.setDelay(p.audioDelayMs) })

  let nativeCaptions: { video: HTMLVideoElement; track: TextTrack } | null = null
  $effect(() => {
    if (!video || !pipActive) {
      if (nativeCaptions) nativeCaptions.track.mode = 'disabled'
      return
    }
    if (nativeCaptions?.video !== video) {
      nativeCaptions = { video, track: video.addTextTrack('captions', p.t('subtitles')) }
    }
    nativeCaptions.track.mode = 'showing'
    updatePiPCaptions(nativeCaptions.track, subtitleTracks.pipCues(p.cues, p.settings))
  })
  function togglePictureInPicture() {
    const element = video
    if (element) void p.act(() => togglePiP(element))
  }
  function clickStage(e: MouseEvent) {
    if (
      wakeTap ||
      !(e.target instanceof HTMLElement) ||
      e.target.closest('button,input,select,[data-transport]')
    )
      return
    clearTimeout(clickTimer)
    if (e.detail === 2) {
      void p.act(() => p.full(!p.fullscreen))
    } else if (e.detail === 1) clickTimer = window.setTimeout(() => p.toggle(), 260)
  }
  $effect(() => {
    if (navigator.mediaSession && typeof MediaMetadata !== 'undefined' && p.media)
      navigator.mediaSession.metadata = new MediaMetadata({ title: p.media.title })
  })
  $effect(() => {
    if (navigator.mediaSession)
      navigator.mediaSession.playbackState = p.playing ? 'playing' : 'paused'
  })
  function mediaKeys() {
    const session = navigator.mediaSession
    if (!session) return () => {}
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      [
        'play',
        () => {
          void p.video?.play().catch((e) => p.message(e))
        },
      ],
      ['pause', () => p.video?.pause()],
      [
        'nexttrack',
        () => {
          void p.next()
        },
      ],
      [
        'previoustrack',
        () => {
          void p.previous()
        },
      ],
      ['seekforward', ({ seekOffset }) => p.skip((seekOffset ?? 10) * 1000)],
      ['seekbackward', ({ seekOffset }) => p.skip(-(seekOffset ?? 10) * 1000)],
      [
        'seekto',
        ({ seekTime }) => {
          if (seekTime !== undefined) p.seek(seekTime * 1000)
        },
      ],
      [
        'stop',
        () => {
          void p.close()
        },
      ],
    ]
    const supported: MediaSessionAction[] = []
    for (const [name, handler] of actions) {
      try {
        session.setActionHandler(name, handler)
        supported.push(name)
      } catch {
        /* Native support varies per desktop webview and action. */
      }
    }
    return () => {
      for (const name of supported) session.setActionHandler(name, null)
      session.metadata = null
      session.playbackState = 'none'
      session.setPositionState?.()
    }
  }
  onMount(() => {
    const removeMediaKeys = mediaKeys()
    const size = new ResizeObserver(measure)
    size.observe(stage)
    size.observe(surface)
    // Sidebars and the title bar are siblings of the video, inside the same window.
    const root = document.documentElement
    root.addEventListener('pointerenter', mouseEnter)
    root.addEventListener('pointerleave', mouseLeave)
    return () => {
      root.removeEventListener('pointerenter', mouseEnter)
      root.removeEventListener('pointerleave', mouseLeave)
      removeMediaKeys()
      size.disconnect()
      clearTimeout(idleTimer)
      clearTimeout(clickTimer)
      p.video = null
    }
  })
</script>

<svelte:window onkeydowncapture={wakeControls} onpointermove={pointerMove} />

<div class="player-surface" bind:this={surface}>
  <div
    bind:this={stage}
    class="video-stage movie-viewport"
    class:audio-only={p.audioOnly}
    class:controls-visible={controlsVisible}
    class:hide-cursor={!controlsVisible}
    role="presentation"
    onpointerdown={(e) => {
      wakeTap = e.pointerType === 'touch' && !controlsVisible
      wakeControls()
    }}
    onfocusin={activity}
    onclick={clickStage}
  >
    {#if p.media}
      {#key p.media.sessionId}
        {#if url}<video
            bind:this={video}
            draggable={mockMode ? undefined : false}
            src={url}
            class:turned={p.quarterTurn}
            style:--rotation={p.rotation + 'deg'}
            data-session={p.media.sessionId}
            preload="auto"
            playsinline
            onloadedmetadata={(e) => loaded(e.currentTarget)}
            onresize={(e) => intrinsicSizeChanged(e.currentTarget)}
            ondurationchange={resync}
            onratechange={resync}
            onplaying={() => { advancing = true; clockRevision++; sync() }}
            onwaiting={() => { advancing = false }}
            onplay={play}
            onpause={pause}
            onended={() => {
              pause()
              p.ended()
            }}
            onseeked={(e) => { updateBuffered(e.currentTarget); resync() }}
            ontimeupdate={() => sync()}
            onprogress={(e) => updateBuffered(e.currentTarget)}
            onemptied={(e) => updateBuffered(e.currentTarget)}
            onerror={reportError}
          >
            <track kind="captions" />
          </video>
          {#if p.audioOnly}<AudioLyrics onPageEnd={(ms) => audioPageEnd = ms} />{/if}
        {:else}<div class="stage-state">
            <Icon name="film" size={40} />
            <strong>{p.t('preparing')}</strong>
            <progress max="1" value={p.prep?.progress ?? 0}></progress>
            <small>{Math.round((p.prep?.progress ?? 0) * 100)}%</small>
          </div>{/if}
      {/key}
      <SubtitleOverlay
        {box}
        audioOnly={p.audioOnly}
        onPageEnd={(ms) => videoPageEnd = ms}
        clearance={controlsVisible ? Math.max(0, controlsHeight + 12 - pictureBottomGap) : 0}
      />
      {#if p.status?.stage === 'needs-setup' && !url && subtitleTracks.selected === 'generated' && p.settings.subtitleMode !== 'off'}<button
          class="stage-chip"
          onclick={() => (p.dialog = 'setup')}
        >
          {p.t('needsSetup')} →
        </button>
      {/if}
    {/if}
  </div>
  {#if p.media}
    <div
      class="floating-slot"
      class:transport-hidden={!controlsVisible}
      bind:clientHeight={controlsHeight}
    >
      <Controls visible={controlsVisible}
        {buffered}
        {pipAvailable}
        {pipActive}
        onpip={togglePictureInPicture}
        onhold={(held, pressed) => {
          controlsHeld = held
          controlsPressed = pressed
        }}
      >{@render children()}</Controls>
    </div>
  {/if}
</div>

<style>
  .video-stage video { transform: rotate(var(--rotation)); }
  .video-stage video.turned {
    inset: 50% auto auto 50%;
    width: 100dvh;
    height: 100vw;
    transform: translate(-50%, -50%) rotate(var(--rotation));
  }
  .video-stage.hide-cursor {
    cursor: none;
  }
  .floating-slot {
    position: absolute;
    inset: auto 0 0;
    z-index: 5;
    width: 100%;
    box-sizing: border-box;
    --transport-inset: clamp(8px, 2.2vw, 24px);
    padding: 0 var(--transport-inset) max(clamp(18px, 4.6vh, 38px), env(safe-area-inset-bottom));
    container-type: inline-size;
    pointer-events: none;
  }
  .floating-slot.transport-hidden :global([data-transport]) {
    pointer-events: none;
  }
  @media (max-height: 340px) {
    .floating-slot {
      padding-bottom: max(clamp(10px, 3.6vh, 16px), env(safe-area-inset-bottom));
    }
  }
</style>
