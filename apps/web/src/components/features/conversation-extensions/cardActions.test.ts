import { describe, expect, it } from "vitest"
import { isDecisionPending } from "@raven/public/js/conversation_extensions/cardActions"

describe("decisions being applied on the server", () => {
    it.each(["Queued", "Applying"])("continues refreshing a %s decision", (status) => {
        expect(isDecisionPending(status)).toBe(true)
    })

    it.each(["Pending", "Applied", "Declined", "Expired", undefined])("stops refreshing a %s decision", (status) => {
        expect(isDecisionPending(status)).toBe(false)
    })
})
