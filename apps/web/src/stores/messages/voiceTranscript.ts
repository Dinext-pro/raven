import type { Message } from "@raven/types/common/Message"

import { voiceTranscriptSource } from "@raven/public/js/conversation_extensions/api"

export const loadedVoiceTranscriptSource = (byId: ReadonlyMap<string, Message>, message: Message) => {
    const id = voiceTranscriptSource(message)
    const source = id && byId.get(id)
    return source && source.message_type === "Voice" && source.channel_id === message.channel_id ? source.name : undefined
}
