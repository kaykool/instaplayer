const CSS_TEXT = `
  :host { display: none !important; position: absolute !important; bottom: 0 !important; left: 0 !important; right: 0 !important; width: 100% !important; height: 38px !important; z-index: 2147483647 !important; pointer-events: auto !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; user-select: none; }
  :host([data-visible="true"]) { display: block !important; }
  .ip-bar { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px; background: rgba(0, 0, 0, 0.85); border-top: 1px solid rgba(255, 255, 255, 0.12); box-sizing: border-box; color: #ffffff; }
  .ip-btn { background: transparent; border: none; color: #ffffff; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 4px 6px; border-radius: 4px; font-size: 13px; line-height: 1; }
  .ip-btn:hover, .ip-speed-item:hover { background: rgba(255, 255, 255, 0.15); }
  .ip-btn:focus-visible, .ip-seeker:focus-visible, .ip-speed-item:focus-visible { outline: 2px solid #3897f0; outline-offset: 2px; }
  .ip-time { font-size: 12px; font-variant-numeric: tabular-nums; color: rgba(255, 255, 255, 0.9); white-space: nowrap; }
  .ip-seeker-container { flex: 1; display: flex; align-items: center; margin: 0 6px; }
  .ip-seeker { -webkit-appearance: none; appearance: none; width: 100%; height: 8px; background: linear-gradient(to right, #ffffff var(--ip-progress, 0%), rgba(255, 255, 255, 0.3) var(--ip-progress, 0%)); border-radius: 4px; cursor: pointer; }
  .ip-seeker::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #ffffff; cursor: pointer; }
  .ip-seeker::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #ffffff; border: none; cursor: pointer; }
  .ip-speed-wrapper { position: relative; }
  .ip-speed-menu { display: none; position: absolute; bottom: 100%; right: 0; margin-bottom: 6px; background: #121212; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 6px; padding: 4px 0; z-index: 2147483647; min-width: 64px; }
  .ip-speed-menu.open { display: block; }
  .ip-speed-item { display: block; width: 100%; padding: 6px 12px; background: transparent; border: none; color: #ffffff; font-size: 12px; text-align: center; cursor: pointer; }
  .ip-speed-item.active { font-weight: bold; color: #3897f0; }
`;

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3];
const HOST_CSS =
  'position:absolute!important;bottom:0!important;left:0!important;right:0!important;width:100%!important;height:38px!important;z-index:2147483647!important;pointer-events:auto!important;display:none!important;';
const NATIVE_OVERLAY_SELECTOR =
  'div._aav3, [role="slider"], [role="button"].x1i10hfl, [aria-label*="Volume"], [aria-label*="Mute"]';

let sharedSheet = null;
let barTemplate = null;
const styleOverrides = new WeakMap();
const openMenus = new Set();

function getSharedSheet() {
  if (!sharedSheet && typeof CSSStyleSheet !== 'undefined') {
    try {
      sharedSheet = new CSSStyleSheet();
      sharedSheet.replaceSync(CSS_TEXT);
    } catch {
      sharedSheet = null;
    }
  }
  return sharedSheet;
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v);
    }
  }
  if (children) node.append(...children);
  return node;
}

function getBarTemplate() {
  if (barTemplate?.ownerDocument === document) return barTemplate;
  barTemplate = document.createElement('template');
  barTemplate.content.append(
    el('div', { class: 'ip-bar' }, [
      el('button', {
        type: 'button',
        class: 'ip-btn ip-play-btn',
        title: 'Play/Pause',
        'aria-label': 'Play or pause video',
        text: '▶',
      }),
      el('button', {
        type: 'button',
        class: 'ip-btn ip-mute-btn',
        title: 'Mute/Unmute',
        'aria-label': 'Mute or unmute video',
        text: '🔊',
      }),
      el('span', { class: 'ip-time', text: '0:00 / 0:00' }),
      el('div', { class: 'ip-seeker-container' }, [
        el('input', {
          type: 'range',
          class: 'ip-seeker',
          min: '0',
          max: '100',
          value: '0',
          step: '0.1',
          'aria-label': 'Seek progress',
        }),
      ]),
      el('div', { class: 'ip-speed-wrapper' }, [
        el('button', {
          type: 'button',
          class: 'ip-btn ip-speed-btn',
          title: 'Playback Speed',
          'aria-label': 'Select playback speed',
          'aria-haspopup': 'menu',
          'aria-expanded': 'false',
          text: '1x',
        }),
        el(
          'div',
          { class: 'ip-speed-menu', role: 'menu' },
          SPEEDS.map((s) =>
            el('button', {
              type: 'button',
              class: s === 1 ? 'ip-speed-item active' : 'ip-speed-item',
              role: 'menuitem',
              'data-speed': String(s),
              text: `${s}x`,
            }),
          ),
        ),
      ]),
    ]),
  );
  return barTemplate;
}

function acquireStyle(target, prop, value, priority = '') {
  let map = styleOverrides.get(target);
  if (!map) styleOverrides.set(target, (map = new Map()));
  let entry = map.get(prop);
  if (!entry) {
    entry = {
      count: 0,
      value: target.style.getPropertyValue(prop),
      priority: target.style.getPropertyPriority(prop),
    };
    map.set(prop, entry);
  }
  entry.count++;
  target.style.setProperty(prop, value, priority);
  return [target, prop];
}

function releaseStyles(list) {
  for (const [target, prop] of list) {
    const map = styleOverrides.get(target);
    const entry = map?.get(prop);
    if (!entry || --entry.count > 0) continue;
    map.delete(prop);
    if (!map.size) styleOverrides.delete(target);
    if (entry.value) target.style.setProperty(prop, entry.value, entry.priority);
    else target.style.removeProperty(prop);
  }
}

function onDocClick(e) {
  for (const p of [...openMenus]) {
    if (!p.host?.isConnected || !p.host.contains(e.target)) p.setSpeedMenuOpen(false);
  }
}

function onDocKeydown(e) {
  if (e.key !== 'Escape') return;
  for (const p of [...openMenus]) p.setSpeedMenuOpen(false);
}

class InstaPlayerUI {
  constructor(videoElement, customContainer = null) {
    this.video = videoElement;
    this.host = null;
    this.shadow = null;
    this.elements = {};
    this.ownedStyles = [];
    this.parentContainer = null;
    this.ac = null;
    this.seekAc = null;
    this.isUserSeeking = false;
    this.seekCommitted = false;
    this.isHovered = false;
    this.isVisible = null;
    this.isSpeedMenuOpen = false;
    this.lastTimeDisplay = null;
    this.lastPercent = null;
    this.currentActiveRate = null;
    this.targetPlaybackRate =
      typeof videoElement.playbackRate === 'number' && videoElement.playbackRate > 0
        ? videoElement.playbackRate
        : 1;
    this.userExplicitlyUnmuted = true;
    this.unmuteRetries = 0;
    this.isApplyingUnmute = false;

    this.ensureUnmuted();
    if (!this.init(customContainer)) return;
    this.bindEvents();
    this.updateAllStates();
  }

  ensureUnmuted() {
    if (
      !this.userExplicitlyUnmuted ||
      !this.video?.muted ||
      this.isApplyingUnmute ||
      this.unmuteRetries >= 5
    )
      return;
    this.unmuteRetries++;
    this.isApplyingUnmute = true;
    try {
      this.video.muted = false;
    } catch {
      void 0;
    } finally {
      this.isApplyingUnmute = false;
    }
  }

  init(customContainer) {
    const parent = customContainer || this.video?.parentElement;
    if (!parent) return false;
    this.parentContainer = parent;

    const wrapper =
      this.video.closest('div.x5yr21d, [aria-label="Video player"]') || this.video.parentElement;
    const isReel =
      typeof location !== 'undefined' &&
      (location.pathname.includes('/reel') || location.pathname.includes('/reels'));
    if (!isReel && wrapper && wrapper !== parent) {
      this.ownedStyles.push(acquireStyle(wrapper, 'height', 'calc(100% - 38px)', 'important'));
    }

    for (const overlay of parent.querySelectorAll(NATIVE_OVERLAY_SELECTOR)) {
      if (!overlay.classList.contains('instaplayer-host')) {
        this.ownedStyles.push(acquireStyle(overlay, 'pointer-events', 'none', 'important'));
      }
    }

    if (
      getComputedStyle(parent).position === 'static' ||
      styleOverrides.get(parent)?.has('position')
    ) {
      this.ownedStyles.push(acquireStyle(parent, 'position', 'relative'));
    }

    this.host = document.createElement('div');
    this.host.className = 'instaplayer-host';
    this.host.style.cssText = HOST_CSS;
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const sheet = getSharedSheet();
    if (sheet && this.shadow.adoptedStyleSheets) {
      this.shadow.adoptedStyleSheets = [sheet];
    } else {
      const style = document.createElement('style');
      style.textContent = CSS_TEXT;
      this.shadow.appendChild(style);
    }

    const bar = getBarTemplate().content.firstElementChild.cloneNode(true);
    this.shadow.appendChild(bar);
    this.elements = {
      bar,
      playBtn: bar.querySelector('.ip-play-btn'),
      muteBtn: bar.querySelector('.ip-mute-btn'),
      timeLabel: bar.querySelector('.ip-time'),
      seeker: bar.querySelector('.ip-seeker'),
      speedBtn: bar.querySelector('.ip-speed-btn'),
      speedMenu: bar.querySelector('.ip-speed-menu'),
      speedItems: bar.querySelectorAll('.ip-speed-item'),
    };

    parent.appendChild(this.host);
    return true;
  }

  hasValidDuration() {
    const d = this.video?.duration;
    return Number.isFinite(d) && d > 0;
  }

  setSpeedMenuOpen(open) {
    if (this.isSpeedMenuOpen === open) return;
    this.isSpeedMenuOpen = open;
    this.elements.speedMenu?.classList.toggle('open', open);
    this.elements.speedBtn?.setAttribute('aria-expanded', String(open));
    if (open) {
      openMenus.add(this);
      if (openMenus.size === 1) {
        document.addEventListener('click', onDocClick);
        document.addEventListener('keydown', onDocKeydown);
      }
    } else {
      openMenus.delete(this);
      if (openMenus.size === 0) {
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onDocKeydown);
      }
    }
    this.updateVisibility();
  }

  applySeek() {
    if (!this.hasValidDuration()) return;
    this.video.currentTime = (parseFloat(this.elements.seeker.value) / 100) * this.video.duration;
  }

  bindEvents() {
    this.ac = new AbortController();
    const { signal } = this.ac;
    const { bar, seeker } = this.elements;
    const stopOnly = (e) => {
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const stopAndPrevent = (e) => {
      e.preventDefault();
      stopOnly(e);
    };

    for (const evt of ['click', 'contextmenu'])
      this.host.addEventListener(evt, stopAndPrevent, { signal });
    for (const evt of ['mousedown', 'mouseup', 'pointerdown', 'pointerup'])
      this.host.addEventListener(evt, stopOnly, { signal });
    for (const evt of ['touchstart', 'touchend'])
      this.host.addEventListener(evt, stopOnly, { signal, passive: true });

    bar.addEventListener(
      'click',
      (e) => {
        const target = e.target.closest?.(
          '.ip-play-btn, .ip-mute-btn, .ip-speed-btn, .ip-speed-item',
        );
        if (!target) return;
        stopAndPrevent(e);
        if (target.classList.contains('ip-play-btn')) {
          if (this.video.paused) {
            const p = this.video.play();
            if (p && typeof p.then === 'function')
              p.then(() => this.ensureUnmuted()).catch(() => {});
            else this.ensureUnmuted();
          } else {
            this.video.pause();
          }
        } else if (target.classList.contains('ip-mute-btn')) {
          const nextMuted = !(this.video.muted || this.video.volume === 0);
          this.userExplicitlyUnmuted = !nextMuted;
          this.video.muted = nextMuted;
          if (!nextMuted && this.video.volume === 0) this.video.volume = 1;
          this.updateMuteState();
        } else if (target.classList.contains('ip-speed-btn')) {
          this.setSpeedMenuOpen(!this.isSpeedMenuOpen);
        } else {
          const rate = parseFloat(target.dataset.speed);
          if (rate > 0) {
            this.targetPlaybackRate = rate;
            this.video.playbackRate = rate;
            this.setSpeedMenuOpen(false);
            this.updateSpeedState();
          }
        }
      },
      { signal },
    );

    this.parentContainer.addEventListener(
      'mouseenter',
      () => {
        this.isHovered = true;
        this.updateVisibility();
      },
      { signal, passive: true },
    );
    this.parentContainer.addEventListener(
      'mouseleave',
      () => {
        this.isHovered = false;
        this.updateVisibility();
      },
      { signal, passive: true },
    );

    const endSeek = (commit) => {
      if (!this.isUserSeeking) return;
      this.isUserSeeking = false;
      this.seekAc?.abort();
      this.seekAc = null;
      if (commit && !this.seekCommitted) {
        this.seekCommitted = true;
        this.applySeek();
      }
      this.updateTimeState();
      this.updateVisibility();
    };

    const startSeek = () => {
      if (this.isUserSeeking) return;
      this.isUserSeeking = true;
      this.seekCommitted = false;
      this.seekAc?.abort();
      this.seekAc = new AbortController();
      const winSig = this.seekAc.signal;
      for (const evt of ['pointerup', 'mouseup', 'touchend'])
        window.addEventListener(evt, () => endSeek(true), { signal: winSig });
      for (const evt of ['pointercancel', 'touchcancel'])
        window.addEventListener(evt, () => endSeek(false), { signal: winSig });
      this.updateVisibility();
    };

    for (const evt of ['pointerdown', 'mousedown', 'touchstart'])
      seeker.addEventListener(evt, startSeek, { signal, passive: true });
    for (const evt of ['pointerup', 'mouseup', 'touchend'])
      seeker.addEventListener(evt, () => endSeek(true), { signal });
    for (const evt of ['pointercancel', 'touchcancel'])
      seeker.addEventListener(evt, () => endSeek(false), { signal });

    seeker.addEventListener(
      'input',
      () => {
        if (!this.hasValidDuration()) return;
        const pct = parseFloat(seeker.value);
        const targetTime = (pct / 100) * this.video.duration;
        this.lastPercent = pct;
        seeker.style.setProperty('--ip-progress', `${pct}%`);
        this.lastTimeDisplay = `${formatTime(targetTime)} / ${formatTime(this.video.duration)}`;
        this.elements.timeLabel.textContent = this.lastTimeDisplay;
      },
      { signal },
    );

    seeker.addEventListener(
      'change',
      () => {
        if (this.seekCommitted) {
          this.seekCommitted = false;
          return;
        }
        this.isUserSeeking = false;
        this.seekAc?.abort();
        this.seekAc = null;
        this.applySeek();
        this.updateTimeState();
        this.updateVisibility();
      },
      { signal },
    );

    this.video.addEventListener(
      'play',
      () => {
        this.unmuteRetries = 0;
        this.updatePlayState();
        this.updateVisibility();
        this.ensureUnmuted();
        if (this.targetPlaybackRate && this.video.playbackRate !== this.targetPlaybackRate) {
          try {
            this.video.playbackRate = this.targetPlaybackRate;
          } catch {
            void 0;
          }
        }
      },
      { signal },
    );

    const onPause = () => {
      this.updatePlayState();
      this.updateVisibility();
    };
    this.video.addEventListener('pause', onPause, { signal });
    this.video.addEventListener('ended', onPause, { signal });
    this.video.addEventListener(
      'volumechange',
      () => {
        this.ensureUnmuted();
        this.updateMuteState();
      },
      { signal },
    );

    const onTime = () => this.updateTimeState();
    for (const evt of ['timeupdate', 'durationchange', 'loadedmetadata'])
      this.video.addEventListener(evt, onTime, { signal });
    this.video.addEventListener('ratechange', () => this.updateSpeedState(), { signal });
  }

  updatePlayState() {
    if (this.elements.playBtn) this.elements.playBtn.textContent = this.video.paused ? '▶' : '❚❚';
  }

  updateMuteState() {
    if (this.elements.muteBtn) {
      this.elements.muteBtn.textContent = this.video.muted || this.video.volume === 0 ? '🔇' : '🔊';
    }
  }

  updateTimeState() {
    if (!this.elements.timeLabel) return;
    const valid = this.hasValidDuration();
    if (!this.isUserSeeking) {
      const pct = valid
        ? Math.min(
            100,
            Math.max(0, Math.round((this.video.currentTime / this.video.duration) * 1000) / 10),
          )
        : 0;
      if (pct !== this.lastPercent) {
        this.lastPercent = pct;
        this.elements.seeker.value = String(pct);
        this.elements.seeker.style.setProperty('--ip-progress', `${pct}%`);
      }
    }
    const display = `${formatTime(this.video.currentTime)} / ${formatTime(valid ? this.video.duration : 0)}`;
    if (display !== this.lastTimeDisplay) {
      this.lastTimeDisplay = display;
      this.elements.timeLabel.textContent = display;
    }
  }

  updateSpeedState() {
    if (!this.elements.speedBtn) return;
    const r = this.video.playbackRate;
    const rate = typeof r === 'number' && r > 0 ? r : this.targetPlaybackRate || 1;
    if (this.currentActiveRate === rate) return;
    this.currentActiveRate = rate;
    this.elements.speedBtn.textContent = `${rate}x`;
    this.elements.speedItems?.forEach((item) =>
      item.classList.toggle('active', parseFloat(item.dataset.speed) === rate),
    );
  }

  updateVisibility() {
    if (!this.host) return;
    const show = Boolean(
      (this.video && !this.video.paused) ||
      this.isHovered ||
      this.isUserSeeking ||
      this.isSpeedMenuOpen,
    );
    if (this.isVisible === show) return;
    this.isVisible = show;
    this.host.style.setProperty('display', show ? 'block' : 'none', 'important');
    this.host.dataset.visible = String(show);
  }

  updateAllStates() {
    this.updatePlayState();
    this.updateMuteState();
    this.updateTimeState();
    this.updateSpeedState();
    this.updateVisibility();
  }

  destroy() {
    if (!this.host) return;
    this.setSpeedMenuOpen(false);
    this.seekAc?.abort();
    this.ac?.abort();
    releaseStyles(this.ownedStyles);
    this.ownedStyles = [];
    this.host.remove();
    if (this.video?.dataset?.instaplayerAttached) delete this.video.dataset.instaplayerAttached;
    this.host = null;
    this.shadow = null;
    this.parentContainer = null;
    this.ac = null;
    this.seekAc = null;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = InstaPlayerUI;
}
