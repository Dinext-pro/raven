import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import { AgentQuestionCard } from "./AgentQuestionCard"
import { AgentSecretQuestionContext } from "./agentSecretQuestion"
import type { ProtectedAgentQuestion } from "./agentQuestions"

vi.mock("@lib/translate", () => ({ default: (text: string) => text }))

const question: ProtectedAgentQuestion = {
    question: "Authenticate", kind: "secret", purpose: "integration_setup",
    fields: [{ id: "access_token", label: "Access token" }],
}

describe("protected question form", () => {
    it("shows guidance in a shared room without rendering secret inputs or a reference", () => {
        const html = renderToStaticMarkup(<AgentQuestionCard question={question} onAnswer={vi.fn()} />)

        expect(html).toContain("This question requires a protected response.")
        expect(html).not.toContain("<input")
        expect(html).not.toContain("credentials_ref")
    })

    it("renders masked fields for the current question in an eligible direct chat", () => {
        const client = { call: { post: vi.fn() } } as unknown as FrappeConfig
        const html = renderToStaticMarkup(
            <FrappeContext.Provider value={client}>
                <AgentSecretQuestionContext.Provider value="direct:conversation:bot">
                    <AgentQuestionCard question={question} onAnswer={vi.fn()} />
                </AgentSecretQuestionContext.Provider>
            </FrappeContext.Provider>,
        )

        expect(html).toContain('type="password"')
        expect(html).toContain("Access token")
        expect(client.call.post).not.toHaveBeenCalled()
    })
})
