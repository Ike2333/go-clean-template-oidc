import { enUS, zhCN } from '@mui/material/locale';
import type { Locale } from '../i18n';
import { alpha, createTheme } from '@mui/material/styles';
import type { PaletteMode } from '@mui/material';
import { presetTokens } from './presets';
import type { ThemeId } from './presets';

declare module '@mui/material/styles' {
  interface CssThemeVariables {
    enabled: true;
  }
}

const fontFamily =
  '"Inter Variable", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';

function createPalette(preset: ThemeId, mode: PaletteMode) {
  const dark = mode === 'dark';
  const tokens = presetTokens(preset, mode);

  return {
    primary: { main: tokens.accent, contrastText: tokens.onAccent },
    secondary: { main: tokens.secondary },
    background: { default: tokens.canvas, paper: tokens.paper },
    text: { primary: tokens.text, secondary: tokens.muted },
    divider: tokens.border,
    success: { main: dark ? '#5dc99d' : '#1a6949' },
    warning: { main: dark ? '#e9b85c' : '#895b12' },
    error: { main: dark ? '#f38181' : '#bd363c' },
    info: { main: dark ? '#9aafff' : '#4862b5' },
  };
}

function cyberpunkGrid(mode: PaletteMode) {
  const line = alpha(presetTokens('cyberpunk', mode).secondary, 0.035);
  return `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`;
}

export const colorSchemeSelector = 'data-bms-mode';

/** Both palettes share the same layout, typography, and component defaults. */
export function createAppTheme(preset: ThemeId = 'ember', locale: Locale = 'zh-CN') {
  const { radius } = presetTokens(preset, 'light');
  const cyberpunk = preset === 'cyberpunk';

  return createTheme({
    cssVariables: { colorSchemeSelector, disableCssColorScheme: true },
    colorSchemes: {
      light: { palette: createPalette(preset, 'light') },
      dark: { palette: createPalette(preset, 'dark') },
    },
    shape: { borderRadius: radius },
    typography: {
      fontFamily,
      fontSize: 13,
      h1: {
        fontFamily: cyberpunk ? '"Rajdhani", ' + fontFamily : undefined,
        fontSize: '1.9rem',
        fontWeight: 650,
        letterSpacing: '-1.1px',
        lineHeight: 1.3,
      },
      h2: { fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.6px' },
      h3: { fontSize: '1.2rem', fontWeight: 650, letterSpacing: '-0.4px' },
      h4: { fontSize: '1.05rem', fontWeight: 600 },
      h5: { fontSize: '1rem', fontWeight: 600 },
      h6: { fontSize: '.9rem', fontWeight: 600 },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600, fontSize: '.8rem' },
      body1: { fontSize: '.875rem', lineHeight: 1.7 },
      body2: { fontSize: '.8rem', lineHeight: 1.65 },
      button: { textTransform: 'none', fontWeight: 550, fontSize: '.8rem' },
      overline: { fontSize: '.62rem', fontWeight: 650, letterSpacing: '1.4px' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ...(cyberpunk && {
            body: {
              backgroundImage: cyberpunkGrid('light'),
              backgroundSize: '32px 32px',
              [`&[${colorSchemeSelector}="dark"]`]: { backgroundImage: cyberpunkGrid('dark') },
            },
          }),
          ':focus-visible': { outline: '3px solid var(--mui-palette-primary-main)', outlineOffset: '3px' },
          'button, a': { WebkitTapHighlightColor: 'transparent' },
          'button, input, textarea, select': { touchAction: 'manipulation' },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: Math.min(radius, 8), padding: '9px 15px', whiteSpace: 'nowrap' },
          outlined: {
            borderColor: 'var(--mui-palette-divider)',
            color: 'var(--mui-palette-text-primary)',
            backgroundColor: 'var(--mui-palette-background-paper)',
          },
          sizeSmall: { padding: '5px 11px' },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: 'var(--mui-palette-divider)' } },
      },
      MuiCard: { defaultProps: { variant: 'outlined' }, styleOverrides: { root: { borderRadius: radius } } },
      MuiTextField: { defaultProps: { size: 'small', variant: 'outlined' } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: Math.min(radius, 8),
            fontSize: '.825rem',
            '& fieldset': { borderColor: 'rgba(var(--mui-palette-text-primaryChannel) / var(--bms-input-border-opacity, 0.5))' },
            '&.Mui-disabled': {
              backgroundColor: 'rgba(0, 0, 0, 0.045)',
              cursor: 'not-allowed',
              userSelect: 'none',
              '& fieldset': { borderColor: 'var(--mui-palette-divider)' },
              '& .MuiOutlinedInput-input': {
                color: 'var(--mui-palette-text-disabled)',
                WebkitTextFillColor: 'var(--mui-palette-text-disabled)',
                cursor: 'not-allowed',
                userSelect: 'none',
                pointerEvents: 'none',
              },
              ...theme.applyStyles('dark', {
                backgroundColor: 'rgba(0, 0, 0, 0.24)',
              }),
            },
          }),
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: 'var(--mui-palette-divider)', padding: '15px 20px', fontSize: '.8rem' },
          head: {
            color: 'var(--mui-palette-text-secondary)',
            backgroundColor: 'rgba(var(--mui-palette-text-secondaryChannel) / 0.04)',
            fontSize: '.72rem',
            fontWeight: 500,
          },
        },
      },
      MuiChip: {
        defaultProps: { size: 'small' },
        styleOverrides: { root: { borderRadius: 6, fontWeight: 550, fontSize: '.68rem', height: 24 } },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: Math.min(radius, 8) } } },
      MuiTabs: { styleOverrides: { root: { minHeight: 43 }, indicator: { height: 2 } } },
      MuiTab: {
        styleOverrides: {
          root: { minHeight: 43, minWidth: 0, padding: '10px 18px', fontWeight: 550, textTransform: 'none' },
        },
      },
      // Keep the page scrollbar and background scrolling intact while overlays
      // are open. The default scroll lock hides the body scrollbar and adds
      // padding-right, which shifts the layout every time a dialog opens.
      MuiDialog: {
        defaultProps: { disableScrollLock: true },
        styleOverrides: { paper: { borderRadius: 16, padding: 4 } },
      },
      MuiPopover: { defaultProps: { disableScrollLock: true } },
      MuiMenu: { defaultProps: { disableScrollLock: true } },
      MuiSelect: { defaultProps: { MenuProps: { disableScrollLock: true } } },
      MuiTooltip: { defaultProps: { arrow: true } },
      MuiAvatar: {
        styleOverrides: {
          root: {
            fontSize: '.75rem',
            fontWeight: 600,
            backgroundColor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.1)',
            color: 'var(--mui-palette-primary-main)',
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { height: 5, borderRadius: 6, backgroundColor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.1)' },
          bar: { borderRadius: 6 },
        },
      },
      MuiAlert: { styleOverrides: { root: { borderRadius: 10 } } },
      MuiLink: {
        defaultProps: { underline: 'hover' },
      },
    },
  }, locale === 'zh-CN' ? zhCN : enUS);
}
