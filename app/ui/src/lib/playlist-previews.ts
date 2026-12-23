import { backend } from './stores.svelte'
import type { QueueItem } from './playlist'

export interface MediaPreview {
  kind: 'video' | 'audio'
  durationMs: number
  frame: Blob | null
}

// Key by queue entry so reopening a folder refreshes replaced files. Limit
// retained JPEGs even if the viewer scrolls through thousands of entries.
const cache = new Map<QueueItem, Promise<MediaPreview | null>>()
const pending = new Set<() => Promise<void>>()
let running = 0

function pump() {
  for (const job of pending) {
    if (running >= 2) break
    pending.delete(job)
    running++
    void job().finally(() => { running--; pump() })
  }
}

function load(item: QueueItem) {
  let result = cache.get(item)
  if (result) cache.delete(item)
  else {
    result = backend.call('playlist_preview', { path: item.path }).then((data): MediaPreview | null => data && ({
      kind: data.video ? 'video' : 'audio',
      durationMs: data.durationMs,
      frame: data.jpeg ? new Blob([new Uint8Array(data.jpeg)], { type: 'image/jpeg' }) : null,
    })).catch(() => null)
  }
  cache.set(item, result)
  if (cache.size > 96) cache.delete(cache.keys().next().value!)
  return result
}

// A single observer serves the entire scroll viewport. Drop queued work when
// an entry leaves it, and release decoded images outside the visible range.
export function playlistObserver() {
  const entries = new Map<Element, (visible: boolean) => void>()
  let observer: IntersectionObserver | undefined
  return function observe(node: Element, item: QueueItem, display: (result: MediaPreview | null) => void) {
    observer ??= new IntersectionObserver(changes => {
      for (const change of changes) entries.get(change.target)?.(change.isIntersecting)
      pump()
    }, { root: node.closest('.queue-list'), rootMargin: '140px 0px' })
    let visible = false
    const job = async () => {
      const data = await load(item)
      if (visible) display(data)
    }
    entries.set(node, active => {
      visible = active
      if (active) pending.add(job)
      else {
        pending.delete(job)
        display(null)
      }
    })
    observer.observe(node)
    return () => {
      visible = false
      pending.delete(job)
      entries.delete(node)
      observer?.unobserve(node)
      if (!entries.size) { observer?.disconnect(); observer = undefined }
    }
  }
}
