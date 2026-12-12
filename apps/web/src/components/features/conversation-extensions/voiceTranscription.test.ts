import { describe, expect, it, vi } from "vitest"
import { getVoiceTranscription, isVoiceTranscriptionPending, startVoiceTranscription } from "@raven/public/js/conversation_extensions/api"

describe("voice transcription requests", () => {
    it("starts with the existing uploaded private file ID", async () => {
        const request = vi.fn().mockResolvedValue({ status: "pending", job_id: "job" })

        await expect(startVoiceTranscription(request, "channel", { file_id: "clip" }))
            .resolves.toEqual({ status: "pending", job_id: "job" })
        expect(request).toHaveBeenCalledWith(
            "raven.api.conversation_extensions.start_voice_transcription",
            { channel_id: "channel", file_id: "clip" },
            "POST",
        )
    })

    it("looks up a published recording or a private job", async () => {
        const request = vi.fn().mockResolvedValue({ status: "done" })

        await getVoiceTranscription(request, { message_id: "voice" })
        await getVoiceTranscription(request, { job_id: "job" })
        expect(request.mock.calls).toEqual([
            ["raven.api.conversation_extensions.get_voice_transcription", { message_id: "voice" }, "GET"],
            ["raven.api.conversation_extensions.get_voice_transcription", { job_id: "job" }, "GET"],
        ])
    })

    it("polls pending and processing results only", () => {
        expect(isVoiceTranscriptionPending("pending")).toBe(true)
        expect(isVoiceTranscriptionPending("processing")).toBe(true)
        expect(isVoiceTranscriptionPending("idle")).toBe(false)
        expect(isVoiceTranscriptionPending("failed")).toBe(false)
        expect(isVoiceTranscriptionPending("done")).toBe(false)
    })
})
