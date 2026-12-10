import { describe, expect, it } from "vitest"
import { agentAnswer, splitAgentQuestions } from "./agentQuestions"

describe("agent questions", () => {
    it("extracts a normal choice question and formats a Raven composer reply", () => {
        const source = 'Before\n```ask-user\n{"question":"Choose","kind":"single_choice","options":[{"id":"one","label":"One"}],"allow_free_text":false}\n```\nAfter'
        const { text, questions } = splitAgentQuestions(source)
        expect(text).toBe("Before\n\nAfter")
        expect(questions[0]).toMatchObject({ question: "Choose", labels: ["One"], allowFreeText: false })
        expect(agentAnswer(questions[0], "One")).toBe('Regarding "Choose": One')
    })

    it("does not provide an answer route or retain field metadata for protected inputs", () => {
        const source = '```ask-user\n{"question":"Authenticate","kind":"secret","fields":[{"id":"private", "label":"Token"}]}\n```'
        const { text, questions } = splitAgentQuestions(source)
        expect(text).toBe("")
        expect(questions).toEqual([{ question: "Authenticate", kind: "secret" }])
        expect(agentAnswer(questions[0], "sensitive data")).toBeNull()
    })
})
