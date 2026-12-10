import { useLayoutEffect } from "react"
import type { Editor } from "@tiptap/react"
import { Mic } from "lucide-react"
import { MessageCard } from "@raven/public/js/conversation_extensions/MessageCard"
import { DictationControls } from "@raven/public/js/conversation_extensions/DictationControls"
import _ from "@lib/translate"
import { useExtensionRequest } from "./useExtensionRequest"
import { appendSavedDraftTranscript, appendTranscriptToEditor } from "@components/features/ChatInput/draft"

const buttonClassName = "rounded-md px-2 py-1.5 text-sm font-medium bg-surface-gray-2 hover:bg-surface-gray-3 disabled:opacity-50"

export function WebMessageCard({ messageID }: { messageID: string }) {
    const request = useExtensionRequest()
    return <MessageCard messageID={messageID} request={request} translate={_} buttonClassName={buttonClassName} />
}

const mountedEditors = new Map<string, Editor>()

function appendTranscript(channelID: string, text: string) {
    if (appendTranscriptToEditor(mountedEditors.get(channelID) ?? null, text)) return
    appendSavedDraftTranscript(channelID, text)
}

export function WebDictation({ channelID, editor }: { channelID: string; editor: Editor }) {
    const request = useExtensionRequest()
    useLayoutEffect(() => {
        mountedEditors.set(channelID, editor)
        return () => {
            if (mountedEditors.get(channelID) === editor) mountedEditors.delete(channelID)
        }
    }, [channelID, editor])

    return <DictationControls channelID={channelID} request={request} translate={_} onText={appendTranscript}
        buttonClassName={buttonClassName} icon={<Mic className="size-4" aria-hidden="true" />} />
}
