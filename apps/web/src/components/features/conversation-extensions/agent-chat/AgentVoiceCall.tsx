import { useEffect, useRef, useState } from "react"
import { Button } from "@components/ui/button"
import _ from "@lib/translate"
import { voicePlaybackStore } from "@stores/voicePlayback/store"
import type { AgentChatRequest } from "./agentChat"
import { createAgentVoiceSession, createRavenVoiceActions, initialAgentVoiceState, type AgentVoiceModule } from "./agentVoice"

const moduleURL = "/assets/huf/embed/huf-realtime-voice.js"
const loadVoiceModule = async () => {
    const module = await import(/* @vite-ignore */ moduleURL) as AgentVoiceModule & { supportsSessionActions?: boolean }
    if (module.supportsSessionActions !== true) throw new Error("Voice transport cannot use Raven session actions")
    return module
}

export function AgentVoiceCall({ agentName, conversationId, requestAction }: {
    agentName: string
    conversationId?: string
    requestAction: AgentChatRequest
}) {
    const [voice, setVoice] = useState(initialAgentVoiceState)
    const session = useRef<ReturnType<typeof createAgentVoiceSession> | null>(null)

    useEffect(() => {
        const next = createAgentVoiceSession(loadVoiceModule, {
            agentName, conversationId, onChange: setVoice,
            ...createRavenVoiceActions(requestAction, conversationId),
        })
        session.current = next
        return () => {
            session.current = null
            next.dispose()
        }
    }, [agentName, conversationId, requestAction])

    const active = voice.status === "connecting" || voice.status === "live"

    return (
        <div className="space-y-2">
            {voice.status === "connecting" && <p role="status" className="text-sm">{_("Connecting…")}</p>}
            {voice.status === "live" && <p role="status" className="text-sm">{_("Voice call connected")}</p>}
            {voice.status === "error" && <p role="status" className="text-sm">{_("The voice call is unavailable.")}</p>}
            {voice.status === "ended" && <p role="status" className="text-sm">{_("Voice call ended")}</p>}
            <div className="flex flex-wrap gap-2">
                {active ? (
                    <>
                        {voice.status === "live" && (
                            <Button size="sm" variant="outline" onClick={() => session.current?.setMuted(!voice.isMuted)}>
                                {voice.isMuted ? _("Unmute microphone") : _("Mute microphone")}
                            </Button>
                        )}
                        <Button size="sm" theme="red" onClick={() => void session.current?.end()}>{_("End call")}</Button>
                    </>
                ) : (
                    <Button size="sm" onClick={() => { voicePlaybackStore.pause(); void session.current?.start() }}>{_("Start voice call")}</Button>
                )}
            </div>
            {!!voice.transcript.length && (
                <ol aria-label={_("Call captions")} className="max-h-64 space-y-2 overflow-y-auto">
                    {voice.transcript.map((caption) => (
                        <li key={caption.id} className="whitespace-pre-wrap break-words rounded-md border border-outline-gray-2 p-2 text-sm">
                            <p className="font-medium">{caption.role === "user" ? _("You") : _("Agent")}</p>
                            {caption.text}
                        </li>
                    ))}
                </ol>
            )}
        </div>
    )
}
