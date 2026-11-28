import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFullscreen } from './use-fullscreen';

afterEach(() => {
  vi.restoreAllMocks(); document.body.replaceChildren();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
});

function setup() {
  const card = document.createElement('section');
  const button = document.createElement('button');
  card.append(button); document.body.append(card);
  let fullscreenElement: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenElement });
  const enter = vi.fn<() => Promise<void>>(async () => undefined);
  const exit = vi.fn<() => Promise<void>>(async () => undefined);
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: enter });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
  const elementRef = { current: card as HTMLElement | null };
  const buttonRef = { current: button };
  const view = renderHook(() => useFullscreen(elementRef, buttonRef));
  function change(element: Element | null) {
    act(() => { fullscreenElement = element; document.dispatchEvent(new Event('fullscreenchange')); });
  }
  return { ...view, card, button, elementRef, enter, exit, change };
}

describe('whole-card fullscreen ownership', () => {
  it('uses native confirmation and restores action focus after browser-native exit', async () => {
    const h = setup();
    await act(async () => h.result.current.toggle());
    expect(h.enter.mock.instances[0]).toBe(h.card);
    expect(h.result.current.active).toBe(false);
    h.change(h.card); expect(h.result.current.active).toBe(true);
    h.change(null); expect(h.result.current.active).toBe(false);
    expect(h.button).toHaveFocus(); h.unmount();
  });

  it('reports rejected requests without fabricating fullscreen state', async () => {
    const h = setup(); h.enter.mockRejectedValue(new Error('Denied'));
    await act(async () => h.result.current.toggle());
    expect(h.result.current.error).toBe('Fullscreen is unavailable in this view.');
    expect(h.result.current.active).toBe(false); h.unmount();
  });

  it('exits its owned card on teardown even after React clears the DOM ref', () => {
    const h = setup(); h.change(h.card); h.elementRef.current = null; h.unmount();
    expect(h.exit).toHaveBeenCalledOnce();
  });

  it('releases a request that resolves after unmount', async () => {
    const h = setup(); let finish!: () => void;
    h.enter.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    let pending!: Promise<void>;
    act(() => { pending = h.result.current.toggle(); });
    h.unmount(); h.change(h.card);
    await act(async () => { finish(); await pending; });
    expect(h.exit).toHaveBeenCalledOnce();
  });
});
