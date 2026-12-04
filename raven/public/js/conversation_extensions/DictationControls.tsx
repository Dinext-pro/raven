import React, { type ReactNode, useEffect, useRef, useState } from "react"
import { extensionMethods, type ExtensionRequest, type Translate } from "./api"
import { waveBase64 } from "./dictationAudio"
import { createDraftTranscription } from "./draftTranscription"

type Settings = { enabled: boolean; max_seconds?: number; max_bytes?: number }
type Phase = "starting" | "recording" | "transcribing"

type Recording = {
    context: AudioContext
    stream?: MediaStream
    source?: MediaStreamAudioSourceNode
    processor?: ScriptProcessorNode
    timeout?: number
    chunks: Float32Array[]
    samples: number
    audible: boolean
    transcription?: ReturnType<typeof createDraftTranscription>
}

function releaseMicrophone(recording: Recording) {
    window.clearTimeout(recording.timeout)
    if (recording.processor) {
        recording.processor.onaudioprocess = null
        recording.processor.disconnect()
        recording.processor = undefined
    }
    recording.source?.disconnect()
    recording.source = undefined
    recording.stream?.getTracks().forEach((track) => track.stop())
    recording.stream = undefined
    if (recording.context.state !== "closed") void recording.context.close().catch(() => {})
}

type Props = {
    channelID: string
    request: ExtensionRequest
    translate: Translate
    onText: (channelID: string, text: string) => void
    buttonClassName: string
    icon?: ReactNode
}

export function DictationControls({ channelID, request, translate, onText, buttonClassName, icon }: Props) {
    const [settings, setSettings] = useState<Settings>()
    const [phase, setPhase] = useState<Phase>()
    const [message, setMessage] = useState("")
    const current = useRef<Recording | null>(null)

    useEffect(() => {
        let active = true
        function loadSettings() {
            if (!channelID) return
            request<Settings>(extensionMethods.settings, {}, "GET").then((result) => {
                if (active) setSettings(result)
            }).catch(() => {
                if (active) setSettings(undefined)
            })
        }
        loadSettings()
        window.addEventListener("focus", loadSettings)
        return () => {
            active = false
            window.removeEventListener("focus", loadSettings)
            const recording = current.current
            current.current = null
            if (recording) releaseMicrophone(recording)
        }
    }, [channelID, request])

    function cancel() {
        const recording = current.current
        current.current = null
        if (recording) {
            recording.transcription?.cancel()
            releaseMicrophone(recording)
            recording.chunks = []
        }
        setPhase(undefined)
        setMessage("")
    }

    async function stop(recording: Recording) {
        if (current.current !== recording || recording.transcription) return
        releaseMicrophone(recording)
        setPhase("transcribing")
        try {
            if (!recording.audible) {
                setMessage(translate("No speech was detected."))
                return
            }
            const b64data = waveBase64(recording.chunks, recording.context.sampleRate)
            recording.chunks = []
            // The request owns its original draft. Only the explicit Cancel action
            // invalidates it; unmounting releases the microphone and detaches the UI.
            const transcription = createDraftTranscription(channelID, onText)
            recording.transcription = transcription
            const result = request<{ text?: string }>(extensionMethods.transcribe, {
                channel_id: channelID, filename: "dictation.wav", b64data,
            }, "POST").then((response) => response?.text)
            const written = await transcription.finish(result)
            if (!written && current.current === recording) setMessage(translate("No speech was detected."))
        } catch {
            if (current.current === recording) setMessage(translate("Dictation failed. Try again."))
        } finally {
            recording.chunks = []
            if (current.current === recording) {
                current.current = null
                setPhase(undefined)
            }
        }
    }

    async function start() {
        if (current.current || !settings?.enabled) return
        setMessage("")
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
            setMessage(translate("This browser cannot record audio here."))
            return
        }

        let recording: Recording | undefined
        try {
            const context = new AudioContext()
            recording = { context, chunks: [], samples: 0, audible: false }
            const session = recording
            current.current = session
            setPhase("starting")
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false })
            if (current.current !== session) {
                stream.getTracks().forEach((track) => track.stop())
                return
            }
            session.stream = stream
            await context.resume()
            if (current.current !== session) return
            const seconds = Math.min(settings.max_seconds ?? 30, ((settings.max_bytes ?? 1048576) - 44) / 32000)
            const maxSamples = Math.floor(seconds * context.sampleRate)
            const source = context.createMediaStreamSource(stream)
            const processor = context.createScriptProcessor(2048, 1, 1)
            session.source = source
            session.processor = processor
            processor.onaudioprocess = ({ inputBuffer }) => {
                const frame = inputBuffer.getChannelData(0)
                const chunk = frame.slice(0, maxSamples - session.samples)
                session.chunks.push(chunk)
                session.samples += chunk.length
                session.audible ||= chunk.some((sample) => Math.abs(sample) > 0.003)
                if (session.samples >= maxSamples) void stop(session)
            }
            source.connect(processor)
            processor.connect(context.destination)
            session.timeout = window.setTimeout(() => void stop(session), seconds * 1000)
            setPhase("recording")
        } catch {
            if (recording && current.current !== recording) return
            cancel()
            setMessage(translate("Could not access the microphone. Check your browser permissions."))
        }
    }

    if (!phase && !settings?.enabled && !message) return null
    return <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.25rem" }}>
        {!phase && settings?.enabled && <button type="button" className={buttonClassName} data-testid="raven-dictation-start"
            aria-label={translate("Start dictation")} title={translate("Start dictation")} onClick={() => void start()}>
            {icon ?? translate("Dictate")}
        </button>}
        {phase === "recording" && <button type="button" className={buttonClassName} data-testid="raven-dictation-stop" onClick={() => {
            if (current.current) void stop(current.current)
        }}>{translate("Stop and transcribe")}</button>}
        {phase && <button type="button" className={buttonClassName} data-testid="raven-dictation-cancel" onClick={cancel}>
            {translate("Cancel")}
        </button>}
        {phase === "transcribing" && <span role="status">{translate("Transcribing…")}</span>}
        {message && <span role="status">{message}</span>}
    </div>
}
