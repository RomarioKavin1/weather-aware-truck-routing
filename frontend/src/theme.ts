import { createTheme } from '@mui/material/styles'

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0F3D3E', contrastText: '#ffffff' },
    secondary: { main: '#F2C14E' },
    background: { default: '#F4F6F5', paper: '#ffffff' },
    text: { primary: '#1B2524', secondary: '#5B6766' },
    divider: '#E2E7E6',
  },
  shape: { borderRadius: 10 },
  spacing: 8,
  typography: {
    fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
    h1: { fontSize: '1.15rem', fontWeight: 700, letterSpacing: '-0.01em' },
    h2: { fontSize: '0.95rem', fontWeight: 650 },
    subtitle2: { fontWeight: 600 },
    overline: { fontWeight: 700, letterSpacing: '0.08em', fontSize: '0.68rem' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { defaultProps: { elevation: 0 } },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, paddingTop: 5, paddingBottom: 5 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
  },
})
