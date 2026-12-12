const ASK_USER_BLOCK = /```ask-user[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```/g
type ResponseKind = "yes_no" | "single_choice" | "multi_choice" | "input" | "textarea"

export type ProtectedAgentQuestion = {
    question: string
    kind: "secret"
    purpose: string
    fields: { id: string; label: string }[]
}

export type AgentQuestion = ProtectedAgentQuestion | {
    question: string
    kind: ResponseKind
    labels: string[]
    allowFreeText: boolean
    note?: string
}

const responseKinds = new Set<string>(["yes_no", "single_choice", "multi_choice", "input", "textarea"])

function parseSecretFields(value: unknown): ProtectedAgentQuestion["fields"] {
    if (!Array.isArray(value) || value.length > 10) return []
    const fields: ProtectedAgentQuestion["fields"] = []
    const ids = new Set<string>()
    for (const field of value) {
        if (!field || typeof field.id !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(field.id)) return []
        if (typeof field.label !== "string" || !field.label.trim() || ids.has(field.id)) return []
        fields.push({ id: field.id, label: field.label })
        ids.add(field.id)
    }
    return fields
}

function parseQuestion(value: string): AgentQuestion | undefined {
    try {
        const data = JSON.parse(value)
        if (typeof data?.question !== "string" || !data.question.trim()) return
        if (data.kind === "secret" || Array.isArray(data.fields)) {
            return {
                question: data.question,
                kind: "secret",
                purpose: (typeof data.purpose === "string" && data.purpose.trim()) || data.question,
                fields: data.kind === "secret" ? parseSecretFields(data.fields) : [],
            }
        }
        if (!responseKinds.has(data.kind)) return
        const options: unknown[] = Array.isArray(data.options) ? data.options : []
        const suggestions: unknown[] = Array.isArray(data.suggested_answers) ? data.suggested_answers : []
        const labels = [...new Set([...options, ...suggestions].flatMap((entry) => {
            if (typeof entry === "string") return entry.trim() ? [entry] : []
            if (entry && typeof entry === "object" && "label" in entry && typeof entry.label === "string" && entry.label.trim()) {
                return [entry.label]
            }
            return []
        }))]
        return {
            question: data.question,
            kind: data.kind,
            labels,
            allowFreeText: data.allow_free_text !== false,
            note: typeof data.note === "string" ? data.note : undefined,
        }
    } catch {
        return undefined
    }
}

export function splitAgentQuestions(content: string) {
    const questions: AgentQuestion[] = []
    const text = content.replace(ASK_USER_BLOCK, (block, payload: string) => {
        const question = parseQuestion(payload)
        if (!question) return block
        questions.push(question)
        return ""
    }).trim()
    return { text, questions }
}

export function agentAnswer(question: AgentQuestion, answer: string): string | null {
    const text = answer.trim()
    return question.kind !== "secret" && text ? `Regarding "${question.question}": ${text}` : null
}
