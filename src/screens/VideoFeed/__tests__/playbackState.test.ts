import {describe, expect, it} from '@jest/globals'

import {createVideoFeedPlaybackState} from '#/screens/VideoFeed/playbackState'

describe('createVideoFeedPlaybackState', () => {
  it('saves and restores playback position onto a newly created player', () => {
    const state = createVideoFeedPlaybackState()
    const oldPlayer = {currentTime: 14.5}

    state.recordPosition('https://video.example/a.m3u8', oldPlayer)

    const newPlayer = {currentTime: 0}
    state.restorePosition(newPlayer, 'https://video.example/a.m3u8')

    expect(newPlayer.currentTime).toBe(14.5)
  })

  it('does not overwrite a saved position when blurring again before a restore seek completes', () => {
    const state = createVideoFeedPlaybackState()
    state.recordPosition('https://video.example/a.m3u8', {currentTime: 12})

    // Newly recreated player still reports 0 before its pending seek applies
    state.recordPosition('https://video.example/a.m3u8', {currentTime: 0})

    const nextPlayer = {currentTime: 0}
    state.restorePosition(nextPlayer, 'https://video.example/a.m3u8')
    expect(nextPlayer.currentTime).toBe(12)
  })

  it('allows an explicit scrub back to 0 to reset the saved position', () => {
    const state = createVideoFeedPlaybackState()
    state.recordPosition('https://video.example/a.m3u8', {currentTime: 12})
    state.setCurrentTime('https://video.example/a.m3u8', 0)

    const nextPlayer = {currentTime: 5}
    state.restorePosition(nextPlayer, 'https://video.example/a.m3u8')
    expect(nextPlayer.currentTime).toBe(5)
    expect(state.getCurrentTime('https://video.example/a.m3u8')).toBe(0)
  })

  it('preserves user pause intent independently of position updates', () => {
    const state = createVideoFeedPlaybackState()
    const src = 'https://video.example/a.m3u8'

    expect(state.isPaused(src)).toBe(false)

    state.setPaused(src, true)
    state.recordPosition(src, {currentTime: 9.2})
    expect(state.isPaused(src)).toBe(true)
    expect(state.getCurrentTime(src)).toBe(9.2)

    state.setPaused(src, false)
    expect(state.isPaused(src)).toBe(false)
    expect(state.getCurrentTime(src)).toBe(9.2)
  })

  it('ignores non-finite, negative, or throwing native player accesses without corrupting state', () => {
    const state = createVideoFeedPlaybackState()
    const src = 'https://video.example/a.m3u8'
    state.recordPosition(src, {currentTime: 7})

    state.recordPosition(src, {currentTime: Number.NaN})
    state.recordPosition(src, {currentTime: Number.POSITIVE_INFINITY})
    state.recordPosition(src, {currentTime: -3})
    state.setCurrentTime(src, Number.NaN)
    state.setCurrentTime(src, -1)

    const releasedPlayer = {
      get currentTime(): number {
        throw new Error('Player already released')
      },
      set currentTime(_value: number) {
        throw new Error('Player already released')
      },
    }
    expect(() => state.recordPosition(src, releasedPlayer)).not.toThrow()
    expect(() => state.restorePosition(releasedPlayer, src)).not.toThrow()
    expect(state.getCurrentTime(src)).toBe(7)
  })

  it('evicts the least-recently-updated video once maxEntries is exceeded', () => {
    const state = createVideoFeedPlaybackState({maxEntries: 2})

    state.recordPosition('a', {currentTime: 1})
    state.recordPosition('b', {currentTime: 2})
    // Refresh 'a' so 'b' becomes the oldest entry
    state.setPaused('a', true)
    state.recordPosition('c', {currentTime: 3})

    expect(state.get('a')).toEqual({currentTime: 1, paused: true})
    expect(state.get('b')).toBeUndefined()
    expect(state.get('c')).toEqual({currentTime: 3, paused: false})
  })
})
