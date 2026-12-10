import { describe, expect, it, vi } from "vitest"
import { createAgentVoiceSession, createRavenVoiceActions, type AgentVoiceModule } from "./agentVoice"

describe("agent voice session lifecycle", () => {
    it("does not open the microphone when the room closes during the module load", async () => {
        const factory = vi.fn()
        let complete!: (module: AgentVoiceModule) => void
        const load = () => new Promise<AgentVoiceModule>((resolve) => { complete = resolve })
        const onChange = vi.fn()
        const voice = createAgentVoiceSession(load, { agentName: "agent", onChange })
        const started = voice.start()
        voice.dispose()

        complete({ createHufVoiceCall: factory })
        await started
        expect(factory).not.toHaveBeenCalled()
        expect(onChange).toHaveBeenCalledTimes(1)
    })

    it("runs the selected agent in the authorized conversation and releases the transport on end", async () => {
        const transport = { start: vi.fn(), stop: vi.fn(), mute: vi.fn(), unmute: vi.fn(), dispose: vi.fn() }
        const factory = vi.fn().mockReturnValue(transport)
        const onChange = vi.fn()
        const voice = createAgentVoiceSession(async () => ({ createHufVoiceCall: factory }), {
            agentName: "agent", conversationId: "conversation", onChange,
        })
        await voice.start()
        expect(factory).toHaveBeenCalledWith({
            agentName: "agent", conversationId: "conversation", onChange: expect.any(Function),
        })
        expect(transport.start).toHaveBeenCalledOnce()
        voice.setMuted(true)
        voice.setMuted(false)
        expect(transport.mute).toHaveBeenCalledOnce()
        expect(transport.unmute).toHaveBeenCalledOnce()
        await voice.end()
        expect(transport.stop).toHaveBeenCalledOnce()
        expect(transport.dispose).toHaveBeenCalledOnce()
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ status: "ended" }))
    })


    it("starts and ends the call through the Raven scope selected by the dialog", async () => {
        const request = vi.fn().mockResolvedValueOnce({
            engine: "litellm_realtime", session_id: "session", sidecar_ws_path: "/sidecar",
        }).mockResolvedValueOnce({ status: "ended" })
        const actions = createRavenVoiceActions(request, "raven-conversation")

        await expect(actions.startSession("agent", "old-conversation")).resolves.toMatchObject({ session_id: "session" })
        await actions.endSession("agent", "session")
        expect(request.mock.calls).toEqual([
            ["start_voice", undefined, "raven-conversation"],
            ["end_voice", { session_id: "session" }, "raven-conversation"],
        ])
    })

    it("fails visibly when no authenticated voice module is available", async () => {
        const onChange = vi.fn()
        const voice = createAgentVoiceSession(async () => { throw new Error("missing module") }, { agentName: "agent", onChange })

        await voice.start()
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ status: "error" }))
    })
})
