import type { Messages } from './i18n'
import mediaExtensions from '../../../media-formats.json'
import type { Caps, MediaOpened, PlaybackPrep, CueBatch, PipelineStatus, LanguageEvent, ComponentStatus, ErrorEvent, DownloadProgress, Settings, UrlInfo, RecentItem, SubtitleVariant, SubtitleFormat } from './types'
import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { open, save } from '@tauri-apps/plugin-dialog'
export interface EmbeddedTrack {
  order: number
  default: boolean
  forced: boolean
  language: string | null
  title: string | null
}
export interface OnlineSubtitleResult {
  fileId: string
  fileName: string
  language: string
  release: string
}
export interface AppRelease {
  version: string
  notes: string
  publishedAt: string
  newer: boolean
  installable: boolean
}
export interface SubtitleInventory {
  embedded: EmbeddedTrack[]
  sidecars: string[]
  exactSidecar: string | null
  probeFailed: boolean
}
export interface PlaylistPreview {
  video: boolean
  durationMs: number
  jpeg: number[] | null
}
interface FolderMedia {
  folder: string
  files: string[]
}
export interface Commands {
  set_playback_capabilities: [ { caps: Caps }, void ]
  set_video_window_aspect: [{ sessionId: string | null; width: number; height: number }, void]
  close_media: [ undefined, void ]
  choose_media_folder: [{ title: string }, FolderMedia | null]
  choose_media_sources: [{ title: string }, (string | FolderMedia)[]]
  list_media_siblings: [{ path: string }, FolderMedia | null]
  playlist_preview: [{ path: string }, PlaylistPreview | null]
  playlist_file_times: [{ paths: string[] }, (number | null)[]]
  list_chapters: [ { sessionId: string }, { startMs: number; title: string }[] ]
  open_media: [ { path: string }, void ]
  probe_url: [ { url: string }, UrlInfo ]
  download_url: [ { url: string }, void ]
  cancel_download: [ undefined, void ]
  set_playhead: [ { sessionId: string; ms: number; playing: boolean }, void ]
  set_target_language: [ { code: string }, void ]
  set_source_language: [ { modeOrCode: string }, void ]
  select_audio_track: [ { order: number }, void ]
  report_playback_error: [ { sessionId: string; code: number }, void ]
  retry_failed: [ undefined, void ]
  start_transcription: [{ sessionId: string; regenerate?: boolean; audioTrackOrder?: number }, { missing: string[] }]
  delete_generated_subtitles: [{ sessionId: string; audioTrackOrder: number }, void]
  list_subtitle_tracks: [{ sessionId: string }, SubtitleInventory]
  read_embedded_subtitle: [{ sessionId: string; order: number }, string]
  read_sidecar_subtitle: [{ sessionId: string; name: string }, string]
  search_online_subtitles: [{ query: string; language: string }, OnlineSubtitleResult[]]
  download_online_subtitle: [{ fileId: string }, { name: string; text: string }]
  export_subtitles: [ { variant: SubtitleVariant; format: SubtitleFormat; path: string }, void ]
  suggest_export_paths: [ { variant: SubtitleVariant; format: SubtitleFormat }, string ]
  get_settings: [ undefined, Settings ]
  system_accent_color: [ undefined, string | null ]
  update_settings: [ { patch: Partial<Settings> }, Settings ]
  get_setup_status: [ undefined, ComponentStatus[] ]
  start_setup: [ { includeUrlTools: boolean; ids?: string[] }, void ]
  cancel_setup: [ undefined, void ]
  list_recent: [ undefined, RecentItem[] ]
  clear_cache: [ undefined, void ]
  reveal_in_folder: [ { path: string }, void ]
  app_info: [ undefined, {version:string; logDir:string; cacheBytes:number} ]
  update_ytdlp: [ undefined, void ]
  list_app_releases: [ undefined, AppRelease[] ]
  download_app_release: [ { version: string }, void ]
  prepared_app_release: [ undefined, string | null ]
  install_app_release: [ { version: string }, void ]
}
export interface Events {
  'system-accent-changed': string
  'media://opened': MediaOpened
  'media://prep': PlaybackPrep
  'pipeline://cues': CueBatch
  'pipeline://status': PipelineStatus
  'pipeline://language': LanguageEvent
  'setup://progress': ComponentStatus
  'download://progress': DownloadProgress
  'app-update://progress': { version: string; downloaded: number; total: number | null }
  'app://open-files': string[]
  'app://menu': 'open' | 'open-folder' | 'library' | 'close-file' | 'url' | 'export' | 'play-pause' | 'playlist' | 'previous-file' | 'next-file' | 'transcript' | 'subtitle-file' | 'find-subtitles' | 'settings'
  'app://error': ErrorEvent
}
export interface Backend {
  version(): Promise<string>
  call<K extends keyof Commands>(command: K, args?: Commands[K][0]): Promise<Commands[K][1]>
  listen<K extends keyof Events>(event: K, receive: (payload: Events[K]) => void): Promise<() => void>
  openFiles(): Promise<string[]>
  openFolder(): Promise<FolderMedia | null>
  saveFile(defaultPath: string): Promise<string | null>
  fullscreen(enabled: boolean): Promise<void>
  onDrop(receive: (paths: string[]) => void): Promise<() => void>
}

export function sortMediaPaths(paths: string[]) {
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return paths.sort(order.compare)
}

export class TauriBackend implements Backend {
  constructor(private readonly strings: () => Messages) {}
  version() { return getVersion() }
  call<K extends keyof Commands>(command: K, args?: Commands[K][0]): Promise<Commands[K][1]> {
    return invoke(command, args)
  }
  listen<K extends keyof Events>(event: K, receive: (payload: Events[K]) => void): Promise<UnlistenFn> {
    return listen<Events[K]>(event, ({ payload }) => receive(payload))
  }
  async openFiles() {
    const s = this.strings()
    return (await open({
      title: s.selectFile,
      multiple: true,
      directory: false,
      filters: [
        { name: s.supported, extensions: mediaExtensions },
        { name: s.allFiles, extensions: ['*'] },
      ],
    })) ?? []
  }
  async openFolder() {
    const source = await this.call('choose_media_folder', { title: this.strings().openFolder })
    if (source) sortMediaPaths(source.files)
    return source
  }
  saveFile(defaultPath: string) { return save({ defaultPath, title: this.strings().exportSubs.replace(/…$/, '') }) }
  fullscreen(enabled: boolean) { return getCurrentWindow().setFullscreen(enabled) }
  onDrop(receive: (paths:string[]) => void) {
    return getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'drop' && payload.paths.length) receive(payload.paths)
    })
  }
}
