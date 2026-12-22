import { useContext, useEffect, useRef, useState, type FormEvent } from "react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import { Input } from "@components/ui/input"
import { Button } from "@components/ui/button"
import { Textarea } from "@components/ui/textarea"
import _ from "@lib/translate"
import { agentAnswer, type AgentQuestion, type ProtectedAgentQuestion } from "./agentQuestions"
import { agentStashSecretMethod, AgentSecretQuestionContext, createAgentSecretSubmission } from "./agentSecretQuestion"

export function AgentQuestionCard({ question, onAnswer }: { question: AgentQuestion; onAnswer?: (answer: string) => void }) {
    const secretScope = useContext(AgentSecretQuestionContext)
    const [selected, setSelected] = useState<string[]>([])
    const [text, setText] = useState("")
    const submit = (value: string) => {
        const reply = agentAnswer(question, value)
        if (reply) onAnswer?.(reply)
    }

    return (
        <div className="space-y-2 rounded-md border border-outline-gray-2 p-2">
            <p className="font-medium">{question.question}</p>
            {question.kind === "secret" ? (
                secretScope && onAnswer && question.fields.length ? (
                    <AgentSecretQuestionForm key={JSON.stringify([secretScope, question])} scope={secretScope} question={question} onAnswer={onAnswer} />
                ) : <p className="text-ink-gray-5">{_("This question requires a protected response.")}</p>
            ) : (
                <>
                    {question.note && <p className="text-ink-gray-5">{question.note}</p>}
                    {onAnswer && (
                        <>
                            <div className="flex flex-wrap gap-1">
                                {(question.kind === "yes_no" && !question.labels.length ? [_("Yes"), _("No")] : question.labels).map((label) => (
                                    <Button key={label} type="button" variant={selected.includes(label) ? "solid" : "outline"} size="sm"
                                        aria-pressed={question.kind === "multi_choice" ? selected.includes(label) : undefined}
                                        onClick={() => {
                                            if (question.kind !== "multi_choice") submit(label)
                                            else setSelected((choices) => choices.includes(label) ? choices.filter((item) => item !== label) : [...choices, label])
                                        }}>
                                        {label}
                                    </Button>
                                ))}
                            </div>
                            {question.allowFreeText && (
                                <Textarea rows={question.kind === "textarea" ? 3 : 1} aria-label={_("Answer")}
                                    value={text} onChange={(event) => setText(event.target.value)} />
                            )}
                            {(question.allowFreeText || question.kind === "multi_choice") && (
                                <Button type="button" size="sm" disabled={!selected.length && !text.trim()}
                                    onClick={() => submit([...selected, text.trim()].filter(Boolean).join(", "))}>
                                    {_("Insert answer")}
                                </Button>
                            )}
                        </>
                    )}
                </>
            )}
        </div>
    )
}

function AgentSecretQuestionForm({ scope, question, onAnswer }: {
    scope: string
    question: ProtectedAgentQuestion
    onAnswer: (reference: string) => void
}) {
    const { call } = useContext(FrappeContext) as FrappeConfig
    const [submitting, setSubmitting] = useState(false)
    const [failed, setFailed] = useState(false)
    const submission = useRef<ReturnType<typeof createAgentSecretSubmission> | null>(null)

    useEffect(() => {
        const current = createAgentSecretSubmission(scope)
        submission.current = current
        return () => {
            current.cancel()
            submission.current = null
        }
    }, [scope])

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const current = submission.current
        if (!current) return
        const form = event.currentTarget
        const data = new FormData(form)
        const values = Object.fromEntries(question.fields.map(({ id }) => [id, String(data.get(id) ?? "")]))
        const result = current.submit(question, values, async (credentials, purpose) => {
            // Use the native encrypted stash directly. The Raven editor only receives the returned reference.
            const response = await call.post<{ message?: { credentials_ref?: string } }>(agentStashSecretMethod, { values: credentials, purpose })
            return response.message
        }, onAnswer)
        if (!result) return

        form.reset()
        setSubmitting(true)
        setFailed(false)
        const outcome = await result
        if (submission.current !== current) return
        setSubmitting(false)
        setFailed(outcome === "failed")
    }

    return (
        <form autoComplete="off" className="space-y-2" onSubmit={(event) => void submit(event)}>
            {question.fields.map(({ id, label }) => (
                <label key={id} className="block space-y-1">
                    <span>{label}</span>
                    <Input name={id} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} required disabled={submitting} />
                </label>
            ))}
            {failed && <p role="status" className="text-ink-red-3">{_("Could not store the protected answer. Try again.")}</p>}
            <Button type="submit" size="sm" loading={submitting} disabled={submitting}>{_("Insert protected answer")}</Button>
        </form>
    )
}
