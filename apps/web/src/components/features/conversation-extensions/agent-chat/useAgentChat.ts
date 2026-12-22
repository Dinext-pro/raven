import { useCallback, useEffect, useRef, useState } from "react"
import { useSWR } from "frappe-react-sdk"
import { extensionMethods } from "@raven/public/js/conversation_extensions/api"
import { toast } from "sonner"
import _ from "@lib/translate"
import { subscribeToMessageEvents } from "@stores/messages/messageEvents"
import { useExtensionRequest } from "../useExtensionRequest"
import { agentChatPollInterval, type AgentAction, type AgentChatWindow, type AgentChatOperation, type AgentChatRequest } from "./agentChat"

export function useAgentChat(channelID: string, open: boolean, pollStarted: number) {
    const request = useExtensionRequest()
    const busyRef = useRef(false)
    const [busy, setBusy] = useState<AgentChatOperation>()
    const { data, error, mutate } = useSWR(
        [extensionMethods.agentChat, channelID],
        () => request<AgentChatWindow>(extensionMethods.agentChat, { channel_id: channelID }, "GET"),
        {
            shouldRetryOnError: false,
            refreshInterval: (value) => agentChatPollInterval(
                open, value?.enabled ? value.events ?? [] : [], pollStarted, Date.now(),
            ),
        },
    )

    const refresh = useCallback(() => { void mutate() }, [mutate])

    const providerUnavailable = data?.enabled === false && data.provider_available === false
    useEffect(() => {
        if (providerUnavailable) return
        return subscribeToMessageEvents((event) => {
            if (event.channelID === channelID && event.kind === "created" && (open || !data?.enabled)) refresh()
        })
    }, [channelID, data?.enabled, open, providerUnavailable, refresh])

    const botUser = data?.enabled ? data.agent.bot_user : undefined
    const requestAction: AgentChatRequest = useCallback(async <Result,>(
        operation: AgentChatOperation, payload?: Record<string, string | null>, conversation?: string,
    ) => {
        if (!botUser) throw new Error("Agent chat unavailable")
        const args: Record<string, string> = { channel_id: channelID, operation, bot_user: botUser }
        if (conversation) args.conversation = conversation
        if (payload) args.payload = JSON.stringify(payload)
        return request<Result>(extensionMethods.agentChatAction, args, "POST")
    }, [botUser, channelID, request])

    const perform: AgentAction = async <Result,>(
        operation: AgentChatOperation, payload?: Record<string, string | null>, conversation?: string,
    ) => {
        if (!data?.enabled || error || busyRef.current) return
        busyRef.current = true
        setBusy(operation)
        try {
            const response = await requestAction<Result>(operation, payload, conversation ?? data.active ?? undefined)
            if (operation !== "artifact" && operation !== "export" && operation !== "speak_reply") refresh()
            return response
        } catch {
            toast.error(_("Could not complete the chat action."))
        } finally {
            busyRef.current = false
            setBusy(undefined)
        }
    }

    return { chat: error ? undefined : data, busy, perform, refresh, requestAction }
}
