import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from '@mui/material';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppearanceProvider } from './appearance-provider';
import { usePreferences } from './preferences';

const storageKey = 'bms:appearance';

function Controls() {
  const { preferences, updatePreferences } = usePreferences();
  return (
    <>
      <button onClick={() => updatePreferences({ mode: preferences.mode === 'light' ? 'dark' : 'light' })}>
        {preferences.themeId} {preferences.mode}
      </button>
      <button onClick={() => updatePreferences({ themeId: 'appTheme' })}>
        switch-theme
      </button>
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'startViewTransition');
  Reflect.deleteProperty(window, 'matchMedia');
  localStorage.clear();
});

describe('appearance preferences', () => {
  it('updates the palette selector without rerendering theme consumers, including portals', async () => {
    localStorage.setItem(storageKey, JSON.stringify({ themeId: 'cyberpunk', mode: 'dark' }));
    const renderConsumer = vi.fn();

    function ThemedPortal() {
      const theme = useTheme();
      renderConsumer(theme);
      return createPortal(<div role='status'>Portal content</div>, document.body);
    }

    render(
      <AppearanceProvider>
        <Controls />
        <ThemedPortal />
      </AppearanceProvider>,
    );

    expect(screen.getByRole('status').closest('[data-bms-mode]')).toHaveAttribute('data-bms-mode', 'dark');
    await userEvent.click(screen.getByRole('button', { name: 'cyberpunk dark' }));
    expect(screen.getByRole('button', { name: 'cyberpunk light' })).toBeInTheDocument();
    expect(document.body).toHaveAttribute('data-bms-mode', 'light');
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toEqual({ themeId: 'cyberpunk', mode: 'light' });
    expect(renderConsumer).toHaveBeenCalledTimes(1);

    const next = JSON.stringify({ themeId: 'cyberpunk', mode: 'dark' });
    act(() => {
      localStorage.setItem(storageKey, next);
      window.dispatchEvent(new StorageEvent('storage', { key: storageKey, newValue: next }));
    });
    expect(screen.getByRole('button', { name: 'cyberpunk dark' })).toBeInTheDocument();
    expect(document.body).toHaveAttribute('data-bms-mode', 'dark');
    expect(renderConsumer).toHaveBeenCalledTimes(1);
  });

  it('applies a temporary 0.3s fallback transition attribute and cleans it up when View Transitions API is unavailable', () => {
    vi.useFakeTimers();
    localStorage.setItem(storageKey, JSON.stringify({ themeId: 'ember', mode: 'light' }));

    render(
      <AppearanceProvider>
        <Controls />
      </AppearanceProvider>,
    );

    expect(document.body).not.toHaveAttribute('data-bms-mode-transitioning');

    fireEvent.click(screen.getByRole('button', { name: 'ember light' }));
    expect(document.body).toHaveAttribute('data-bms-mode', 'dark');
    expect(document.body).toHaveAttribute('data-bms-mode-transitioning');

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(document.body).toHaveAttribute('data-bms-mode-transitioning');

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(document.body).not.toHaveAttribute('data-bms-mode-transitioning');
  });

  it('uses View Transitions API for dark/light mode changes without rerendering theme consumers', async () => {
    localStorage.setItem(storageKey, JSON.stringify({ themeId: 'ember', mode: 'light' }));
    const renderConsumer = vi.fn();
    let resolveFinished!: () => void;
    const finished = new Promise<void>((resolve) => {
      resolveFinished = resolve;
    });
    const skipTransition = vi.fn();
    const startViewTransition = vi.fn((callback: () => void) => {
      callback();
      return {
        finished,
        ready: Promise.resolve(),
        updateCallbackDone: Promise.resolve(),
        skipTransition,
      } as unknown as ViewTransition;
    });
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startViewTransition,
    });

    function Consumer() {
      const theme = useTheme();
      renderConsumer(theme);
      return null;
    }

    render(
      <AppearanceProvider>
        <Controls />
        <Consumer />
      </AppearanceProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'ember light' }));
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(document.body).toHaveAttribute('data-bms-mode', 'dark');
    expect(document.body).toHaveAttribute('data-bms-mode-switching');
    expect(document.body).not.toHaveAttribute('data-bms-mode-transitioning');
    expect(renderConsumer).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFinished();
      await finished;
    });
    expect(document.body).not.toHaveAttribute('data-bms-mode-switching');
  });

  it('does not trigger mode transition animations when only changing theme preset or when reduced motion is enabled', async () => {
    localStorage.setItem(storageKey, JSON.stringify({ themeId: 'ember', mode: 'light' }));
    const startViewTransition = vi.fn();
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: startViewTransition,
    });

    render(
      <AppearanceProvider>
        <Controls />
      </AppearanceProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'switch-theme' }));
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(document.body).not.toHaveAttribute('data-bms-mode-transitioning');

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
    await userEvent.click(screen.getByRole('button', { name: 'appTheme light' }));
    expect(document.body).toHaveAttribute('data-bms-mode', 'dark');
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(document.body).not.toHaveAttribute('data-bms-mode-transitioning');
  });
});
