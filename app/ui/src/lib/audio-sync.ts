// Keep the video clock authoritative for seeking, captions and recognition.
// A second media element can play ahead as well as behind a local movie.
export function offsetAudio(video: HTMLVideoElement, url: string, onError: () => void) {
  // Match the primary element's playback clock. WebKit can stall a separate
  // HTMLAudioElement for hundreds of milliseconds on every rate change.
  const audio = document.createElement('video')
  audio.playsInline = true
  const originalMute = video.muted
  let delay = 0
  let timer = 0
  let disposed = false
  let waiting = false
  let changed = false
  const events = new AbortController()
  const options = { signal: events.signal }

  function stop() {
    window.clearTimeout(timer)
    audio.pause()
  }

  function sync() {
    window.clearTimeout(timer)
    if (disposed || !audio.readyState || !video.readyState) return
    const target = video.currentTime - delay
    const rate = video.playbackRate
    if (video.paused || video.seeking || video.ended || waiting || target < 0 || target >= audio.duration) {
      stop()
      if (target < 0 && !video.paused && !video.ended && !video.seeking && !waiting)
        timer = window.setTimeout(sync, Math.max(8, -target * 1000 / rate))
      return
    }
    if (audio.seeking) return
    const drift = target - audio.currentTime
    let speed = rate
    // Apply user edits immediately. Ignore ordinary decoder startup jitter
    // and avoid repeated seeks while the two clocks settle after a jump.
    if (Math.abs(drift) > Math.max(.25, rate * .35) || ((changed || audio.paused) && Math.abs(drift) > .04)) {
      audio.currentTime = target
    } else if (!audio.paused && Math.abs(drift) > .065) {
      const correction = Math.min(.12 * rate, Math.max(-.12 * rate, drift * 2))
      speed = Math.min(5, Math.max(.25, rate + correction))
    }
    changed = false
    if (Math.abs(audio.playbackRate - speed) > .001) audio.playbackRate = speed
    if (audio.paused) void audio.play().catch(error => {
      if (!disposed && error.name !== 'AbortError') onError()
    })
  }

  video.addEventListener('volumechange', () => { audio.volume = video.volume }, options)
  video.addEventListener('playing', () => { waiting = false; sync() }, options)
  video.addEventListener('waiting', () => { waiting = true; stop() }, options)
  for (const event of ['pause', 'seeking', 'ended']) video.addEventListener(event, stop, options)
  for (const event of ['seeked', 'ratechange', 'timeupdate']) video.addEventListener(event, sync, options)
  audio.addEventListener('loadedmetadata', sync, options)
  audio.addEventListener('seeked', sync, options)
  audio.addEventListener('error', onError, options)
  audio.preload = 'auto'
  audio.volume = video.volume
  audio.muted = originalMute
  video.muted = true
  audio.src = url
  return {
    setDelay(ms: number) {
      delay = ms / 1000
      changed = true
      sync()
    },
    dispose() {
      disposed = true
      events.abort()
      stop()
      video.muted = originalMute
      audio.removeAttribute('src')
      audio.load()
    },
  }
}
