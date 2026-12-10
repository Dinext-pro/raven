import { describe, expect, it } from "vitest"
import { agentArtifactBlob, agentChatPollInterval, agentPromptContent } from "./agentChat"

describe("agent chat controls", () => {
    it("addresses the selected bot in a shared room while treating prompt markup as text", () => {
        expect(agentPromptContent("Review <b>this</b>\nThen summarize", { id: "helper", label: "Helper" })).toEqual([
            { type: "paragraph", content: [
                { type: "userMention", attrs: { id: "helper", label: "Helper", mentionSuggestionChar: "@" } },
                { type: "text", text: " Review <b>this</b>" },
            ] },
            { type: "paragraph", content: [{ type: "text", text: "Then summarize" }] },
        ])
        expect(agentPromptContent("Hello")).toEqual([{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }])
    })

    it("refreshes active runs only while the dialog is open and the polling window has time left", () => {
        const rows = [{ status: "Pending" }, { status: "Delivered" }]
        expect(agentChatPollInterval(true, rows, 0, 100)).toBe(2000)
        expect(agentChatPollInterval(true, rows, 0, 120_000)).toBe(0)
        expect(agentChatPollInterval(false, rows, 0, 100)).toBe(0)
        expect(agentChatPollInterval(true, [{ status: "Failed" }], 0, 100)).toBe(0)
    })

    it("constructs a download from the authorized artifact bytes and rejects malformed data", async () => {
        const response = {
            file_name: "report.pdf", mime_type: "application/pdf", content_base64: "cmVwb3J0",
            size: 6, sha256: "sample-hash", format: "pdf",
        }
        const file = agentArtifactBlob(response)
        expect(file?.type).toBe("application/pdf")
        await expect(file?.text()).resolves.toBe("report")
        expect(agentArtifactBlob({ ...response, size: 5 })).toBeNull()
        expect(agentArtifactBlob({ ...response, content_base64: "!" })).toBeNull()
    })
})
