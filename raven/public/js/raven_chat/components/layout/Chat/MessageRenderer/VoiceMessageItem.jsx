import React, { useEffect, useRef, useState } from 'react'
import { voiceTranscriptSource } from '../../../../../conversation_extensions/api'
import { useDeskVoiceTranscription } from '../useDeskVoiceTranscription'
import MessageItem from './MessageItem'

export default function VoiceMessageItem({ message, reply, canTranscribe }) {
    const anchor = useRef(null)
    const [visible, setVisible] = useState(false)
    const transcription = useDeskVoiceTranscription(message.channel_id, message.name, visible && canTranscribe && !reply)

    useEffect(() => {
        if (!anchor.current || !canTranscribe || reply) return
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
        observer.observe(anchor.current)
        return () => observer.disconnect()
    }, [canTranscribe, reply])

    const received = transcription.result?.message
    const transcript = reply || (received && received.channel_id === message.channel_id &&
        voiceTranscriptSource(received) === message.name ? received : null)
    const finished = transcription.result?.status === 'done'
    const failed = transcription.result?.status === 'failed'
    const controls = canTranscribe && !transcript && <>
        {!finished && <button type='button' className='btn btn-default btn-sm' disabled={transcription.running}
            data-testid='raven-desk-voice-transcribe-message'
            onClick={() => void transcription.start({ message_id: message.name })}>
            {transcription.running ? __('Transcribing…') : __('Transcribe voice note')}
        </button>}
        {finished && <span role='status'>{__('No speech was detected.')}</span>}
        {failed && <span role='status'>{__('Could not transcribe the voice note. Try again.')}</span>}
    </>

    return <>
        <MessageItem message={message} itemRef={anchor} voiceActions={controls} />
        {transcript && <MessageItem key={transcript.name} message={transcript} />}
    </>
}
