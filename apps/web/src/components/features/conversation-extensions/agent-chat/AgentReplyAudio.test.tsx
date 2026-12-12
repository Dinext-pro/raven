import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { AgentReplyAudio, playbackBlob } from "./AgentReplyAudio"

vi.mock("@lib/translate", () => ({ default: (text: string) => text }))

describe("assistant reply audio", () => {
    it("only renders an on-demand control initially", () => {
        const perform = vi.fn()
        const markup = renderToStaticMarkup(
            <AgentReplyAudio message="reply" conversation="conversation" busy={false} perform={perform} />,
        )

        expect(markup).toContain("Read aloud")
        expect(markup).not.toContain("<audio")
        expect(perform).not.toHaveBeenCalled()
    })

    it("constructs an audio blob from the server response", async () => {
        const blob = playbackBlob({ audio_base64: "UklGRg==", mime_type: "audio/wav" })
        expect(blob?.type).toBe("audio/wav")
        expect(await blob?.text()).toBe("RIFF")
    })

    it("keeps the reply text when there is no supported audio", () => {
        expect(playbackBlob({ available: false })).toBeUndefined()
        expect(playbackBlob({ audio_base64: "PHN2Zz4=", mime_type: "image/svg+xml" })).toBeUndefined()
    })
})
