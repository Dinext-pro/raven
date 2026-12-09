import type { RepliedMessageDetails } from "@components/features/message/renderers/RepliedMessagePreview"
import { parseVoiceJson } from "@lib/voiceNote"
import type { Message } from "@raven/types/common/Message"

/** Build the preview snapshot used by the composer and optimistic replies. */
export const getReplyDetails = (message: Message): RepliedMessageDetails => {
    const voice = message.message_type === "Voice" ? parseVoiceJson(message.json) : null

    return {
        content: message.content ?? "",
        file: ("file" in message ? message.file : undefined) ?? "",
        message_type: message.message_type,
        owner: message.owner,
        creation: message.creation,
        ...(voice ? { json: voice } : {}),
    }
}

/** A reply links to the original and carries a preview matching the server's snapshot. */
export const replyContext = (message: Message | null) => ({
    linkedMessage: message?.name,
    repliedMessageDetails: message ? JSON.stringify(getReplyDetails(message)) : undefined,
})
