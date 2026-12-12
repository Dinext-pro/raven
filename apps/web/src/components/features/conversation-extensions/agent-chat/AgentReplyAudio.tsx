import { useEffect, useRef, useState } from "react"
import { Button } from "@components/ui/button"
import _ from "@lib/translate"
import type { AgentAction } from "./agentChat"

type ReplyAudio = { audio_base64: string; mime_type: string } | { available: false }
type Playback = "loading" | "unavailable" | { url: string }

export function playbackBlob(payload?: ReplyAudio) {
    if (!payload || !("audio_base64" in payload) || !payload.audio_base64) return
    const { audio_base64, mime_type } = payload
    if (mime_type !== "audio/mpeg" && mime_type !== "audio/wav") return
    const bytes = Uint8Array.from(atob(audio_base64), (character) => character.charCodeAt(0))
    return new Blob([bytes], { type: mime_type })
}

export function AgentReplyAudio({ message, conversation, busy, perform }: {
    message: string
    conversation: string
    busy: boolean
    perform: AgentAction
}) {
    const [playback, setPlayback] = useState<Playback>()
    const generation = useRef(0)
    const activeURL = useRef<string | undefined>(undefined)

    useEffect(() => () => {
        generation.current += 1
        if (activeURL.current) URL.revokeObjectURL(activeURL.current)
    }, [])

    const speak = async () => {
        const request = ++generation.current
        setPlayback("loading")
        try {
            const payload = await perform<ReplyAudio>("speak_reply", { message }, conversation)
            if (generation.current !== request) return
            const blob = playbackBlob(payload)
            if (blob) {
                activeURL.current = URL.createObjectURL(blob)
                setPlayback({ url: activeURL.current })
                return
            }
        } catch {
            if (generation.current !== request) return
        }
        setPlayback("unavailable")
    }

    if (typeof playback === "object") {
        return <audio className="max-w-full" controls autoPlay src={playback.url} aria-label={_("Assistant reply audio")} />
    }
    return (
        <>
            <Button type="button" variant="ghost" size="sm" disabled={busy || playback === "loading"} onClick={() => void speak()}>
                {playback === "loading" ? _("Preparing audio…") : _("Read aloud")}
            </Button>
            {playback === "unavailable" && <span className="self-center text-ink-gray-5" role="status">{_("Audio is unavailable.")}</span>}
        </>
    )
}
