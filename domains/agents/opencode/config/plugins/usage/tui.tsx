/** @jsxImportSource @opentui/solid */
import { createEffect, createSignal, onCleanup, onMount, Show } from "solid-js"
import { fetchUsage, readGoApiKey } from "./usage-api.ts"
import {
  formatRequests,
  usageRow,
  type UsageData,
  type UsageWindow,
  type UsageWindowName,
} from "./usage-format.ts"
import { estRequests5h } from "./usage-models.ts"

const REFRESH_MS = 60_000
const TICK_MS = 30_000
const EVENT_DEBOUNCE_MS = 1_500

type Theme = { text: { base: unknown; muted: unknown } }
type Context = {
  theme: Theme
  ui: {
    model: { current: () => { providerID?: string; modelID?: string } | undefined }
    slot: (claim: Record<string, unknown>) => () => void
  }
  keymap: { layer: (factory: () => Record<string, unknown>) => void }
  data: {
    on: (type: string, handler: (event: unknown) => void) => () => void
    session: {
      get: (id: string) => { model?: { id?: string }; location?: unknown } | undefined
      message: { list: (id: string) => readonly any[] }
    }
  }
}

const truncate = (value: string, width: number) => (value.length > width ? `${value.slice(0, width - 1)}…` : value)

function currentModel(context: Context, sessionID: string): string | undefined {
  const selected = context.ui.model.current()
  if (selected?.modelID) return selected.modelID

  const session = context.data.session.get(sessionID)
  if (session?.model?.id) return session.model.id

  const messages = context.data.session.message.list(sessionID)
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index] as any
    if (message?.type === "assistant" && typeof message.model?.id === "string") return message.model.id
  }

  return undefined
}

function WindowLine(props: { label: UsageWindowName; window: UsageWindow; now: number; theme: Theme }) {
  const row = () => usageRow(props.label, props.window, props.now)
  return (
    <box flexDirection="row" justifyContent="space-between">
      <text fg={props.theme.text.muted}>{row().left}</text>
      <box flexDirection="row" flexShrink={0}>
        <text fg={props.theme.text.muted}>{row().percent} </text>
        <text fg={props.theme.text.base}>{row().bar}</text>
      </box>
    </box>
  )
}

function UsageWidget(props: { context: Context; sessionID: string }) {
  const apiKey = readGoApiKey()
  const theme = () => props.context.theme
  const [data, setData] = createSignal<UsageData>()
  const [error, setError] = createSignal<string>()
  const [model, setModel] = createSignal<string>()
  const [now, setNow] = createSignal(Date.now())

  let controller: AbortController | undefined
  let refreshTimer: ReturnType<typeof setInterval> | undefined
  let tickTimer: ReturnType<typeof setInterval> | undefined
  let debounce: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const resolveModel = () => {
    setModel(currentModel(props.context, props.sessionID))
  }

  const refresh = async () => {
    if (!apiKey || disposed) return
    controller?.abort()
    const current = new AbortController()
    controller = current
    try {
      const next = await fetchUsage(apiKey, current.signal)
      if (disposed || current.signal.aborted) return
      setData(next)
      setError(undefined)
      void resolveModel()
    } catch (cause) {
      if (disposed || current.signal.aborted) return
      setError(cause instanceof Error ? cause.message : "usage unavailable")
    }
  }

  const schedule = () => {
    clearTimeout(debounce)
    debounce = setTimeout(() => {
      resolveModel()
      void refresh()
    }, EVENT_DEBOUNCE_MS)
  }

  createEffect(() => {
    props.sessionID
    setModel(undefined)
    resolveModel()
    const retries = [250, 1_000, 3_000].map((delay) => setTimeout(resolveModel, delay))
    onCleanup(() => {
      for (const retry of retries) clearTimeout(retry)
    })
  })

  const offs = apiKey
    ? [
        props.context.data.on("session.execution.succeeded", schedule),
        props.context.data.on("session.message.content.updated", schedule),
      ]
    : []

  if (apiKey) {
    props.context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "angst.usage.refresh",
          title: "Go usage refresh",
          group: "Go",
          palette: true,
          run: () => {
            resolveModel()
            void refresh()
          },
        },
      ],
    }))
  }

  onMount(() => {
    if (!apiKey) return
    resolveModel()
    void refresh()
    refreshTimer = setInterval(() => {
      resolveModel()
      void refresh()
    }, REFRESH_MS)
    tickTimer = setInterval(() => setNow(Date.now()), TICK_MS)
  })

  onCleanup(() => {
    disposed = true
    controller?.abort()
    clearInterval(refreshTimer)
    clearInterval(tickTimer)
    clearTimeout(debounce)
    for (const off of offs) off()
  })

  const estimate = () => estRequests5h(model())

  return (
    <Show when={apiKey}>
      <box gap={0}>
        <text fg={theme().text.base}>
          <b>Go usage</b>
        </text>
        <Show when={error() && data()}>
          <text fg={theme().text.muted}>stale</text>
        </Show>
        <Show when={data()} fallback={<text fg={theme().text.muted}>{error() ? "unavailable" : "loading..."}</text>}>
          {(usage) => (
            <>
              <WindowLine label="rolling" window={usage().rolling} now={now()} theme={theme()} />
              <WindowLine label="weekly" window={usage().weekly} now={now()} theme={theme()} />
              <WindowLine label="monthly" window={usage().monthly} now={now()} theme={theme()} />
            </>
          )}
        </Show>
        <box marginTop={1}>
          <Show when={model()} fallback={<text fg={theme().text.muted}>model n/a</text>}>
            {(id) => (
              <>
                <text fg={theme().text.muted}>{truncate(id(), 30)}</text>
                <Show when={estimate()} fallback={<text fg={theme().text.muted}>est. req/5h n/a</text>}>
                  {(value) => <text fg={theme().text.muted}>{formatRequests(value())} est. req/5h</text>}
                </Show>
              </>
            )}
          </Show>
        </box>
      </box>
    </Show>
  )
}

export function createUsagePlugin() {
  return {
    id: "angst.go-usage",
    async setup(context: Context) {
      const unregister = context.ui.slot({
        append: "sidebar.content",
        render: (props: { sessionID: string }) => <UsageWidget context={context} sessionID={props.sessionID} />,
      })
      return () => unregister()
    },
  }
}

export default createUsagePlugin()
