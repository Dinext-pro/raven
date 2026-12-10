export const extensionMethods = {
    card: "raven.api.conversation_extensions.get_message_card",
    decision: "raven.api.conversation_extensions.decide_message_action",
    settings: "raven.api.conversation_extensions.get_dictation_settings",
    transcribe: "raven.api.conversation_extensions.transcribe_draft",
    startVoiceTranscription: "raven.api.conversation_extensions.start_voice_transcription",
    getVoiceTranscription: "raven.api.conversation_extensions.get_voice_transcription",
    agentChat: "raven.api.conversation_extensions.get_agent_chat",
    agentChatAction: "raven.api.conversation_extensions.act_on_agent_chat",
}

export type ExtensionRequest = <Result>(
    method: string, args: Record<string, string>, type: "GET" | "POST",
) => Promise<Result>

export type Translate = (text: string) => string

export type VoiceTranscriptionStatus = "idle" | "pending" | "processing" | "done" | "failed"

export type VoiceTranscriptionResult<Message = unknown> = {
    status: VoiceTranscriptionStatus
    job_id?: string
    text?: string
    reply_message?: string
    message?: Message
}

export type VoiceTranscriptionSource =
    | { file_id: string; message_id?: never }
    | { message_id: string; file_id?: never }

export type VoiceTranscriptionSelection =
    | { job_id: string; message_id?: never }
    | { message_id: string; job_id?: never }

export const isVoiceTranscriptionPending = (status?: VoiceTranscriptionStatus) =>
    status === "pending" || status === "processing"

export function startVoiceTranscription<Message = unknown>(
    request: ExtensionRequest, channelID: string, source: VoiceTranscriptionSource,
) {
    const args: Record<string, string> = { channel_id: channelID }
    if (source.message_id !== undefined) args.message_id = source.message_id
    else args.file_id = source.file_id
    return request<VoiceTranscriptionResult<Message>>(extensionMethods.startVoiceTranscription, args, "POST")
}

export function getVoiceTranscription<Message = unknown>(
    request: ExtensionRequest, selection: VoiceTranscriptionSelection,
) {
    const args: Record<string, string> = selection.message_id !== undefined
        ? { message_id: selection.message_id }
        : { job_id: selection.job_id }
    return request<VoiceTranscriptionResult<Message>>(extensionMethods.getVoiceTranscription, args, "GET")
}

/** Reference stored on the ordinary Text reply created for a voice note. */
export const voiceTranscriptSource = (message: {
    message_type?: string
    is_reply?: number | boolean
    is_bot_message?: number | boolean
    bot?: string | null
    linked_message?: string | null
    json?: unknown
}): string | undefined => {
    if (message.message_type !== "Text" || message.is_reply !== 1 || message.is_bot_message !== 1) return
    if (!message.linked_message || typeof message.bot !== "string" || !message.bot.trim()) return
    try {
        const payload = typeof message.json === "string" ? JSON.parse(message.json) : message.json
        if (payload && typeof payload === "object" && "voice_transcript" in payload && payload.voice_transcript === message.linked_message) {
            return message.linked_message
        }
    } catch {
        // Historical text messages can carry other payloads.
    }
}
