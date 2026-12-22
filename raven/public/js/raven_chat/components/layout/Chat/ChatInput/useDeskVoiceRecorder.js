import { useEffect, useRef, useState } from 'react'

const recordingFormats = [
    ['audio/mp4;codecs=mp4a.40.2', 'm4a'],
    ['audio/mp4', 'm4a'],
    ['audio/ogg;codecs=opus', 'ogg'],
    ['audio/webm', 'weba'],
]
const minimumRecordingMs = 1000
const maximumRecordingMs = 600000

function recordingFormat() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return
    return recordingFormats.find(([type]) => MediaRecorder.isTypeSupported(type))
}

function release(capture) {
    if (!capture) return
    clearTimeout(capture.timer)
    if (capture.recorder) {
        const { recorder } = capture
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null
        if (recorder.state !== 'inactive') recorder.stop()
    }
    capture.stream?.getTracks().forEach((track) => track.stop())
}

export function useDeskVoiceRecorder() {
    const activeCapture = useRef(null)
    const [phase, setPhase] = useState('idle')
    const [draft, setDraft] = useState(null)
    const [error, setError] = useState('')

    useEffect(() => () => {
        const capture = activeCapture.current
        activeCapture.current = null
        release(capture)
    }, [])

    const cancel = () => {
        const capture = activeCapture.current
        activeCapture.current = null
        release(capture)
        setPhase('idle')
        setDraft(null)
        setError('')
    }

    const stop = () => {
        const recorder = activeCapture.current?.recorder
        if (recorder?.state === 'recording') recorder.stop()
    }

    const start = async () => {
        const format = recordingFormat()
        if (!format || activeCapture.current || draft) return
        const [mimeType, extension] = format
        const capture = {}
        activeCapture.current = capture
        setPhase('requesting')
        setError('')

        const fail = () => {
            if (activeCapture.current !== capture) return
            cancel()
            setError(__('Could not record a voice note.'))
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            if (activeCapture.current !== capture) {
                stream.getTracks().forEach((track) => track.stop())
                return
            }

            capture.stream = stream
            const recorder = new MediaRecorder(stream, { mimeType })
            capture.recorder = recorder
            const chunks = []
            recorder.ondataavailable = ({ data }) => {
                if (data.size) chunks.push(data)
            }
            const started = Date.now()
            recorder.onstop = () => {
                const elapsed = Date.now() - started
                cancel()
                if (elapsed < minimumRecordingMs || !chunks.length) {
                    setError(__('Record at least one second.'))
                    return
                }
                const file = new File(chunks, 'voice-note-' + started + '.' + extension, {
                    type: recorder.mimeType || mimeType,
                })
                setDraft({ file, duration: Math.min(elapsed, maximumRecordingMs) / 1000 })
            }
            recorder.onerror = fail
            recorder.start()
            setPhase('recording')
            capture.timer = setTimeout(stop, maximumRecordingMs)
        } catch {
            fail()
        }
    }

    return { available: Boolean(recordingFormat()), start, stop, cancel, phase, draft, error }
}
