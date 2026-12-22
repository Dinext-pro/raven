import { createContext, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useFrappeGetCall, useSWR } from "frappe-react-sdk"
import type { Message } from "@raven/types/common/Message"
import {
    extensionMethods,
    getVoiceTranscription,
    isVoiceTranscriptionPending,
    startVoiceTranscription,
    voiceTranscriptSource,
    type VoiceTranscriptionResult,
    type VoiceTranscriptionSelection,
    type VoiceTranscriptionSource,
} from "@raven/public/js/conversation_extensions/api"
import { channelMessagesStore } from "@stores/messages/store"
import { useExtensionRequest } from "./useExtensionRequest"

export const VoiceTranscriptionStreamContext = createContext<boolean | null>(null)

export const useVoiceTranscriptionEnabled = (active = true) => {
    const { data } = useFrappeGetCall<{ message: { enabled: boolean } }>(
        extensionMethods.settings, {}, active ? extensionMethods.settings : null,
        { shouldRetryOnError: false },
    )
    return data?.message?.enabled === true
}

export const usePublishedVoiceTranscript = (channelID: string, messageID: string) =>
    useSyncExternalStore(
        useCallback((listener) => channelMessagesStore.subscribe(channelID, listener), [channelID]),
        () => {
            const { byId } = channelMessagesStore.getState(channelID)
            for (const message of byId.values()) {
                if (voiceTranscriptSource(message) === messageID) return message
            }
        },
    )

type Result = VoiceTranscriptionResult<Message>

export function useVoiceTranscription(channelID: string, source?: VoiceTranscriptionSource) {
    const request = useExtensionRequest()
    const messageID = source?.message_id
    const fileID = source?.file_id
    const [submission, setSubmission] = useState<Result>()
    const [starting, setStarting] = useState(false)
    const [startFailed, setStartFailed] = useState(false)
    const scope = useRef<AbortController | null>(null)
    const published = Boolean(messageID)
    const jobID = fileID && !published && isVoiceTranscriptionPending(submission?.status) ? submission?.job_id : undefined
    let selection: VoiceTranscriptionSelection | undefined
    if (messageID) selection = { message_id: messageID }
    else if (jobID) selection = { job_id: jobID }

    useEffect(() => {
        const active = new AbortController()
        scope.current = active
        return () => active.abort()
    }, [channelID, messageID, fileID])

    const receivePublished = (value: Result | undefined) => {
        const message = value?.status === "done" ? value.message : undefined
        if (message && value?.reply_message && message.name !== value.reply_message) return
        if (message && messageID && voiceTranscriptSource(message) === messageID) {
            channelMessagesStore.voiceTranscriptReceived(channelID, message)
        }
    }

    const { data, error, mutate } = useSWR<Result>(
        selection ? [extensionMethods.getVoiceTranscription, selection] : null,
        () => getVoiceTranscription<Message>(request, selection!),
        {
            refreshInterval: (value) => isVoiceTranscriptionPending(value?.status) ? 1500 : 0,
            shouldRetryOnError: false,
            onSuccess: receivePublished,
        },
    )

    async function start() {
        const active = scope.current
        if (!source || !active || active.signal.aborted || starting) return
        setStarting(true)
        setStartFailed(false)

        try {
            const response = startVoiceTranscription<Message>(request, channelID, source)
            if (published) {
                const value = await mutate(response, { revalidate: false })
                if (!active.signal.aborted) receivePublished(value)
            } else {
                const value = await response
                if (!active.signal.aborted) {
                    setSubmission(isVoiceTranscriptionPending(value.status) && !value.job_id ? { status: "failed" } : value)
                    if (error && value.job_id && value.job_id === jobID) void mutate()
                }
            }
        } catch {
            if (!active.signal.aborted) setStartFailed(true)
        } finally {
            if (!active.signal.aborted) setStarting(false)
        }
    }

    const result = data ?? submission
    return {
        start,
        result,
        running: starting || (!error && isVoiceTranscriptionPending(result?.status)),
        failed: startFailed || result?.status === "failed" || Boolean(error && (!published || isVoiceTranscriptionPending(result?.status))),
    }
}
