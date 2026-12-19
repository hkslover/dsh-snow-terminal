/**
 * Host entry for dsh-snow-terminal.
 *
 * Registers one authenticated same-origin WebSocket upgrade route on the
 * existing DSH web server and owns the PTY tab hub. No HTTP listener, token,
 * or credential of its own is introduced: DSH's route admission authenticates
 * the browser Cookie and hands us the owner Peer.
 */
import os from 'node:os'
import path from 'node:path'
import { WebSocketServer } from 'ws'
import { TabStore } from './state.js'
import { TerminalHub } from './hub.js'
import { MAX_FRAME_BYTES, normalizeConfig } from './protocol.js'
import { WS_PATH } from '../shared.js'

export { WS_PATH }

/** Required Host services; the plugin waits until all are available. */
export const inject = ['webServer', 'subprocess', 'sessions', 'workingDirectory']

/**
 * Default state directory under the DSH home (`$DSH_HOME`, else `~/.dsh`).
 * @returns {string}
 */
export function defaultStateDir() {
  const fromEnv = process.env.DSH_HOME
  const home = typeof fromEnv === 'string' && fromEnv.trim() !== ''
    ? path.resolve(fromEnv)
    : path.join(os.homedir(), '.dsh')
  return path.join(home, 'snow-terminal')
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {Record<string, unknown>} [rawConfig]
 */
export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig, defaultStateDir())
  const logger = ctx.logger
  const store = new TabStore({ dir: config.stateDir, logger })
  const hub = new TerminalHub({
    subprocess: ctx.subprocess,
    sessions: ctx.sessions,
    workingDirectory: ctx.workingDirectory,
    logger,
    store,
    config,
  })
  hub.load()

  const wss = new WebSocketServer({
    noServer: true,
    clientTracking: true,
    perMessageDeflate: false,
    maxPayload: MAX_FRAME_BYTES,
  })
  wss.on('error', (error) => {
    logger?.warn?.(`[snow-terminal] websocket server error: ${error?.message ?? error}`)
  })

  ctx.effect(() => {
    const disposeRoute = ctx.webServer.registerUpgrade({
      path: WS_PATH,
      auth: 'required',
      handler: (request, socket, head, peer) => {
        if (peer === undefined || peer.signal?.aborted === true || peer.principal?.kind !== 'owner') {
          try {
            socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
          } catch { /* socket already gone */ }
          socket.destroy?.()
          return
        }
        try {
          wss.handleUpgrade(request, socket, head, (ws) => {
            if (hub.disposed) {
              try { ws.terminate() } catch { /* ignore */ }
              return
            }
            hub.connect(ws, peer)
          })
        } catch (error) {
          logger?.warn?.(`[snow-terminal] websocket upgrade failed: ${error?.message ?? error}`)
          try { socket.destroy() } catch { /* ignore */ }
        }
      },
    })
    hub.startHeartbeat()
    logger?.info?.(`[snow-terminal] ready at ${WS_PATH}; state: ${config.stateDir}`)

    return async () => {
      disposeRoute?.()
      await hub.dispose()
      for (const ws of wss.clients) {
        try { ws.terminate() } catch { /* ignore */ }
      }
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 1000)
        timer.unref?.()
        try {
          wss.close(() => {
            clearTimeout(timer)
            resolve()
          })
        } catch {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  }, 'snow-terminal: authenticated WebSocket terminal route')
}
