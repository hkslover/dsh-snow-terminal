/** Derive xterm colors and typography from the host page's resolved theme. */

const DARK_ANSI = {
  black: '#2e3436',
  red: '#ef5f5f',
  green: '#8ae234',
  yellow: '#fce94f',
  blue: '#729fcf',
  magenta: '#c579d6',
  cyan: '#34e2e2',
  white: '#d3d7cf',
  brightBlack: '#7f8c8d',
  brightRed: '#ff7b72',
  brightGreen: '#b5f08a',
  brightYellow: '#fff08a',
  brightBlue: '#9ecbff',
  brightMagenta: '#e2a8f0',
  brightCyan: '#7ff0f0',
  brightWhite: '#ffffff',
}

const LIGHT_ANSI = {
  black: '#383a42',
  red: '#d12f2f',
  green: '#2f8a3b',
  yellow: '#a86b00',
  blue: '#2a62c9',
  magenta: '#9a35a3',
  cyan: '#087f8c',
  white: '#6b7280',
  brightBlack: '#5c6370',
  brightRed: '#e04b4b',
  brightGreen: '#3a9f4a',
  brightYellow: '#c08400',
  brightBlue: '#3d76e0',
  brightMagenta: '#b04bb8',
  brightCyan: '#0e9aa8',
  brightWhite: '#111827',
}

const FALLBACK_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace'

/**
 * Parse a resolved CSS rgb()/rgba() color into channels and alpha.
 * Returns undefined for values the browser did not resolve to rgb/rgba.
 * @param {string} value
 */
function parseRgb(value) {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/iu.exec(value.trim())
  if (match === null) return undefined
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] === undefined ? 1 : Number(match[4]),
  }
}

/** @param {{r: number, g: number, b: number}} rgb */
function luminance({ r, g, b }) {
  const channel = (value) => {
    const v = value / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/**
 * @param {HTMLElement} host - element whose computed background/color reflect the active DSH theme.
 * @returns {{theme: Record<string, string>, fontFamily: string, fontSize: number}}
 */
export function readXtermAppearance(host) {
  const hostStyle = getComputedStyle(host)
  const bodyStyle = getComputedStyle(document.body)
  let background = parseRgb(hostStyle.backgroundColor)
  if (background === undefined || background.a === 0) background = parseRgb(bodyStyle.backgroundColor)
  let foreground = parseRgb(hostStyle.color)
  if (foreground === undefined || foreground.a === 0) foreground = parseRgb(bodyStyle.color)
  const dark = background === undefined ? true : luminance(background) < 0.45
  const backgroundCss = background === undefined
    ? (dark ? '#111318' : '#ffffff')
    : `rgb(${background.r}, ${background.g}, ${background.b})`
  const foregroundCss = foreground === undefined
    ? (dark ? '#e6e8ec' : '#1f2328')
    : `rgb(${foreground.r}, ${foreground.g}, ${foreground.b})`
  const palette = dark ? DARK_ANSI : LIGHT_ANSI
  const fontFamily = bodyStyle.getPropertyValue('--dsh-font-family-terminal').trim() || FALLBACK_FONT
  const fontSizeRaw = Number.parseFloat(bodyStyle.getPropertyValue('--dsh-terminal-font-size'))
  const fontSize = Number.isFinite(fontSizeRaw) && fontSizeRaw >= 8 && fontSizeRaw <= 32 ? fontSizeRaw : 13
  return {
    theme: {
      ...palette,
      background: backgroundCss,
      foreground: foregroundCss,
      cursor: foregroundCss,
      cursorAccent: backgroundCss,
      selectionBackground: dark ? 'rgba(160, 180, 210, 0.35)' : 'rgba(40, 90, 180, 0.22)',
      selectionForeground: foregroundCss,
    },
    fontFamily,
    fontSize,
  }
}
