import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test';
import { formatTime } from '../../src/utils.js';
import InstaPlayerUI from '../../src/player.js';

globalThis.formatTime = formatTime;

describe('InstaPlayerUI Component (src/player.js)', () => {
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

  it('creates Shadow DOM overlay container attached to video parent', () => {
    const playerUI = new InstaPlayerUI(video);

    expect(playerUI.host).not.toBeNull();
    expect(playerUI.shadow).not.toBeNull();
    expect(container.querySelector('.instaplayer-host')).toBe(playerUI.host);
    playerUI.destroy();
  });

  it('renders control elements inside Shadow Root including sound button', () => {
    const playerUI = new InstaPlayerUI(video);
    const shadow = playerUI.shadow;

    expect(shadow.querySelector('.ip-play-btn')).not.toBeNull();
    expect(shadow.querySelector('.ip-mute-btn')).not.toBeNull();
    expect(shadow.querySelector('.ip-seeker')).not.toBeNull();
    expect(shadow.querySelector('.ip-speed-btn')).not.toBeNull();
    expect(shadow.querySelector('.ip-fs-btn')).toBeNull();
    playerUI.destroy();
  });

  it('updates Play/Pause icon state on video play/pause events', () => {
    const playerUI = new InstaPlayerUI(video);
    const playBtn = playerUI.elements.playBtn;

    expect(playBtn.textContent).toBe('▶');

    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    video.dispatchEvent(new Event('play'));
    expect(playBtn.textContent).toBe('❚❚');

    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    video.dispatchEvent(new Event('pause'));
    expect(playBtn.textContent).toBe('▶');
    playerUI.destroy();
  });

  it('updates Mute icon state on video volumechange event', () => {
    const playerUI = new InstaPlayerUI(video);
    const muteBtn = playerUI.elements.muteBtn;

    expect(muteBtn.textContent).toBe('🔊');

    muteBtn.click();
    video.dispatchEvent(new Event('volumechange'));
    expect(muteBtn.textContent).toBe('🔇');
    playerUI.destroy();
  });

  it('treats volume === 0 as muted and restores audible volume when unmuted', () => {
    const playerUI = new InstaPlayerUI(video);
    const muteBtn = playerUI.elements.muteBtn;

    video.muted = false;
    video.volume = 0;
    video.dispatchEvent(new Event('volumechange'));
    expect(muteBtn.textContent).toBe('🔇');

    muteBtn.click();
    expect(video.muted).toBe(false);
    expect(video.volume).toBe(1);
    expect(muteBtn.textContent).toBe('🔊');
    playerUI.destroy();
  });

  it('destroys overlay and cleans up DOM host on destroy()', () => {
    const playerUI = new InstaPlayerUI(video);
    expect(container.contains(playerUI.host)).toBe(true);

    playerUI.destroy();

    expect(playerUI.host).toBeNull();
    expect(container.querySelector('.instaplayer-host')).toBeNull();
  });

  it('updates progress fill on input, commits seek once on drag, and handles off-track release', () => {
    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    Object.defineProperty(video, 'duration', { value: 120, configurable: true });
    let currentTimeWrites = 0;
    let storedTime = 0;
    Object.defineProperty(video, 'currentTime', {
      get: () => storedTime,
      set: (v) => {
        currentTimeWrites++;
        storedTime = v;
      },
      configurable: true,
    });

    const playerUI = new InstaPlayerUI(video);
    const { seeker, timeLabel } = playerUI.elements;

    seeker.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    seeker.value = '50';
    seeker.dispatchEvent(new Event('input', { bubbles: true }));

    expect(seeker.style.getPropertyValue('--ip-progress')).toBe('50%');
    expect(timeLabel.textContent).toBe('1:00 / 2:00');
    expect(currentTimeWrites).toBe(0);

    seeker.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    seeker.dispatchEvent(new Event('change', { bubbles: true }));

    expect(currentTimeWrites).toBe(1);
    expect(storedTime).toBe(60);
    expect(playerUI.isUserSeeking).toBe(false);

    seeker.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(playerUI.isUserSeeking).toBe(true);
    expect(playerUI.host.style.display).toBe('block');

    window.dispatchEvent(new MouseEvent('mouseup'));
    expect(playerUI.isUserSeeking).toBe(false);
    expect(playerUI.host.style.display).toBe('none');
    playerUI.destroy();
  });

  it('ignores Infinity duration during seek input and commit', () => {
    Object.defineProperty(video, 'duration', { value: Infinity, configurable: true });
    let storedTime = 0;
    Object.defineProperty(video, 'currentTime', {
      get: () => storedTime,
      set: (v) => {
        storedTime = v;
      },
      configurable: true,
    });

    const playerUI = new InstaPlayerUI(video);
    const { seeker, timeLabel } = playerUI.elements;

    seeker.value = '50';
    seeker.dispatchEvent(new Event('input', { bubbles: true }));
    seeker.dispatchEvent(new Event('change', { bubbles: true }));

    expect(storedTime).toBe(0);
    expect(timeLabel.textContent).toBe('0:00 / 0:00');
    playerUI.destroy();
  });

  it('does not preventDefault touchstart on buttons while preventing host click navigation', () => {
    const playerUI = new InstaPlayerUI(video);

    const touchEvt = new Event('touchstart', { bubbles: true, cancelable: true });
    playerUI.elements.playBtn.dispatchEvent(touchEvt);
    expect(touchEvt.defaultPrevented).toBe(false);

    const hostClickEvt = new MouseEvent('click', { bubbles: true, cancelable: true });
    playerUI.host.dispatchEvent(hostClickEvt);
    expect(hostClickEvt.defaultPrevented).toBe(true);
    playerUI.destroy();
  });

  describe('Low-overhead Visibility Control', () => {
    it('initially hides control bar when video is paused and not hovered', () => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      const playerUI = new InstaPlayerUI(video);

      expect(playerUI.host.style.display).toBe('none');
      expect(playerUI.host.dataset.visible).toBe('false');
      playerUI.destroy();
    });

    it('shows control bar when video starts playing', () => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      const playerUI = new InstaPlayerUI(video);
      expect(playerUI.host.style.display).toBe('none');

      Object.defineProperty(video, 'paused', { value: false, configurable: true });
      video.dispatchEvent(new Event('play'));

      expect(playerUI.host.style.display).toBe('block');
      expect(playerUI.host.dataset.visible).toBe('true');
      playerUI.destroy();
    });

    it('hides control bar when playing video is paused and not hovered', () => {
      Object.defineProperty(video, 'paused', { value: false, configurable: true });
      const playerUI = new InstaPlayerUI(video);
      expect(playerUI.host.style.display).toBe('block');

      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      video.dispatchEvent(new Event('pause'));

      expect(playerUI.host.style.display).toBe('none');
      expect(playerUI.host.dataset.visible).toBe('false');
      playerUI.destroy();
    });

    it('reveals control bar on mouseenter of parent container and hides on mouseleave when paused', () => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      const playerUI = new InstaPlayerUI(video);
      expect(playerUI.host.style.display).toBe('none');

      container.dispatchEvent(new MouseEvent('mouseenter'));
      expect(playerUI.host.style.display).toBe('block');
      expect(playerUI.host.dataset.visible).toBe('true');

      container.dispatchEvent(new MouseEvent('mouseleave'));
      expect(playerUI.host.style.display).toBe('none');
      expect(playerUI.host.dataset.visible).toBe('false');
      playerUI.destroy();
    });

    it('keeps control bar visible when actively scrubbing seek slider even if paused', () => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      const playerUI = new InstaPlayerUI(video);
      expect(playerUI.host.style.display).toBe('none');

      playerUI.elements.seeker.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect(playerUI.host.style.display).toBe('block');
      expect(playerUI.host.dataset.visible).toBe('true');

      playerUI.elements.seeker.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      expect(playerUI.host.style.display).toBe('none');
      playerUI.destroy();
    });

    it('keeps control bar visible when speed menu is open and cleans up document listeners on close/Escape', () => {
      Object.defineProperty(video, 'paused', { value: true, configurable: true });
      const addSpy = vi.spyOn(document, 'addEventListener');
      const removeSpy = vi.spyOn(document, 'removeEventListener');

      const playerUI = new InstaPlayerUI(video);
      expect(addSpy).not.toHaveBeenCalled();
      expect(playerUI.host.style.display).toBe('none');

      playerUI.elements.speedBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(playerUI.elements.speedMenu.classList.contains('open')).toBe(true);
      expect(playerUI.elements.speedBtn.getAttribute('aria-expanded')).toBe('true');
      expect(playerUI.host.style.display).toBe('block');
      expect(addSpy).toHaveBeenCalledTimes(2);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(playerUI.elements.speedMenu.classList.contains('open')).toBe(false);
      expect(playerUI.elements.speedBtn.getAttribute('aria-expanded')).toBe('false');
      expect(playerUI.host.style.display).toBe('none');
      expect(removeSpy).toHaveBeenCalledTimes(2);

      playerUI.elements.speedBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(playerUI.elements.speedMenu.classList.contains('open')).toBe(true);
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(playerUI.elements.speedMenu.classList.contains('open')).toBe(false);
      expect(playerUI.host.style.display).toBe('none');

      addSpy.mockRestore();
      removeSpy.mockRestore();
      playerUI.destroy();
    });
  });
});
