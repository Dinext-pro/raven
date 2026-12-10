import { describe, expect, it, vi } from "vitest"
import { agentAnswer, splitAgentQuestions, type ProtectedAgentQuestion } from "./agentQuestions"
import { createAgentSecretSubmission, getAgentSecretQuestionScope } from "./agentSecretQuestion"

describe("agent questions", () => {
    it("extracts a normal choice question and formats a Raven composer reply", () => {
        const source = 'Before\n```ask-user\n{"question":"Choose","kind":"single_choice","options":[{"id":"one","label":"One"}],"allow_free_text":false}\n```\nAfter'
        const { text, questions } = splitAgentQuestions(source)
        expect(text).toBe("Before\n\nAfter")
        expect(questions[0]).toMatchObject({ question: "Choose", labels: ["One"], allowFreeText: false })
        expect(agentAnswer(questions[0], "One")).toBe('Regarding "Choose": One')
    })

    it("retains only field metadata and rejects protected values as ordinary chat answers", () => {
        const source = '```ask-user\n{"question":"Authenticate","kind":"secret","fields":[{"id":"private","label":"Token","value":"synthetic-untrusted"}]}\n```'
        const { text, questions } = splitAgentQuestions(source)
        expect(text).toBe("")
        expect(questions).toEqual([{
            question: "Authenticate", kind: "secret", purpose: "Authenticate", fields: [{ id: "private", label: "Token" }],
        }])
        expect(agentAnswer(questions[0], "sensitive data")).toBeNull()
    })
})

const question: ProtectedAgentQuestion = {
    kind: "secret", question: "Authenticate", purpose: "integration_setup",
    fields: [{ id: "access_token", label: "Access token" }, { id: "api_key", label: "API key" }],
}
const values = { access_token: "synthetic-token", api_key: "synthetic-key" }
const privateScope = getAgentSecretQuestionScope("direct", {
    private_chat: true, active: "conversation", agent: { bot_user: "bot" },
}, true)

describe("protected agent question submission", () => {
    it("stashes the values and gives Raven only the stock credentials reference", async () => {
        const stash = vi.fn().mockResolvedValue({ credentials_ref: "SS-0001", fields: ["access_token", "api_key"] })
        const draft = vi.fn()

        await expect(createAgentSecretSubmission(privateScope).submit(question, values, stash, draft)).resolves.toBe("saved")
        expect(stash).toHaveBeenCalledExactlyOnceWith(values, "integration_setup")
        expect(draft).toHaveBeenCalledExactlyOnceWith("[secret provided: credentials_ref=SS-0001, fields=access_token,api_key]")
    })

    it("leaves Raven's draft alone if stashing fails or the response lacks a valid reference", async () => {
        const stash = vi.fn().mockRejectedValueOnce(new Error("synthetic-token")).mockResolvedValueOnce({ credentials_ref: "synthetic-token" })
        const draft = vi.fn()
        const submission = createAgentSecretSubmission(privateScope)

        await expect(submission.submit(question, values, stash, draft)).resolves.toBe("failed")
        await expect(submission.submit(question, values, stash, draft)).resolves.toBe("failed")
        expect(draft).not.toHaveBeenCalled()
    })

    it("ignores a second submit while the first stash is pending and after it succeeds", async () => {
        let finish!: (result: { credentials_ref: string }) => void
        const stash = vi.fn(() => new Promise<{ credentials_ref: string }>((resolve) => { finish = resolve }))
        const draft = vi.fn()
        const submission = createAgentSecretSubmission(privateScope)

        const first = submission.submit(question, values, stash, draft)
        expect(submission.submit(question, values, stash, draft)).toBeUndefined()
        finish({ credentials_ref: "SS-0001" })
        await expect(first).resolves.toBe("saved")
        expect(submission.submit(question, values, stash, draft)).toBeUndefined()
        expect(stash).toHaveBeenCalledTimes(1)
        expect(draft).toHaveBeenCalledTimes(1)
    })

    it("suppresses the reference if the conversation is closed mid-request", async () => {
        let finish!: (result: { credentials_ref: string }) => void
        const stash = vi.fn(() => new Promise<{ credentials_ref: string }>((resolve) => { finish = resolve }))
        const draft = vi.fn()
        const submission = createAgentSecretSubmission(privateScope)

        const first = submission.submit(question, values, stash, draft)
        submission.cancel()
        finish({ credentials_ref: "SS-0001" })

        await expect(first).resolves.toBe("canceled")
        expect(draft).not.toHaveBeenCalled()
    })

    it("never stashes or creates a reference in a shared room", () => {
        const scope = getAgentSecretQuestionScope("shared", {
            private_chat: false, active: "conversation", agent: { bot_user: "bot" },
        }, true)
        const stash = vi.fn()
        const draft = vi.fn()

        expect(scope).toBeNull()
        expect(createAgentSecretSubmission(scope).submit(question, values, stash, draft)).toBeUndefined()
        expect(stash).not.toHaveBeenCalled()
        expect(draft).not.toHaveBeenCalled()
    })
})
