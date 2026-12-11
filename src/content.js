(function () {
  'use strict';

  const activePlayers = new WeakMap();
  const activeHosts = new WeakSet();
  const hostToVideo = new WeakMap();
  const pendingWatchers = new WeakMap();
  let activeCount = 0;
  let pendingCount = 0;

  const OVERLAY_HINT_SELECTOR =
    'a[href*="/reel/"], a[href*="/reels/"], button, [role="button"], [aria-label*="Audio"], [aria-label*="Volume"], [aria-label*="Mute"], [aria-label*="Like"]';

  function findVideoContainer(video) {
    if (!video) return null;
    const instanceKeyBox = video.closest('div[data-instancekey]');
    if (instanceKeyBox) return instanceKeyBox;
    const knownClassContainer = video.closest('div._aaqg, div._aabw, div._abm0, div._aakw');
    if (knownClassContainer) return knownClassContainer;

    let current = video.parentElement;
    let best = current;
    const win = video.ownerDocument?.defaultView;

    while (
      current &&
      current !== current.ownerDocument.body &&
      current.nodeName !== 'MAIN' &&
      current.nodeName !== 'ARTICLE' &&
      !current.matches?.('div[role="dialog"]')
    ) {
      if (current.getElementsByTagName('video').length > 1) break;
      if (current !== video.parentElement && current.querySelector(OVERLAY_HINT_SELECTOR)) {
        best = current;
        break;
      }
      const inlinePos = current.style?.position;
      if (inlinePos === 'relative' || inlinePos === 'absolute') {
        best = current;
      } else if (win) {
        try {
          const pos = win.getComputedStyle(current).position;
          if (pos === 'relative' || pos === 'absolute') best = current;
        } catch {
          void 0;
        }
      }
      current = current.parentElement;
    }

    return best || video.parentElement;
  }

  function removeStaleHosts(container) {
    for (const child of Array.from(container.children)) {
      if (child.classList?.contains('instaplayer-host') && !activeHosts.has(child)) {
        child.remove();
      }
    }
  }

  function unwatchVideo(video) {
    const entry = pendingWatchers.get(video);
    if (!entry) return;
    entry.ac.abort();
    pendingWatchers.delete(video);
    if (pendingCount > 0) pendingCount--;
  }

  function teardownVideo(video) {
    unwatchVideo(video);
    const player = activePlayers.get(video);
    if (player) {
      if (player.host) {
        activeHosts.delete(player.host);
        hostToVideo.delete(player.host);
      }
      activePlayers.delete(video);
      if (activeCount > 0) activeCount--;
      player.destroy();
    }
    if (video?.dataset?.instaplayerAttached) delete video.dataset.instaplayerAttached;
  }

  function processVideoNode(video) {
    if (!video) return null;

    const existing = activePlayers.get(video);
    if (existing && existing.host?.isConnected && existing.parentContainer?.contains(video)) {
      return existing;
    }

    const container = findVideoContainer(video);
    if (!container) return null;

    if (existing) teardownVideo(video);
    else unwatchVideo(video);

    removeStaleHosts(container);
    video.dataset.instaplayerAttached = 'true';
    const playerUI = new InstaPlayerUI(video, container);

    if (playerUI.host) {
      activePlayers.set(video, playerUI);
      activeHosts.add(playerUI.host);
      hostToVideo.set(playerUI.host, video);
      activeCount++;
      return playerUI;
    }

    delete video.dataset.instaplayerAttached;
    return null;
  }

  function watchVideo(video) {
    if (!video) return;

    const existing = activePlayers.get(video);
    if (existing) {
      if (existing.host?.isConnected && existing.parentContainer?.contains(video)) return;
      processVideoNode(video);
      return;
    }

    if (!video.paused && !video.ended) {
      processVideoNode(video);
      return;
    }

    const watched = pendingWatchers.get(video);
    if (watched) {
      if (watched.container.isConnected && watched.container.contains(video)) return;
      unwatchVideo(video);
    }

    const container = findVideoContainer(video);
    if (!container) return;

    const ac = new AbortController();
    pendingWatchers.set(video, { container, ac });
    pendingCount++;

    container.addEventListener(
      'mouseenter',
      () => {
        const player = processVideoNode(video);
        if (player) {
          player.isHovered = true;
          player.updateVisibility();
        }
      },
      { signal: ac.signal, passive: true },
    );

    video.addEventListener('play', () => processVideoNode(video), {
      signal: ac.signal,
      once: true,
    });
  }

  function handleRemovedNodes(nodes) {
    if (activeCount === 0 && pendingCount === 0) return;
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      if (node.classList?.contains('instaplayer-host')) {
        const owner = hostToVideo.get(node);
        if (owner?.isConnected && activePlayers.get(owner)?.host === node) processVideoNode(owner);
        continue;
      }
      if (node.nodeName !== 'VIDEO' && !node.firstElementChild) continue;
      const videos = node.nodeName === 'VIDEO' ? [node] : node.getElementsByTagName('video');
      for (const video of Array.from(videos)) {
        if (!video.isConnected) teardownVideo(video);
      }
    }
  }

  function scanDOM(root) {
    const target = root || document;
    if (!target?.getElementsByTagName) return;
    for (const video of Array.from(target.getElementsByTagName('video'))) watchVideo(video);
  }

  function startObserver(root = document.body) {
    const doc = root?.ownerDocument || document;
    const queue = new Set();
    const flush = () => {
      const batch = Array.from(queue);
      queue.clear();
      for (const video of batch) {
        if (video.isConnected) watchVideo(video);
      }
    };
    const scheduleFlush = typeof debounce === 'function' ? debounce(flush, 50) : flush;
    const ac = new AbortController();

    doc.addEventListener(
      'play',
      (e) => {
        if (e.target instanceof HTMLVideoElement) processVideoNode(e.target);
      },
      { capture: true, signal: ac.signal },
    );

    let observer = null;
    if (typeof MutationObserver !== 'undefined' && root) {
      observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          if (mutation.removedNodes?.length) handleRemovedNodes(mutation.removedNodes);
          if (!mutation.addedNodes?.length) continue;
          for (const node of mutation.addedNodes) {
            if (!(node instanceof Element)) continue;
            if (node.nodeName === 'VIDEO') queue.add(node);
            else if (node.firstElementChild) {
              for (const v of node.getElementsByTagName('video')) queue.add(v);
            }
          }
        }
        if (queue.size) scheduleFlush();
      });
      observer.observe(root, { childList: true, subtree: true });
    }

    scanDOM(root || doc);
    return () => {
      observer?.disconnect();
      ac.abort();
      if ('cancel' in scheduleFlush) scheduleFlush.cancel?.();
      queue.clear();
    };
  }

  if (typeof module === 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', () => startObserver(document.body));
    else startObserver(document.body);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      findVideoContainer,
      processVideoNode,
      watchVideo,
      handleRemovedNodes,
      scanDOM,
      startObserver,
    };
  }
})();
