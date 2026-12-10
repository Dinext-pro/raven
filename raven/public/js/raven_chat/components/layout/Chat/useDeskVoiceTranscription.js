import { useEffect, useRef, useState } from 'react'
import {
    getVoiceTranscription, isVoiceTranscriptionPending, startVoiceTranscription,
} from '../../../../conversation_extensions/api'
import { request } from './conversationExtensions'

const pollInterval = 1500

export function useDeskVoiceTranscription(channelID, messageID, lookUpMessage = false) {
    const scope = useRef(null)
    const [result, setResult] = useState()
    const [starting, setStarting] = useState(false)

    useEffect(() => {
        const current = { version: 0, starting: false, lookedUp: false }
        scope.current = current
        return () => { scope.current = null }
    }, [channelID, messageID])

    async function read(current, selection) {
        const version = current.version
        const isCurrent = () => scope.current === current && current.version === version
        try {
            const response = await getVoiceTranscription(request, selection)
            if (isCurrent()) setResult(response)
        } catch {
            if (isCurrent()) setResult({ status: 'failed' })
        }
    }

    useEffect(() => {
        const current = scope.current
        if (!lookUpMessage || current.lookedUp || current.version) return
        current.lookedUp = true
        void read(current, { message_id: messageID })
    }, [lookUpMessage, messageID])

    useEffect(() => {
        if (!isVoiceTranscriptionPending(result?.status)) return
        const selection = messageID ? { message_id: messageID } : { job_id: result.job_id }
        const current = scope.current
        const timer = setTimeout(() => void read(current, selection), pollInterval)
        return () => clearTimeout(timer)
    }, [messageID, result])

    async function start(source) {
        const current = scope.current
        if (!current || current.starting) return
        current.starting = true
        current.version += 1
        setStarting(true)
        setResult(undefined)
        try {
            const response = await startVoiceTranscription(request, channelID, source)
            if (scope.current !== current) return
            const missingJob = !messageID && isVoiceTranscriptionPending(response.status) && !response.job_id
            setResult(missingJob ? { status: 'failed' } : response)
        } catch {
            if (scope.current === current) setResult({ status: 'failed' })
        } finally {
            current.starting = false
            if (scope.current === current) setStarting(false)
        }
    }

    return { start, result, running: starting || isVoiceTranscriptionPending(result?.status) }
}
