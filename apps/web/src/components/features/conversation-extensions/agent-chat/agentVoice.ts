export type AgentVoiceState = {
    status: "idle" | "connecting" | "live" | "error" | "ended"
    error: string | null
    isMuted: boolean
    transcript: { id: string; role: "user" | "agent"; text: string; final: boolean }[]
}

type VoiceOptions = {
    agentName: string
    conversationId?: string
    onChange: (state: AgentVoiceState) => void
}

type VoiceTransport = {
    start: () => Promise<void>
    stop: () => Promise<void>
    mute: () => void
    unmute: () => void
    dispose: () => void
}

export type AgentVoiceModule = { createHufVoiceCall: (options: VoiceOptions) => VoiceTransport }

export const initialAgentVoiceState: AgentVoiceState = {
    status: "idle", isMuted: false, error: null, transcript: [],
}

type Attempt = { transport?: VoiceTransport; ending?: boolean }

export function createAgentVoiceSession(load: () => Promise<AgentVoiceModule>, options: VoiceOptions) {
    let active: Attempt | undefined
    let state = initialAgentVoiceState

    const publish = (next: AgentVoiceState) => {
        state = next
        options.onChange(next)
    }

    const release = () => {
        const previous = active
        active = undefined
        // The embed can publish its last state from a React effect.
        if (previous?.transport) queueMicrotask(() => previous.transport?.dispose())
    }

    const fail = () => {
        release()
        publish({ ...state, status: "error", error: "Voice transport unavailable", isMuted: false })
    }

    const start = async () => {
        if (active) return
        const attempt: Attempt = {}
        active = attempt
        publish({ ...initialAgentVoiceState, status: "connecting" })
        try {
            const module = await load()
            if (active !== attempt) return
            attempt.transport = module.createHufVoiceCall({
                ...options,
                onChange: (next) => {
                    if (active !== attempt || next.status === "idle") return
                    publish(next)
                    if (next.status === "ended" || next.status === "error") release()
                },
            })
            await attempt.transport.start()
        } catch {
            if (active === attempt) fail()
        }
    }

    const end = async () => {
        const attempt = active
        if (!attempt || attempt.ending) return
        attempt.ending = true
        try {
            await attempt.transport?.stop()
            if (active === attempt) {
                release()
                publish({ ...state, status: "ended", isMuted: false })
            }
        } catch {
            if (active === attempt) fail()
        }
    }

    return {
        start,
        end,
        setMuted(muted: boolean) {
            if (muted) active?.transport?.mute()
            else active?.transport?.unmute()
        },
        dispose: release,
    }
}
