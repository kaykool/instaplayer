import { describe, it, expect, afterEach } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatTime, debounce } from '../../src/utils.js';
import InstaPlayerUI from '../../src/player.js';

globalThis.formatTime = formatTime;
globalThis.debounce = debounce;
globalThis.InstaPlayerUI = InstaPlayerUI;

import { scanDOM, startObserver } from '../../src/content.js';

describe('Resource Difference & Overhead Guardrails', () => {
  const playerCode = readFileSync(resolve(process.cwd(), 'src/player.js'), 'utf-8');
  const cssMatch = playerCode.match(/const CSS_TEXT = `([\s\S]*?)`;/);
  const cssText = cssMatch ? cssMatch[1] : '';
  let stopObserver;

  afterEach(() => {
    stopObserver?.();
    stopObserver = null;
    document.body.innerHTML = '';
  });

  it('verifies 0 expensive CSS rules and zero innerHTML usage', () => {
    expect((cssText.match(/box-shadow/g) || []).length).toBe(0);
    expect((cssText.match(/transition/g) || []).length).toBe(0);
    expect((cssText.match(/transform/g) || []).length).toBe(0);
    expect(playerCode).not.toContain('innerHTML');
  });

  it('verifies host default state is display: none for dormant/paused videos', () => {
    expect(cssText).toMatch(/:host\s*{\s*display:\s*none\s*!important/);
    expect(cssText).toMatch(/:host\(\[data-visible="true"\]\)\s*{\s*display:\s*block\s*!important/);
  });

  it('mounts 0 hosts for 50 dormant feed videos and 1 host when 1 video plays (98%+ reduction)', () => {
    const videos = [];
    for (let i = 0; i < 50; i++) {
      const card = document.createElement('div');
      card.className = '_aaqg';
      const v = document.createElement('video');
      Object.defineProperty(v, 'paused', { value: true, configurable: true });
      card.appendChild(v);
      document.body.appendChild(card);
      videos.push(v);
    }

    stopObserver = startObserver(document.body);
    scanDOM(document.body);
    expect(document.querySelectorAll('.instaplayer-host').length).toBe(0);

    Object.defineProperty(videos[0], 'paused', { value: false, configurable: true });
    videos[0].dispatchEvent(new Event('play', { bubbles: true }));
    expect(document.querySelectorAll('.instaplayer-host').length).toBe(1);
  });
});
