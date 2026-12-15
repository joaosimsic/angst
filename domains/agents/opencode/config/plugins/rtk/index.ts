import { spawnSync } from "node:child_process"

type Run = typeof spawnSync

export function rewriteCommand(command: string, run: Run = spawnSync): string | undefined {
  if (!command) return undefined
  const result = run("rtk", ["rewrite", command], { encoding: "utf8" })
  const rewritten = String(result.stdout ?? "").trim()
  if ((result.status === 0 || result.status === 3) && rewritten && rewritten !== command) return rewritten
  return undefined
}

export function createRtkPlugin(run: Run = spawnSync) {
  return {
    id: "angst.rtk",
    async setup(context: {
      tool: {
        hook: (
          name: "execute.before",
          callback: (event: { tool: string; input?: Record<string, unknown> }) => void,
        ) => Promise<unknown>
      }
    }) {
      const probe = run("which", ["rtk"], { encoding: "utf8" })
      if (probe.error || probe.status !== 0) {
        console.warn("[rtk] rtk binary not found in PATH — plugin disabled")
        return
      }

      await context.tool.hook("execute.before", (event) => {
        const tool = String(event.tool ?? "").toLowerCase()
        if (tool !== "shell" && tool !== "bash") return
        const input = event.input
        if (!input || typeof input !== "object") return
        const command = input.command
        if (typeof command !== "string" || !command) return
        const rewritten = rewriteCommand(command, run)
        if (rewritten) input.command = rewritten
      })
    },
  }
}

export default createRtkPlugin()
