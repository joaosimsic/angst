import { spawnSync } from "node:child_process"

type Run = typeof spawnSync

const COMMAND = "restart"
const DESCRIPTION = "Restart the shared OpenCode service (drops all attached clients)"

export function scheduleRestart(options: { run?: Run; now?: () => number; random?: () => number } = {}) {
  const run = options.run ?? spawnSync
  const now = options.now ?? Date.now
  const random = options.random ?? Math.random
  const unit = `opencode-restart-${now()}-${Math.floor(random() * 1e6)}`
  const result = run(
    "systemd-run",
    ["--user", "--collect", "--unit", unit, "opencode", "service", "restart"],
    { encoding: "utf8" },
  )
  if (result.error) return { ok: false, error: result.error.message }
  if (result.status !== 0) {
    const detail = String(result.stderr || result.stdout || "").trim()
    return { ok: false, error: detail || "Failed to schedule OpenCode service restart." }
  }
  return { ok: true, unit }
}

type Context = {
  command: {
    transform: (callback: (editor: { add: (definition: unknown) => void }) => void) => Promise<unknown>
  }
  session: {
    synthetic: (input: { sessionID: string; text: string }) => Promise<unknown>
  }
}

export function createRestartPlugin(options: { run?: Run; now?: () => number; random?: () => number } = {}) {
  return {
    id: "angst.restart",
    async setup(context: Context) {
      await context.command.transform((editor) => {
        editor.add({
          name: COMMAND,
          description: DESCRIPTION,
          execute: async (input: Record<string, any>) => {
            const result = scheduleRestart(options)
            if (!result.ok) throw new Error(result.error)
            await context.session.synthetic({
              sessionID: input.sessionID,
              text: "Restart requested. The shared OpenCode service is restarting.",
            })
          },
        })
      })
    },
  }
}

export default createRestartPlugin()
