import { useContext, type ReactNode } from "react"
import { Button } from "@components/ui/button"
import { useHasBeenInView } from "@hooks/useHasBeenInView"
import _ from "@lib/translate"
import { isOptimistic } from "@stores/messages/types"
import type { Message } from "@raven/types/common/Message"
import { VoiceTranscriptionStreamContext, usePublishedVoiceTranscript, useVoiceTranscription, useVoiceTranscriptionEnabled } from "./useVoiceTranscription"

const failedText = () => _("Could not transcribe the voice note. Try again.")

export function VoiceDraftTranscription({ channelID, fileID, disabled, onInsert }: {
    channelID: string
    fileID?: string
    disabled: boolean
    onInsert: (text: string) => void
}) {
    const enabled = useVoiceTranscriptionEnabled()
    const { start, result, running, failed } = useVoiceTranscription(channelID, enabled && fileID ? { file_id: fileID } : undefined)
    if (!enabled) return null

    const text = result?.status === "done" ? result.text?.trim() : undefined

    return (
        <div className="min-w-0 max-w-[420px] space-y-1 px-2 pb-2" data-testid="raven-voice-draft-transcription">
            {text && <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm text-ink-gray-7">{text}</p>}
            {running && <p role="status" className="sr-only">{_("Transcribing…")}</p>}
            {failed && !running && <p role="status" className="text-xs text-ink-gray-5">{failedText()}</p>}
            {result?.status === "done" && !text && <p role="status" className="text-xs text-ink-gray-5">{_("No speech was detected.")}</p>}
            {text ? (
                <Button type="button" variant="subtle" size="sm" disabled={disabled} onClick={() => onInsert(text)}>
                    {_("Insert into message")}
                </Button>
            ) : (
                <Button type="button" variant="subtle" size="sm" disabled={disabled || !fileID} loading={running} onClick={() => void start()}>
                    {_("Transcribe voice note")}
                </Button>
            )}
        </div>
    )
}

function PublishedTranscriptionAction({ message, canStart }: { message: Message; canStart: boolean }) {
    const enabled = useVoiceTranscriptionEnabled()
    const transcript = usePublishedVoiceTranscript(message.channel_id, message.name)
    const source = enabled && canStart && !transcript ? { message_id: message.name } : undefined
    const { start, running, failed } = useVoiceTranscription(message.channel_id, source)
    if (!enabled || !canStart || transcript) return null

    return (
        <div className="flex flex-wrap items-center gap-x-2">
            <Button type="button" variant="ghost" size="sm" loading={running} onClick={() => void start()}>
                {_("Transcribe voice note")}
            </Button>
            {running && <span role="status" className="sr-only">{_("Transcribing…")}</span>}
            {failed && !running && <span role="status" className="text-xs text-ink-gray-5">{failedText()}</span>}
        </div>
    )
}

/** Keep playback available regardless of settings or transcription state. */
export function VoiceMessageTranscription({ message, children }: { message: Message; children: ReactNode }) {
    const canStart = useContext(VoiceTranscriptionStreamContext)
    const { ref, hasBeenInView } = useHasBeenInView()
    return (
        <div ref={ref} className="w-full max-w-[420px]">
            {children}
            {canStart !== null && hasBeenInView && !isOptimistic(message) && (
                <PublishedTranscriptionAction key={message.name} message={message} canStart={canStart} />
            )}
        </div>
    )
}
