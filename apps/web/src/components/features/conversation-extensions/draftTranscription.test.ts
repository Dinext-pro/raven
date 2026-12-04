import { describe, expect, it } from "vitest"
import { createDraftTranscription } from "@raven/public/js/conversation_extensions/draftTranscription"
import { appendSavedDraftTranscript, loadDraft, saveDraft } from "@components/features/ChatInput/draft"

function pendingTranscript() {
    let resolve!: (text: string) => void
    const promise = new Promise<string>((done) => { resolve = done })
    return { promise, resolve }
}

describe("a transcription follows the initiating draft", () => {
    it("preserves edits and mentions in the original draft when other drafts are opened", async () => {
        const mention = '<p><span data-type="userMention">@Anna</span></p>'
        saveDraft("first", mention)
        const original = pendingTranscript()
        const other = pendingTranscript()
        const firstResult = createDraftTranscription("first", appendSavedDraftTranscript).finish(original.promise)

        saveDraft("first", mention + "<p>Last edit before switching</p>")
        saveDraft("second", "<p>Other draft</p>")
        const secondResult = createDraftTranscription("second", appendSavedDraftTranscript).finish(other.promise)

        other.resolve("Second transcript")
        await secondResult
        original.resolve("First <transcript>")
        await firstResult

        expect(loadDraft("first")).toBe(mention + "<p>Last edit before switching</p><p>First &lt;transcript&gt;</p>")
        expect(loadDraft("second")).toBe("<p>Other draft</p><p>Second transcript</p>")
    })

    it("leaves the original draft untouched when a delayed response was explicitly canceled", async () => {
        saveDraft("cancelled", "<p>Original</p>")
        const provider = pendingTranscript()
        const job = createDraftTranscription("cancelled", appendSavedDraftTranscript)
        const result = job.finish(provider.promise)
        job.cancel()
        provider.resolve("discard me")
        expect(await result).toBe(false)
        expect(loadDraft("cancelled")).toBe("<p>Original</p>")
    })
})
