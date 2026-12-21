import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { useLocalStorage } from '../hooks/use-local-storage';
import { useLanguage } from '../i18n';
import { colorSchemeSelector, createAppTheme } from './create-app-theme';
import { defaultPreferences, PreferencesContext } from './preferences';
import type { Preferences } from './preferences';
import type { ThemeId } from './presets';

const MODE_SWITCHING_ATTR = 'data-bms-mode-switching';
const MODE_TRANSITIONING_ATTR = 'data-bms-mode-transitioning';
/** Matches the 0.3s transition duration in index.css with a 1-frame cleanup buffer. */
const FALLBACK_TRANSITION_MS = 320;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function shouldAnimateModeSwitch(): boolean {
  return document.visibilityState !== 'hidden' && !prefersReducedMotion();
}

const AppThemeProvider = memo(function AppThemeProvider({ themeId, children }: { themeId: ThemeId; children: ReactNode }) {
  const [locale] = useLanguage();
  const theme = useMemo(() => createAppTheme(themeId, locale), [themeId, locale]);
  return (
    <ThemeProvider theme={theme} defaultMode='light' noSsr storageManager={null} colorSchemeNode={null}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
});

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useLocalStorage('bms:appearance', defaultPreferences);
  const { mode, themeId } = preferences;
  const currentModeRef = useRef(mode);
  const previousModeRef = useRef(mode);
  const handledByViewTransitionRef = useRef(false);
  const transitionSeqRef = useRef(0);
  const activeTransitionRef = useRef<ViewTransition | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const suppressFramesRef = useRef<{ first?: number; second?: number }>({});

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const clearSuppressFrames = useCallback(() => {
    const frames = suppressFramesRef.current;
    if (frames.first !== undefined) cancelAnimationFrame(frames.first);
    if (frames.second !== undefined) cancelAnimationFrame(frames.second);
    suppressFramesRef.current = {};
  }, []);

  const runViewTransition = useCallback(
    (applyDomChange: () => void) => {
      const body = document.body;
      const seq = ++transitionSeqRef.current;
      clearFallbackTimer();
      clearSuppressFrames();
      body.removeAttribute(MODE_TRANSITIONING_ATTR);
      activeTransitionRef.current?.skipTransition();

      const transition = document.startViewTransition(() => {
        // Suppress per-element MUI transitions so the captured new snapshot
        // reflects the final palette immediately before the 0.3s GPU cross-fade.
        body.setAttribute(MODE_SWITCHING_ATTR, '');
        handledByViewTransitionRef.current = true;
        try {
          applyDomChange();
        } finally {
          handledByViewTransitionRef.current = false;
        }
      });
      activeTransitionRef.current = transition;

      void transition.finished
        .catch(() => {})
        .finally(() => {
          if (transitionSeqRef.current !== seq) return;
          activeTransitionRef.current = null;
          body.removeAttribute(MODE_SWITCHING_ATTR);
        });
    },
    [clearFallbackTimer, clearSuppressFrames],
  );

  const updatePreferences = useCallback(
    (patch: Partial<Preferences>) => {
      const modeChanged = patch.mode !== undefined && patch.mode !== currentModeRef.current;
      if (modeChanged && shouldAnimateModeSwitch() && typeof document.startViewTransition === 'function') {
        runViewTransition(() => {
          flushSync(() => {
            setPreferences((value) => ({ ...value, ...patch }));
          });
        });
        return;
      }
      setPreferences((value) => ({ ...value, ...patch }));
    },
    [runViewTransition, setPreferences],
  );

  const value = useMemo(() => ({ preferences, updatePreferences }), [preferences, updatePreferences]);

  useLayoutEffect(() => {
    const body = document.body;
    currentModeRef.current = mode;
    const switching = previousModeRef.current !== mode;
    previousModeRef.current = mode;

    if (!switching) {
      // Portals inherit the same palette from body, including menus and dialogs.
      body.setAttribute(colorSchemeSelector, mode);
      return;
    }

    if (handledByViewTransitionRef.current) {
      body.setAttribute(colorSchemeSelector, mode);
      return;
    }

    if (shouldAnimateModeSwitch()) {
      if (typeof document.startViewTransition === 'function') {
        // Cross-tab storage sync path in browsers supporting View Transitions.
        runViewTransition(() => {
          body.setAttribute(colorSchemeSelector, mode);
        });
        return;
      }

      // Scoped 0.3s CSS color transition fallback for browsers without View Transitions API.
      const seq = ++transitionSeqRef.current;
      clearFallbackTimer();
      clearSuppressFrames();
      body.removeAttribute(MODE_SWITCHING_ATTR);
      body.setAttribute(MODE_TRANSITIONING_ATTR, '');
      body.setAttribute(colorSchemeSelector, mode);
      fallbackTimerRef.current = window.setTimeout(() => {
        if (transitionSeqRef.current !== seq) return;
        fallbackTimerRef.current = null;
        body.removeAttribute(MODE_TRANSITIONING_ATTR);
      }, FALLBACK_TRANSITION_MS);
      return;
    }

    // Reduced motion or background tab: snap directly without partial MUI transitions.
    clearFallbackTimer();
    clearSuppressFrames();
    body.removeAttribute(MODE_TRANSITIONING_ATTR);
    body.setAttribute(MODE_SWITCHING_ATTR, '');
    body.setAttribute(colorSchemeSelector, mode);
    suppressFramesRef.current.first = requestAnimationFrame(() => {
      suppressFramesRef.current.second = requestAnimationFrame(() => {
        suppressFramesRef.current = {};
        body.removeAttribute(MODE_SWITCHING_ATTR);
      });
    });
  }, [mode, clearFallbackTimer, clearSuppressFrames, runViewTransition]);

  useLayoutEffect(() => {
    const body = document.body;
    return () => {
      transitionSeqRef.current += 1;
      clearFallbackTimer();
      clearSuppressFrames();
      activeTransitionRef.current?.skipTransition();
      activeTransitionRef.current = null;
      body.removeAttribute(MODE_SWITCHING_ATTR);
      body.removeAttribute(MODE_TRANSITIONING_ATTR);
      body.removeAttribute(colorSchemeSelector);
    };
  }, [clearFallbackTimer, clearSuppressFrames]);

  return (
    <PreferencesContext.Provider value={value}>
      <AppThemeProvider themeId={themeId}>{children}</AppThemeProvider>
    </PreferencesContext.Provider>
  );
}
