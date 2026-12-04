import { useCallback, useContext, useLayoutEffect } from "react"
import type { Editor } from "@tiptap/react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import { Mic } from "lucide-react"
import { MessageCard } from "@raven/public/js/conversation_extensions/MessageCard"
import { DictationControls } from "@raven/public/js/conversation_extensions/DictationControls"
import type { ExtensionRequest } from "@raven/public/js/conversation_extensions/api"
import _ from "@lib/translate"
import { appendSavedDraftTranscript } from "@components/features/ChatInput/draft"

const buttonClassName = "rounded-md px-2 py-1.5 text-sm font-medium bg-surface-gray-2 hover:bg-surface-gray-3 disabled:opacity-50"

function useExtensionRequest(): ExtensionRequest {
    const { call } = useContext(FrappeContext) as FrappeConfig
    return useCallback(async <Result,>(method: string, args: Record<string, string>, type: "GET" | "POST") => {
        const result = await (type === "GET" ? call.get(method, args) : call.post(method, args))
        return result.message as Result
    }, [call])
}

export function WebMessageCard({ messageID }: { messageID: string }) {
    const request = useExtensionRequest()
    return <MessageCard messageID={messageID} request={request} translate={_} buttonClassName={buttonClassName} />
}

const mountedEditors = new Map<string, Editor>()

function appendTranscript(channelID: string, text: string) {
    const lines = text.split(/\r?\n/)
    const editor = mountedEditors.get(channelID)
    if (editor && !editor.isDestroyed) {
        const paragraphs = lines.map((line) => ({
            type: "paragraph",
            content: line ? [{ type: "text", text: line }] : [],
        }))
        editor.commands.insertContentAt(editor.state.doc.content.size, paragraphs)
        return
    }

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
