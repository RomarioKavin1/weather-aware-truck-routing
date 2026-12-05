import { createTheme } from '@mui/material/styles'

/**
 * "Paper on the map": an ink-on-paper sheet over a full-bleed basemap.
 * Neutral paper and ink, hairline borders, and no decorative colour: the risk
 * levels are the only chroma in the interface.
 */
export const FONT_SANS = '"Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
export const FONT_MONO = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace'
export const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)' // exponential ease-out

/** Readouts and axes (timeline clock, checkpoint ETAs and miles, tick labels) are set in mono; numbers in running text use `nums`. */
/** Numbers inside running text: the UI face with tabular figures. */
export const nums = { fontVariantNumeric: 'tabular-nums' } as const

export const mono = { fontFamily: FONT_MONO, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' } as const

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#0B0D0E', contrastText: '#FBFBFA' },
        background: { default: '#F1F1EF', paper: '#FBFBFA' },
        text: { primary: '#0B0D0E', secondary: '#5F6366', disabled: '#9A9EA1' },
        divider: 'rgba(11,13,14,0.08)',
        action: { hover: 'rgba(11,13,14,0.04)', selected: 'rgba(11,13,14,0.06)' },
        info: { main: '#3D5A80' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#ECEDEE', contrastText: '#0B0D0E' },
        background: { default: '#0B0C0D', paper: '#141618' },
        text: { primary: '#ECEDEE', secondary: '#9A9FA4', disabled: '#5E6367' },
        divider: 'rgba(236,237,238,0.09)',
        action: { hover: 'rgba(236,237,238,0.05)', selected: 'rgba(236,237,238,0.08)' },
        info: { main: '#9DB4D3' },
      },
    },
  },
  shape: { borderRadius: 10 },
  spacing: 8,
  typography: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    h1: { fontSize: '0.95rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h2: { fontSize: '1.35rem', fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.2 },
    h3: { fontSize: '0.9rem', fontWeight: 600, letterSpacing: '-0.005em' },
    subtitle2: { fontWeight: 600 },
    body2: { lineHeight: 1.5 },
    caption: { lineHeight: 1.45 },
    button: { textTransform: 'none', fontWeight: 550, letterSpacing: 0 },
  },
  transitions: {
    easing: { easeOut: EASE_OUT, easeInOut: EASE_OUT },
    duration: { shortest: 120, shorter: 160, short: 200, standard: 220, complex: 260, enteringScreen: 220, leavingScreen: 160 },
  },
  components: {
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, transition: 'background-color 160ms, border-color 160ms, color 160ms, transform 120ms' },
        sizeLarge: { padding: '9px 16px', fontSize: '0.9rem' },
        outlined: ({ theme }) => ({
          borderColor: theme.vars.palette.divider, color: theme.vars.palette.text.primary,
          '&:hover': { borderColor: theme.vars.palette.text.secondary, backgroundColor: 'transparent' },
        }),
        contained: { '&:active': { transform: 'translateY(0.5px)' } },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 8,
          backgroundColor: theme.vars.palette.background.paper,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: theme.vars.palette.divider, transition: 'border-color 160ms' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: theme.vars.palette.text.disabled },
          // Focus is a border change, not a coloured ring.
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: theme.vars.palette.text.primary, borderWidth: 1 },
        }),
      },
    },
    MuiInputLabel: { styleOverrides: { root: ({ theme }) => ({ '&.Mui-focused': { color: theme.vars.palette.text.primary } }) } },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          textTransform: 'none', fontWeight: 550, padding: '4px 10px', fontSize: '0.8rem',
          border: 0, borderRadius: '7px !important', color: theme.vars.palette.text.secondary,
          transition: 'background-color 160ms, color 160ms',
          '&.Mui-selected, &.Mui-selected:hover': {
            backgroundColor: theme.vars.palette.background.paper, color: theme.vars.palette.text.primary,
            boxShadow: `0 1px 2px rgba(0,0,0,0.12), 0 0 0 1px ${theme.vars.palette.divider}`,
          },
        }),
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme }) => ({ backgroundColor: theme.vars.palette.action.selected, borderRadius: 9, padding: 2, gap: 2 }),
      },
    },
    MuiTooltip: {
      defaultProps: { arrow: false, enterDelay: 250 },
      styleOverrides: {
        tooltip: ({ theme }) => ({
          backgroundColor: theme.vars.palette.text.primary, color: theme.vars.palette.background.paper,
          fontSize: '0.72rem', fontWeight: 500, borderRadius: 6, padding: '5px 8px',
        }),
      },
    },
    MuiSwitch: {
      styleOverrides: {
        switchBase: ({ theme }) => ({ '&.Mui-checked + .MuiSwitch-track': { backgroundColor: theme.vars.palette.text.primary, opacity: 1 } }),
      },
    },
    MuiAlert: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiSnackbarContent: { styleOverrides: { root: { borderRadius: 8 } } },
  },
})
