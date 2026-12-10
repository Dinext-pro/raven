import React, { useEffect, useRef, useState } from 'react'
import { request } from '../conversationExtensions'
import { useDeskVoiceTranscription } from '../useDeskVoiceTranscription'

async function uploadRecording(file) {
    const form = new FormData()
    form.set('file', file)
    form.set('is_private', '1')
    form.set('doctype', 'Raven Message')
    const response = await fetch('/api/method/upload_file', {
        method: 'POST', headers: { 'X-Frappe-CSRF-Token': frappe.csrf_token }, body: form,
    })
    const { message } = await response.json()
    if (!response.ok || !message?.name || !message?.file_url) throw new Error('Voice upload failed')
    return message
}

function deleteUpload(upload) {
    return upload?.then(({ name }) => request('frappe.client.delete', { doctype: 'File', name }, 'POST'))
        .catch(() => {})
}

function useDeskVoiceDraft(channelID, draft, onSent) {
    const [url, setURL] = useState()
    const [action, setAction] = useState()
    const [error, setError] = useState('')
    const scope = useRef(null)
    const transcription = useDeskVoiceTranscription(channelID)

    useEffect(() => {
        const url = URL.createObjectURL(draft.file)
        const current = { upload: null, action: null, sent: false, clientID: crypto.randomUUID() }
        scope.current = current
        setURL(url)

        return () => {
            scope.current = null
            URL.revokeObjectURL(url)
            if (!current.sent && current.action !== 'send') void deleteUpload(current.upload)
        }
    }, [draft.file])

    const act = async (nextAction) => {
        const current = scope.current
        if (!current || current.action) return
        current.action = nextAction
        setAction(nextAction)
        setError('')

        try {
            current.upload ??= uploadRecording(draft.file).catch((error) => {
                current.upload = null
                throw error
            })
            const file = await current.upload
            if (nextAction === 'send') {
                await request('raven.api.raven_message.send_message_with_attachments', {
                    channel_id: channelID,
                    client_id: current.clientID,
                    files: JSON.stringify([{
                        file_url: file.file_url,
                        file_size: file.file_size ?? draft.file.size,
                        voice: { duration: draft.duration, waveform: [] },
                    }]),
                }, 'POST')
                current.sent = true
                if (scope.current === current) onSent()
            } else if (scope.current === current) {
                await transcription.start({ file_id: file.name })
            }
        } catch {
            if (scope.current === current) {
                setError(nextAction === 'send' ? __("Your voice note couldn't be sent") : __("Could not upload the voice note"))
            }
        } finally {
            current.action = null
            if (scope.current === current) setAction(undefined)
        }
    }

    return { url, action, error, act, transcription }
}

export function DeskVoiceDraft({ channelID, draft, canTranscribe, onInsert, onDiscard }) {
    const { url, action, error, act, transcription } = useDeskVoiceDraft(channelID, draft, onDiscard)
    const [inserted, setInserted] = useState(false)
    const text = transcription.result?.status === 'done' ? transcription.result.text : ''
    const finished = transcription.result?.status === 'done'
    const pending = action === 'transcribe' || transcription.running

    return <div className='d-flex flex-column' style={{ gap: '0.5rem' }} data-testid='raven-desk-voice-review'>
        {url && <audio aria-label={__('Voice note')} controls preload='metadata' src={url} style={{ width: '100%' }} />}
        <div className='d-flex flex-wrap' style={{ gap: '0.25rem' }}>
            {canTranscribe && !finished && <button type='button' className='btn btn-default btn-sm'
                data-testid='raven-desk-voice-transcribe' disabled={Boolean(action) || pending}
                onClick={() => void act('transcribe')}>{pending ? __('Transcribing…') : __('Transcribe voice note')}</button>}
            <button type='button' className='btn btn-primary btn-sm' disabled={Boolean(action)}
                data-testid='raven-desk-voice-send' onClick={() => void act('send')}>{__('Send voice note')}</button>
            <button type='button' className='btn btn-default btn-sm' disabled={action === 'send'}
                data-testid='raven-desk-voice-discard' onClick={onDiscard}>{__('Discard voice note')}</button>
        </div>
        {error && <span role='status'>{error}</span>}
        {transcription.result?.status === 'failed' && <span role='status'>{__('Could not transcribe the voice note. Try again.')}</span>}
        {finished && !text && <span role='status'>{__('No speech was detected.')}</span>}
        {text && <div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{text}</p>
            {!inserted && <button type='button' className='btn btn-default btn-sm' data-testid='raven-desk-voice-insert'
                onClick={() => { onInsert(text); setInserted(true) }}>{__('Insert into message')}</button>}
        </div>}
    </div>
}
