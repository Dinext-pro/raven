import { useCallback, useEffect, useRef, useState } from "react"
import { useSWR } from "frappe-react-sdk"
import { extensionMethods } from "@raven/public/js/conversation_extensions/api"
import { toast } from "sonner"
import _ from "@lib/translate"
import { subscribeToMessageEvents } from "@stores/messages/messageEvents"
import { useExtensionRequest } from "../useExtensionRequest"
import { agentChatPollInterval, type AgentAction, type AgentChatWindow, type AgentChatOperation } from "./agentChat"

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

    useEffect(() => subscribeToMessageEvents((event) => {
        if (event.channelID === channelID && event.kind === "created" && (open || !data?.enabled)) refresh()
    }), [channelID, data?.enabled, open, refresh])

    const perform: AgentAction = async <Result,>(
        operation: AgentChatOperation, payload?: Record<string, string | null>, conversation?: string,
    ) => {
        if (!data?.enabled || error || busyRef.current) return
        busyRef.current = true
        setBusy(operation)
        const args: Record<string, string> = { channel_id: channelID, operation, bot_user: data.agent.bot_user }
        const target = conversation ?? data.active
        if (target) args.conversation = target
        if (payload) args.payload = JSON.stringify(payload)
        try {
            const response = await request<Result>(extensionMethods.agentChatAction, args, "POST")
            if (operation !== "artifact" && operation !== "export") refresh()
            return response
        } catch {
            toast.error(_("Could not complete the chat action."))
        } finally {
            busyRef.current = false
            setBusy(undefined)
        }
    }

    return { chat: error ? undefined : data, busy, perform, refresh }
}
