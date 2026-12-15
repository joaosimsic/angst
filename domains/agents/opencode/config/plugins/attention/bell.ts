export type BellOptions = {
  ring?: () => void
  now?: () => number
  cooldownMs?: number
}

const ATTENTION_EVENTS = new Set([
  "permission.asked",
  "form.created",
  "session.execution.failed",
  "session.execution.succeeded",
])

export function createBell(options: BellOptions = {}) {
  const ring =
    options.ring ??
    (() => {
      try {
        process.stdout.write("\x07")
      } catch {}
    })
  const now = options.now ?? Date.now
  const cooldown = options.cooldownMs ?? 1000
  let last = Number.NEGATIVE_INFINITY

  const ringBell = () => {
    const time = now()
    if (time - last < cooldown) return false
    last = time
    ring()
    return true
  }

  const handle = (type: string) => {
    if (!ATTENTION_EVENTS.has(type)) return false
    return ringBell()
  }

  return { handle, ringBell }
}
