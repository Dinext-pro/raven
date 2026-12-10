import React from 'react'
import { DeskDictation } from '../conversationExtensions'
import { appendDictation } from '../../../../../conversation_extensions/dictationAudio'
import { DeskVoiceDraft } from './DeskVoiceDraft'
import { useDeskVoiceRecorder } from './useDeskVoiceRecorder'

const ChatInput = ({ channelID, text, setText, canTranscribe }) => {
    const voice = useDeskVoiceRecorder()
    const insertTranscript = (transcript) => setText((current) => appendDictation(current, transcript))
    const expanded = voice.draft || voice.error || voice.phase !== 'idle'

    const sendMessage = () => {

        const content = text.trim()

        if (content.trim().length === 0) return

        const element = document.createElement('div')
        element.textContent = content
        frappe.call('raven.api.raven_message.send_message', {
            channel_id: channelID,
            text: element.innerHTML,
            json_content: {
                "content": [
                    {
                        "content": [
                            {
                                "text": content,
                                "type": "text"
                            }
                        ],
                        "type": "paragraph"
                    }
                ],
                "type": "doc"
            },
            is_reply: false,
        }).then(() => {
            setText((current) => current === text ? '' : current)
        })
    }

    return (
        <div className='raven-chat-input' style={expanded ? { flexDirection: 'column', backgroundColor: 'var(--card-bg)' } : undefined}>
            {voice.draft && <DeskVoiceDraft channelID={channelID} draft={voice.draft} canTranscribe={canTranscribe}
                onInsert={insertTranscript} onDiscard={voice.cancel} />}
            {voice.phase !== 'idle' && <div className='d-flex align-items-center' style={{ gap: '0.5rem' }}>
                {voice.phase === 'recording' && <button type='button' className='btn btn-default btn-sm'
                    data-testid='raven-desk-voice-stop' onClick={voice.stop}>{__('Stop recording')}</button>}
                <button type='button' className='btn btn-default btn-sm' onClick={voice.cancel}>{__('Discard voice note')}</button>
            </div>}
            {voice.error && <span role='status'>{voice.error}</span>}
            <div className='d-flex w-100 align-items-start' style={{ gap: '0.5rem' }}>
            <textarea type='text'
                className='form-control'
                rows='1'
                placeholder={__('Type a message...')} value={text} onChange={(e) => {
                    const value = e.target.value
                    setText(() => value)
                }} onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        sendMessage()
                    }
                }} />
            {voice.available && voice.phase === 'idle' && !voice.draft &&
                <button type='button' className='btn btn-sm icon-btn btn-default' data-testid='raven-desk-voice-record'
                    aria-label={__('Record voice note')} title={__('Record voice note')} onClick={() => void voice.start()}>
                    <svg className='icon icon-sm' viewBox='0 0 24 24' fill='none' stroke='currentColor'
                        strokeWidth='2' strokeLinecap='round' aria-hidden='true'>
                        <rect x='9' y='2' width='6' height='13' rx='3' />
                        <path d='M5 10v2a7 7 0 0 0 14 0v-2M12 19v3' />
                    </svg>
                </button>}
            {!voice.available && <DeskDictation channelID={channelID} onText={insertTranscript} />}
            <div>
                <button onClick={sendMessage} className='btn btn-md icon-btn btn-default text-muted send-button'>
                    <svg xmlns="http://www.w3.org/2000/svg" className='icon icon-sm' viewBox="0 0 512 512"><path d="M440 6.5L24 246.4c-34.4 19.9-31.1 70.8 5.7 85.9L144 379.6V464c0 46.4 59.2 65.5 86.6 28.6l43.8-59.1 111.9 46.2c5.9 2.4 12.1 3.6 18.3 3.6 8.2 0 16.3-2.1 23.6-6.2 12.8-7.2 21.6-20 23.9-34.5l59.4-387.2c6.1-40.1-36.9-68.8-71.5-48.9zM192 464v-64.6l36.6 15.1L192 464zm212.6-28.7l-153.8-63.5L391 169.5c10.7-15.5-9.5-33.5-23.7-21.2L155.8 332.6 48 288 464 48l-59.4 387.3z" /></svg>
                </button>
            </div>
            </div>
        </div>
    )

}

export default ChatInput