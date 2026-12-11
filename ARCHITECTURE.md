# ReelBar (InstaPlayer) - Technical Architecture Document

## 1. Architectural Overview

**ReelBar** (repo: `instaplayer`) is designed as a zero-dependency, ultra-lightweight Chrome Extension (Manifest V3) that injects a bare-minimum, high-contrast media control overlay into Instagram's web interface.

Because Instagram is a Single Page Application (SPA) built with React that frequently mounts and unmounts video elements during user navigation and infinite scrolling, ReelBar relies on a targeted DOM observation pattern combined with lazy Shadow DOM mounting.

```
+-----------------------------------------------------------------------------------+
| CHROME EXTENSION RUNTIME                                                          |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | CONTENT SCRIPT (src/content.js)                                             |  |
|  |                                                                             |  |
|  |  +---------------------+        +----------------------------------------+  |  |
|  |  | MutationObserver    | ------> | Lazy Watcher & Container Resolver     |  |  |
|  |  | + capture play      |        | (mounts on play / container hover)     |  |  |
|  |  +---------------------+        +----------------------------------------+  |  |
|  |                                                     |                       |  |
|  |                                                     v                       |  |
|  |                                 +----------------------------------------+  |  |
|  |                                 | Shadow DOM Controller (src/player.js)  |  |  |
|  |                                 +----------------------------------------+  |  |
|  +-----------------------------------------------------|-----------------------+  |
+--------------------------------------------------------|--------------------------+
                                                         | Attaches Shadow Root on play/hover
                                                         v
+-----------------------------------------------------------------------------------+
| INSTAGRAM DOM                                                                     |
|                                                                                   |
|  +-----------------------------------------------------------------------------+  |
|  | Video Container (div[data-instancekey] / fallback structural ancestor)      |  |
|  |                                                                             |  |
|  |   +--------------------------+   +---------------------------------------+  |  |
|  |   | Native <video> Element   |   | ReelBar Host Container                |  |  |
|  |   +--------------------------+   | (.instaplayer-host)                   |  |  |
|  |                                  |   +-------------------------------+   |  |
|  |                                  |   | #shadow-root (Open)           |   |  |
|  |                                  |   |   ├── adoptedStyleSheets      |   |  |
|  |                                  |   |   └── <div class="ip-bar">    |   |  |
|  |                                  |   +-------------------------------+   |  |
|  |                                  +---------------------------------------+  |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Component Breakdown

### 2.1 Content Script Injection (`src/content.js`)
* **Role**: Main extension entry point running within Instagram's isolated world (`ISOLATED`).
* **Responsibilities**:
  1. Instantiates a targeted `MutationObserver` on `document.body` that queues only added `<video>` branches and cleans up disconnected `<video>` / recycled `.instaplayer-host` nodes.
  2. Uses an O(1) `WeakMap` fast-path for already-attached videos before resolving containers.
  3. Lazily watches paused videos with lightweight `mouseenter` + capture-phase `play` triggers, deferring Shadow DOM creation until a video is played or hovered.
  4. Prunes stale `.instaplayer-host` nodes left behind by script re-injection before mounting.

### 2.2 Shadow DOM Controller (`src/player.js`)
* **Role**: Constructs and manages the bare-minimum UI control bar.
* **Responsibilities**:
  1. Creates an isolated `ShadowRoot` (`attachShadow({ mode: 'open' })`) styled by a single shared Constructable `CSSStyleSheet` (falling back to `<style>` when unavailable).
  2. Clones a DOM `<template>` built purely with `document.createElement` and `textContent` (zero `innerHTML`).
  3. Directs bidirectional event synchronization between HTML5 `<video>` properties and Shadow DOM controls using a single `AbortController`, delegated bar click handling, and pointer-safe seek capture (`window` release listeners active only while scrubbing).
  4. Manages refcounted light-DOM style overrides (`WeakMap`) so shared containers/overlays restore cleanly regardless of teardown order.

### 2.3 Style Encapsulation (`CSS_TEXT` in `src/player.js`)
* **Role**: Complete CSS stylesheet shared across Shadow Roots.
* **Key Visual Design System**:
  * Background: Flat dark backdrop `rgba(0, 0, 0, 0.85)` or `#121212` for high readability.
  * Border Top: `1px solid rgba(255, 255, 255, 0.12)`.
  * Controls: High contrast white icons, monospaced tabular time text, and `--ip-progress` linear-gradient seek fill without heavy effects or GPU filters.

---

## 3. Data & Event Flow

### 3.1 Initialization Sequence

```mermaid
sequenceDiagram
    autonumber
    participant SPA as Instagram SPA
    participant MO as MutationObserver
    participant CS as Content Script
    participant SD as Shadow DOM UI
    participant V as HTML5 Video Element

    SPA->>MO: Appends video container / post to DOM
    MO->>CS: Queues added <video> elements
    alt Video is paused
        CS->>V: Attach lazy hover/play trigger (0 Shadow DOM nodes)
    end
    V->>CS: User hovers container or video fires play
    CS->>SD: Instantiates InstaPlayerUI ShadowRoot inside container
    SD->>V: Binds HTML5 media listeners with AbortSignal
    SD->>SD: Renders cached <template> clone & syncs state
```

### 3.2 Bidirectional Media Event Matrix

| User Trigger | Shadow DOM UI Handler | Target `<video>` Action | Event Listener Callback |
|---|---|---|---|
| Click Play/Pause Button | Delegated `.ip-play-btn` click | `video.paused ? video.play() : video.pause()` | `play` / `pause` / `ended` updates UI icon |
| Click Mute Button | Delegated `.ip-mute-btn` click | Toggles `video.muted` (restores `volume = 1` if `0`) | `volumechange` updates UI Mute icon |
| Drag / Adjust Seek Bar | `input` / `pointerup` / `change` | `video.currentTime = (val / 100) * video.duration` | `timeupdate` / `durationchange` / `loadedmetadata` updates `--ip-progress` & time |
| Click Speed Preset | Delegated `.ip-speed-item` click | `video.playbackRate = rate` | `ratechange` updates button text to `rate + 'x'` |

---

## 4. Performance & Memory Safety

1. **Lazy Shadow DOM Mounting**: Dormant paused feed videos incur zero Shadow DOM nodes or media listeners until played or hovered.
2. **Active-Only Global Listeners**: Shared `document` `click` / `keydown` (`Escape`) listeners are attached only while a speed menu is open; `window` seek release listeners are attached only during an active scrub.
3. **WeakMap Instance & Style Tracking**: Uses `WeakMap` for active players, pending watchers, and refcounted light-DOM style overrides so unmounted nodes collect automatically and teardown leaves zero leaked inline styles.
4. **Zero GPU Filter Overhead**: Eliminates `box-shadow`, `transition`, `transform`, and `backdrop-filter`.
5. **Toolchain**: Built and tested natively on **Bun** (`bun test` + JSDOM preload, `bun check`, `bun fmt --check`, and `bun scripts/package.mjs`).
