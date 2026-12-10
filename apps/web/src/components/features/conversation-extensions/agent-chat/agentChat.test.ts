import { describe, expect, it } from "vitest"
import { agentChatPollInterval, agentPromptContent, authorizedExportPath } from "./agentChat"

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

    it("allows private artifact export links for the current site", () => {
        const site = "http://localhost:8000"
        expect(authorizedExportPath("/private/files/report.pdf", site)).toBe("/private/files/report.pdf")
        expect(authorizedExportPath(site + "/private/files/report.pdf", site)).toBe("/private/files/report.pdf")
        expect(authorizedExportPath("/files/report.pdf", site)).toBeNull()
        expect(authorizedExportPath("//other.example/private/files/report.pdf", site)).toBeNull()
        expect(authorizedExportPath("javascript:alert()", site)).toBeNull()
    })
})
