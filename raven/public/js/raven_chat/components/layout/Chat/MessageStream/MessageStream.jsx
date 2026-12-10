import React, { useLayoutEffect, useMemo, useRef } from 'react'
import useSWRSubscription from 'swr/subscription'
import { voiceTranscriptSource } from '../../../../../conversation_extensions/api'
import { fetcher } from '../../../../hooks/useFetch'
import DateItem from '../MessageRenderer/DateItem'
import MessageItem from '../MessageRenderer/MessageItem'
import VoiceMessageItem from '../MessageRenderer/VoiceMessageItem'

function visibleMessageBlocks(blocks = []) {
    const sources = new Map()
    const replies = new Map()
    const linkedRows = new Set()

    for (const { block_type, data } of blocks) {
        if (block_type === 'message' && data.message_type === 'Voice') sources.set(data.name, data)
    }
    for (const { block_type, data } of blocks) {
        if (block_type !== 'message') continue
        const source = sources.get(voiceTranscriptSource(data))
        if (source && source.channel_id === data.channel_id) {
            if (!replies.has(source.name)) replies.set(source.name, data)
            linkedRows.add(data.name)
        }
    }

    const visible = []
    let date
    for (const block of blocks) {
        if (block.block_type === 'date') {
            date = block
        } else if (!linkedRows.has(block.data.name)) {
            if (date) visible.push(date)
            date = undefined
            visible.push({ ...block, reply: replies.get(block.data.name) })
        }
    }
    return visible
}

/** Fetches messages from the backend and renders them. */
const MessageStream = ({ channelID, canTranscribe }) => {
    const containerRef = useRef(null)

    const { data } = useSWRSubscription(
        channelID && 'raven.api.raven_message.get_messages_with_dates?channel_id=' + channelID,
        (key, { next }) => {
            const refresh = () => fetcher(key).then((value) => next(null, value), (error) => next(error))
            const onMessageUpdated = (event) => {
                if (event.channel_id === channelID) refresh()
            }

            refresh()
            // Subscribe independently of the Desk form's throttle.
            frappe.socketio.emit('doc_subscribe', 'Raven Channel', channelID)
            frappe.socketio.doc_open('Raven Channel', channelID)
            frappe.realtime.on('message_updated', onMessageUpdated)

            return () => {
                frappe.realtime.off('message_updated', onMessageUpdated)
                frappe.socketio.doc_close('Raven Channel', channelID)
                frappe.socketio.doc_unsubscribe('Raven Channel', channelID)
            }
        },
    )
    const blocks = useMemo(() => visibleMessageBlocks(data?.message), [data?.message])

    useLayoutEffect(() => {
        const timer = setTimeout(() => {
            const stream = containerRef.current
            if (stream) stream.scrollTo({ top: stream.scrollHeight - stream.clientHeight, left: 0 })
        }, 200)
        return () => clearTimeout(timer)
    }, [data])

    return <div>
        <div className='raven-message-stream-container' ref={containerRef}>
            {blocks.map(({ block_type, data, reply }) => {
                if (block_type === 'date') return <DateItem date={data} key={data} />
                if (data.message_type === 'Voice' && data.file) {
                    return <VoiceMessageItem key={data.name} message={data} reply={reply} canTranscribe={canTranscribe} />
                }
                return <MessageItem message={data} key={data.name} />
            })}
        </div>
    </div>
}

export default MessageStream
