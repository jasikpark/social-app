export type VideoPlaybackState = {
  currentTime: number
  paused: boolean
}

export type VideoPlayerLike = {
  currentTime: number
}

const MAX_SAVED_VIDEOS = 200

/**
 * Tracks per-video playback position and explicit user pause state within a
 * VideoFeed session so players can be released on screen blur or recycled
 * across the 3-player pool without losing playback progress.
 */
export function createVideoFeedPlaybackState({
  maxEntries = MAX_SAVED_VIDEOS,
}: {
  maxEntries?: number
} = {}) {
  const entries = new Map<string, VideoPlaybackState>()

  const upsert = (source: string, next: VideoPlaybackState) => {
    if (!source) return
    entries.delete(source)
    entries.set(source, next)
    if (entries.size > maxEntries) {
      const oldest = entries.keys().next().value
      if (oldest !== undefined) {
        entries.delete(oldest)
      }
    }
  }

  return {
    get(source: string): VideoPlaybackState | undefined {
      return entries.get(source)
    },

    isPaused(source: string): boolean {
      return entries.get(source)?.paused ?? false
    },

    getCurrentTime(source: string): number {
      return entries.get(source)?.currentTime ?? 0
    },

    setPaused(source: string, paused: boolean) {
      if (!source) return
      const existing = entries.get(source)
      upsert(source, {
        currentTime: existing?.currentTime ?? 0,
        paused,
      })
    },

    /**
     * Records an explicit seek target (including 0 when the user scrubs back
     * to the start).
     */
    setCurrentTime(source: string, currentTime: number) {
      if (!source || !Number.isFinite(currentTime) || currentTime < 0) return
      const existing = entries.get(source)
      upsert(source, {
        currentTime,
        paused: existing?.paused ?? false,
      })
    },

    /**
     * Captures the player's current playhead before it is released or recycled.
     * Ignores a 0 playhead so blurring again before a pending restore seek
     * completes does not wipe a previously saved timestamp.
     */
    recordPosition(source: string, player: VideoPlayerLike) {
      if (!source) return
      let time: number
      try {
        time = player.currentTime
      } catch {
        return
      }
      if (!Number.isFinite(time) || time <= 0) return
      const existing = entries.get(source)
      upsert(source, {
        currentTime: time,
        paused: existing?.paused ?? false,
      })
    },

    /**
     * Seeks a newly created or replaced player back to its saved position.
     */
    restorePosition(player: VideoPlayerLike, source: string) {
      const savedTime = entries.get(source)?.currentTime ?? 0
      if (savedTime <= 0) return
      try {
        player.currentTime = savedTime
      } catch {
        // Ignore if the native player was released concurrently.
      }
    },
  }
}

export type VideoFeedPlaybackState = ReturnType<
  typeof createVideoFeedPlaybackState
>
