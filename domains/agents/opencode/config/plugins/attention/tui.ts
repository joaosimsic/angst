import { createBell } from "./bell.ts"

type Context = {
  data: {
    on: (type: string, handler: (event: unknown) => void) => () => void
  }
}

const EVENTS = [
  "permission.asked",
  "form.created",
  "session.execution.failed",
  "session.execution.succeeded",
]

export function createAttentionPlugin(bell = createBell()) {
  return {
    id: "angst.attention",
    setup(context: Context) {
      const dispose = EVENTS.map((type) => context.data.on(type, () => bell.handle(type)))
      return () => dispose.reverse().forEach((off) => off())
    },
  }
}

export default createAttentionPlugin()
