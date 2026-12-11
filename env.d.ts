declare function formatTime(seconds: any): string;
declare function debounce(
  fn: (...args: any[]) => any,
  wait: number
): ((...args: any[]) => void) & { cancel?: () => void };
interface InstaPlayerUI {
  host: HTMLElement | null;
  shadow: ShadowRoot | null;
  elements: Record<string, any>;
  parentContainer: HTMLElement | null;
  isUserSeeking: boolean;
  isHovered: boolean;
  userExplicitlyUnmuted: boolean;
  ensureUnmuted(): void;
  updateTimeState(): void;
  updateVisibility(): void;
  destroy(): void;
}
declare var InstaPlayerUI: {
  new (videoElement: HTMLVideoElement, customContainer?: HTMLElement | null): InstaPlayerUI;
};
declare var module: { exports: any } | undefined;
declare var Bun: {
  deflateSync(data: Uint8Array, opts?: { level?: number }): Uint8Array;
  hash: { crc32(data: Uint8Array): number };
  write(dest: string, data: Uint8Array | string): Promise<number>;
};
declare var Buffer: any;
declare var process: { cwd(): string; env: Record<string, string | undefined>; exit(code?: number): never };

declare module 'bun:test' {
  export const describe: any;
  export const it: any;
  export const expect: any;
  export const beforeEach: any;
  export const afterEach: any;
  export const vi: any;
}
declare module 'node:fs' {
  export function readFileSync(path: string, encoding?: any): any;
  export function readdirSync(path: string): string[];
}
declare module 'node:module' {
  export function createRequire(url: string): (id: string) => any;
}
declare module 'node:path' {
  export function resolve(...paths: string[]): string;
}
declare module 'jsdom' {
  export class JSDOM {
    constructor(html?: string, options?: any);
    window: any;
  }
}
