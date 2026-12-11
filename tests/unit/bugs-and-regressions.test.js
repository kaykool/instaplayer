import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { formatTime } from '../../src/utils.js';
import InstaPlayerUI from '../../src/player.js';

globalThis.formatTime = formatTime;

describe('Bug Detection & Regression Prevention Tests', () => {
  let container;
  let video;

  beforeEach(() => {
    container = document.createElement('div');
    container.className = '_aaqg';
    document.body.appendChild(container);

    video = document.createElement('video');
    container.appendChild(video);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('Bug Check 1: Post-destroy media event does not throw TypeError on null elements', () => {
    const playerUI = new InstaPlayerUI(video);
    playerUI.destroy();

    expect(() => {
      video.dispatchEvent(new Event('timeupdate'));
      video.dispatchEvent(new Event('volumechange'));
      video.dispatchEvent(new Event('play'));
      video.dispatchEvent(new Event('pause'));
      video.dispatchEvent(new Event('ratechange'));
    }).not.toThrow();
  });

  it('Bug Check 2: Time display prevents NaN:NaN output when duration is 0 or NaN', () => {
    const playerUI = new InstaPlayerUI(video);

    Object.defineProperty(video, 'duration', { value: 0, configurable: true });
    Object.defineProperty(video, 'currentTime', { value: 0, configurable: true });

    playerUI.updateTimeState();
    expect(playerUI.elements.timeLabel.textContent).toBe('0:00 / 0:00');

    Object.defineProperty(video, 'duration', { value: NaN, configurable: true });
    playerUI.updateTimeState();
    expect(playerUI.elements.timeLabel.textContent).toBe('0:00 / 0:00');
    playerUI.destroy();
  });

  it('Bug Check 3: Document click outside speed menu when unmounted does not throw error', () => {
    const playerUI = new InstaPlayerUI(video);
    playerUI.destroy();

    expect(() => {
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }).not.toThrow();
  });

  it('Bug Check 4: Play button handles rejected video.play() promise safely without crash', async () => {
    const playerUI = new InstaPlayerUI(video);
    const playBtn = playerUI.elements.playBtn;

    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    video.play = vi
      .fn()
      .mockRejectedValue(
        new Error(
          "NotAllowedError: play() failed because the user didn't interact with the document first",
        ),
      );

    expect(() => {
      playBtn.click();
    }).not.toThrow();
    playerUI.destroy();
  });

  it('Bug Check 5: Double destroy() call on same instance is safe and idempotent', () => {
    const playerUI = new InstaPlayerUI(video);

    expect(() => {
      playerUI.destroy();
      playerUI.destroy();
    }).not.toThrow();

    expect(playerUI.host).toBeNull();
  });

  it('Bug Check 6: Preserves user unmuted state when pausing and re-playing (audio mute bug fix)', () => {
    video.muted = false;
    const playerUI = new InstaPlayerUI(video);
    const playBtn = playerUI.elements.playBtn;

    expect(video.muted).toBe(false);

    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    video.pause = vi.fn(() => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
    });
    playBtn.click();

    video.muted = true;

    video.play = vi.fn().mockResolvedValue();
    playBtn.click();

    video.dispatchEvent(new Event('play'));
    expect(video.muted).toBe(false);
    playerUI.destroy();
  });

  it('Bug Check 7: Unmutes a video that Instagram left muted at attach time', () => {
    video.muted = true;

    const playerUI = new InstaPlayerUI(video);

    expect(video.muted).toBe(false);
    expect(playerUI.elements.muteBtn.textContent).toBe('🔊');
    playerUI.destroy();
  });

  it('Bug Check 8: Retries do not override a user-initiated mute', () => {
    video.muted = true;
    const playerUI = new InstaPlayerUI(video);
    const muteBtn = playerUI.elements.muteBtn;

    muteBtn.click();
    expect(video.muted).toBe(true);
    expect(playerUI.userExplicitlyUnmuted).toBe(false);

    video.dispatchEvent(new Event('play'));
    video.dispatchEvent(new Event('volumechange'));
    playerUI.ensureUnmuted();

    expect(video.muted).toBe(true);
    playerUI.destroy();
  });

  it('Bug Check 9: Re-unmutes when Instagram re-applies mute after attach', () => {
    video.muted = true;
    const playerUI = new InstaPlayerUI(video);
    expect(video.muted).toBe(false);

    video.muted = true;
    video.dispatchEvent(new Event('volumechange'));

    expect(video.muted).toBe(false);
    expect(playerUI.elements.muteBtn.textContent).toBe('🔊');
    playerUI.destroy();
  });

  it.each([
    [0, 1],
    [1, 0],
  ])(
    'Bug Check 10: Restores shared parent, wrapper, and overlay styles cleanly regardless of destroy order %p',
    (first, second) => {
      const sharedParent = document.createElement('div');
      const wrapper = document.createElement('div');
      wrapper.setAttribute('aria-label', 'Video player');
      const nativeMute = document.createElement('button');
      nativeMute.setAttribute('aria-label', 'Mute');
      const v1 = document.createElement('video');
      const v2 = document.createElement('video');

      wrapper.append(v1, v2);
      sharedParent.append(wrapper, nativeMute);
      document.body.appendChild(sharedParent);

      const players = [new InstaPlayerUI(v1, sharedParent), new InstaPlayerUI(v2, sharedParent)];

      expect(sharedParent.style.position).toBe('relative');
      expect(wrapper.style.height).toBe('calc(100% - 38px)');
      expect(nativeMute.style.pointerEvents).toBe('none');

      players[first].destroy();
      expect(sharedParent.style.position).toBe('relative');
      expect(wrapper.style.height).toBe('calc(100% - 38px)');
      expect(nativeMute.style.pointerEvents).toBe('none');

      players[second].destroy();
      expect(sharedParent.style.position).toBe('');
      expect(wrapper.style.height).toBe('');
      expect(nativeMute.style.pointerEvents).toBe('');
    },
  );

  it('Bug Check 11: Caps auto-unmute retries to prevent volumechange ping-pong loops', () => {
    let mutedWrites = 0;
    let isMuted = false;
    Object.defineProperty(video, 'muted', {
      get: () => isMuted,
      set: (val) => {
        isMuted = val;
        if (!val) mutedWrites++;
      },
      configurable: true,
    });

    const playerUI = new InstaPlayerUI(video);
    video.addEventListener('volumechange', () => {
      if (!isMuted) {
        isMuted = true;
        video.dispatchEvent(new Event('volumechange'));
      }
    });

    isMuted = true;
    video.dispatchEvent(new Event('volumechange'));

    expect(mutedWrites).toBeLessThanOrEqual(5);
    playerUI.destroy();
  });
});
