import { describe, it, expect, vi } from 'bun:test';
import { formatTime, debounce } from '../../src/utils.js';

describe('src/utils.js', () => {
  describe('formatTime', () => {
    it('formats seconds to M:SS correctly', () => {
      expect(formatTime(0)).toBe('0:00');
      expect(formatTime(35)).toBe('0:35');
      expect(formatTime(65)).toBe('1:05');
      expect(formatTime(600)).toBe('10:00');
    });

    it.each([-10, NaN, Infinity, -Infinity, null, undefined, '', true])(
      'returns 0:00 for invalid input %p',
      (input) => {
        expect(formatTime(input)).toBe('0:00');
      },
    );
  });

  describe('debounce', () => {
    it('debounces function execution and supports cancel()', () => {
      vi.useFakeTimers();
      const callback = vi.fn();
      const debouncedFn = debounce(callback, 100);

      debouncedFn('a');
      debouncedFn('b');
      debouncedFn('c');

      expect(callback).not.toHaveBeenCalled();

      vi.advanceTimersByTime(100);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith('c');

      debouncedFn('d');
      debouncedFn.cancel();
      vi.advanceTimersByTime(100);
      expect(callback).toHaveBeenCalledTimes(1);

      vi.useRealTimers();
    });
  });
});
