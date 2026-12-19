/**
 * Client entry for dsh-snow-terminal.
 *
 * Each Snow terminal is a native right-sidebar tab (`kind: snow-terminal`,
 * `multiple: true`), opened from the "Snow 终端" guide card that sits directly
 * above "更多工具". The page body connects to the Host PTY bound to the tab's
 * contentId; the tab's live title slot shows/edits the Host title. Closing the
 * sidebar tab closes the Host tab and ends its shell. No bottom panel, no
 * global shortcut, and no interception of DSH's own Ctrl+Backquote.
 */
import xtermCss from '@xterm/xterm/css/xterm.css'
import css from './styles.css'
import { HostControl, SNOW_TAB_ID, SNOW_TAB_KIND, hostTabIdFromContentId } from './host-link.js'
import { SidebarTerminalBody, SidebarTerminalTitle } from './SidebarTerminal.jsx'
import { SnowTerminalIcon } from './icon.jsx'
import { zh, en } from './locales.js'

const NS = 'snowTerminal'
const STYLE_ID = 'dsh-snow-terminal-style'

/** Client services that must be available before this plugin applies. */
export const inject = ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs', 'theme']

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const hostLink = new HostControl()

  ctx.effect(() => {
    hostLink.start()
    return () => { hostLink.stop() }
  }, 'snow-terminal: host control channel')

  ctx.effect(() => {
    let style = document.getElementById(STYLE_ID)
    if (style === null) {
      style = document.createElement('style')
      style.id = STYLE_ID
      style.dataset.dshSnowTerminal = 'true'
      document.head.appendChild(style)
    }
    style.textContent = `${xtermCss}\n${css}`
    return () => {
      if (style?.parentNode !== null && style?.parentNode !== undefined) style.remove()
    }
  }, 'snow-terminal: bundled xterm and page styles')

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'snow-terminal: locale dictionary')
  const t = ctx.locale.bind(NS)

  // Closing a right-sidebar tab ends its Host terminal (shell + history).
  ctx.effect(() => ctx.sidebarRight.registerCloseHandler(SNOW_TAB_KIND, (_sessionId, tab) => {
    const hostTabId = hostTabIdFromContentId(tab.contentId)
    if (hostTabId !== null) hostLink.closeTab(hostTabId)
  }), 'snow-terminal: close Host terminal with sidebar tab')

  // Body and live title seats are keyed by this type's provider id. Register
  // them before the type so its first guide render already resolves both.
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: SNOW_TAB_ID,
    locale: NS,
    inject: (sessionId) => ({ sessionId, hostLink }),
  }, SidebarTerminalBody)), 'snow-terminal: right-sidebar terminal body')

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab.title',
    key: SNOW_TAB_ID,
    locale: NS,
    inject: () => ({ hostLink }),
  }, SidebarTerminalTitle)), 'snow-terminal: right-sidebar terminal title')

  // A multiple page type: every open gets a fresh UUID contentId, which is also
  // the Host tab id. Order 100 places the guide card above "更多工具" (always
  // appended last) and after the built-in tools.
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: SNOW_TAB_ID,
    kind: SNOW_TAB_KIND,
    multiple: true,
    title: () => t('launcherLabel'),
    guide: [{
      id: 'open',
      order: 100,
      title: () => t('launcherLabel'),
      description: () => t('guideDescription'),
      icon: SnowTerminalIcon,
    }],
  }), 'snow-terminal: right-sidebar tab type and guide card')
}
