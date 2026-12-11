import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://www.instagram.com/',
});

const KEYS = [
  'window',
  'document',
  'location',
  'navigator',
  'Node',
  'Element',
  'HTMLElement',
  'HTMLVideoElement',
  'Event',
  'CustomEvent',
  'MouseEvent',
  'KeyboardEvent',
  'PointerEvent',
  'TouchEvent',
  'MutationObserver',
  'CSSStyleSheet',
  'getComputedStyle',
  'AbortController',
  'AbortSignal',
];

for (const key of KEYS) {
  if (key in dom.window) {
    globalThis[key] = dom.window[key];
  }
}
