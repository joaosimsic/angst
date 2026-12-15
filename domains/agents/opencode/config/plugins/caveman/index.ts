import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

type Level = "lite" | "full" | "ultra" | "off"

const LEVELS: readonly Level[] = ["lite", "full", "ultra", "off"]

const COMMAND = {
  description: "Caveman voice: /caveman toggles on/off, or lite|full|ultra|off",
  template: `Caveman control. Argument: "$ARGUMENTS"

The caveman plugin already applied the mode.
Reply with exactly one line using the Caveman level from your system instructions:
Caveman level: <level>`,
}

export function isLevel(value: unknown): value is Level {
  return typeof value === "string" && (LEVELS as readonly string[]).includes(value)
}

export function rules(level: Level): string {
  if (level === "off") return "Caveman voice: off. Use normal prose."
  const head =
    level === "lite"
      ? "Caveman level: lite. Drop filler and hedging only; keep articles and full sentences. Answer first."
      : level === "ultra"
        ? "Caveman level: ultra. Maximum compression; abbreviate aggressively. Answer first."
        : "Caveman level: full. Drop articles, filler, hedging, pleasantries, and recaps. Fragments fine. Short words. Answer first."
  return [
    head,
    "Never compress code, commands, paths, numbers, identifiers, or error messages; keep them verbatim.",
    "Use plain full sentences (then resume) for security warnings, irreversible actions, multi-step confirmations, and questions back to the user.",
  ].join("\n")
}

export function defaultStateFile() {
  return join(process.env.HOME || homedir() || "/tmp", ".local", "state", "opencode", "caveman.json")
}

export function readLevel(file: string): Level {
  try {
    const value = JSON.parse(readFileSync(file, "utf8")) as { level?: unknown }
    return isLevel(value?.level) ? value.level : "full"
  } catch {
    return "full"
  }
}

export function writeLevel(file: string, level: Level) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify({ level }))
  } catch {}
}

export function controlLevel(current: Level, argument: string): Level {
  const value = argument.trim().toLowerCase()
  if (value === "") return current === "off" ? "full" : "off"
  if (isLevel(value)) return value
  return current
}

export function commandPrompt(argument: string, level: Level) {
  return COMMAND.template.replaceAll("$ARGUMENTS", () => argument).replaceAll("<level>", () => level)
}

type Context = {
  command: {
    transform: (callback: (editor: { add: (definition: unknown) => void }) => void) => Promise<unknown>
  }
  session: {
    hook: (name: "context", callback: (event: { system: unknown[] }) => void) => Promise<unknown>
    prompt: (input: Record<string, unknown>) => Promise<unknown>
  }
}

export function createCavemanPlugin(file = defaultStateFile()) {
  return {
    id: "angst.caveman",
    async setup(context: Context) {
      await context.command.transform((editor) => {
        editor.add({
          name: "caveman",
          description: COMMAND.description,
          execute: async (input: Record<string, any>) => {
            const argument = String(input.prompt?.text ?? "")
            const level = controlLevel(readLevel(file), argument)
            writeLevel(file, level)
            await context.session.prompt({
              ...(input.prompt ?? {}),
              sessionID: input.sessionID,
              text: commandPrompt(argument, level),
              delivery: input.delivery,
            })
          },
        })
      })

      await context.session.hook("context", (event) => {
        event.system.push({ type: "text", text: rules(readLevel(file)) })
      })
    },
  }
}

export default createCavemanPlugin()
