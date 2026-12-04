import { useCallback, useContext } from "react"
import type { Editor } from "@tiptap/react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import { Mic } from "lucide-react"
import { MessageCard } from "@raven/public/js/conversation_extensions/MessageCard"
import { DictationControls } from "@raven/public/js/conversation_extensions/DictationControls"
import type { ExtensionRequest } from "@raven/public/js/conversation_extensions/api"
import _ from "@lib/translate"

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

export function WebDictation({ channelID, editor }: { channelID: string; editor: Editor }) {
    const request = useExtensionRequest()
    function insertText(text: string) {
        if (editor.isDestroyed) return
        const paragraphs = text.split(/\r?\n/).map((line) => ({
            type: "paragraph",
            content: line ? [{ type: "text", text: line }] : [],
        }))
        editor.commands.insertContentAt(editor.state.doc.content.size, paragraphs)
    }
    return <DictationControls channelID={channelID} request={request} translate={_} onText={insertText}
        buttonClassName={buttonClassName} icon={<Mic className="size-4" aria-hidden="true" />} />
}
