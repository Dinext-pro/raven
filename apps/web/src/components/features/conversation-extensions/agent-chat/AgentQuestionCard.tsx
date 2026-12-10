import { useState } from "react"
import { Button } from "@components/ui/button"
import { Textarea } from "@components/ui/textarea"
import _ from "@lib/translate"
import { agentAnswer, type AgentQuestion } from "./agentQuestions"

export function AgentQuestionCard({ question, onAnswer }: { question: AgentQuestion; onAnswer?: (answer: string) => void }) {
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
                <p className="text-ink-gray-5">{_("This question requires a protected response.")}</p>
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
