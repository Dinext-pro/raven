import { useState } from "react"
import Markdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { Button } from "@components/ui/button"
import _ from "@lib/translate"
import { AgentQuestionCard } from "./AgentQuestionCard"
import { AgentReplyAudio } from "./AgentReplyAudio"
import { splitAgentQuestions } from "./agentQuestions"
import { agentArtifactBlob, type AgentAction, type AgentArtifact, type AgentArtifactExport, type AgentConfirmation, type AgentHistoryMessage } from "./agentChat"

const exports = ["pdf", "docx", "html"] as const

function download(file: Blob, name: string) {
    const url = URL.createObjectURL(file)
    const link = document.createElement("a")
    link.href = url
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function AgentResults({ artifacts, confirmations, perform, busy }: {
    artifacts: AgentArtifact[]
    confirmations: AgentConfirmation[]
    perform: AgentAction
    busy: boolean
}) {
    const [preview, setPreview] = useState<AgentArtifact>()
    const [downloadUnavailable, setDownloadUnavailable] = useState(false)

    const open = async (artifact: AgentArtifact) => {
        const result = await perform<AgentArtifact>("artifact", { artifact: artifact.name })
        if (result?.name === artifact.name) setPreview(result)
    }

    const exportArtifact = async (artifact: AgentArtifact, format: typeof exports[number]) => {
        setDownloadUnavailable(false)
        const result = await perform<AgentArtifactExport>("export", { artifact: artifact.name, format })
        if (!result) return
        const file = agentArtifactBlob(result)
        if (file) download(file, result.file_name || artifact.name + "." + format)
        else setDownloadUnavailable(true)
    }

    return (
        <div className="space-y-3">
            {!artifacts.length && !confirmations.length && <p className="text-sm text-ink-gray-5">{_("No results or approval requests yet.")}</p>}
            {confirmations.map((item) => (
                <div key={item.id} className="space-y-1 rounded-md border border-outline-gray-2 p-2">
                    <p className="text-sm font-medium">{item.summary?.action || item.tool || _("Tool approval")}</p>
                    {item.summary && (
                        <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-sm">
                            {item.summary.channel && <><dt>{_("Channel")}</dt><dd>{item.summary.channel}</dd></>}
                            {item.summary.recipient_count != null && <><dt>{_("Recipients")}</dt><dd>{item.summary.recipient_count}</dd></>}
                            {item.summary.template && <><dt>{_("Template")}</dt><dd>{item.summary.template}</dd></>}
                        </dl>
                    )}
                    {item.summary?.sample && <p className="whitespace-pre-wrap break-words text-sm">{item.summary.sample}</p>}
                    <div className="flex gap-2">
                        <Button size="sm" disabled={busy} onClick={() => void perform("approve_tool", { confirmation: item.id })}>{_("Approve")}</Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void perform("reject_tool", { confirmation: item.id })}>{_("Reject")}</Button>
                    </div>
                </div>
            ))}
            {artifacts.map((artifact) => (
                <div key={artifact.name} className="space-y-1 rounded-md border border-outline-gray-2 p-2">
                    <p className="break-words text-sm font-medium">{artifact.title || artifact.name}</p>
                    <div className="flex flex-wrap gap-1">
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void open(artifact)}>{_("Preview")}</Button>
                        {["document", "markdown"].includes(artifact.artifact_type?.toLowerCase() ?? "") && exports.map((format) => (
                            <Button key={format} variant="ghost" size="sm" disabled={busy} onClick={() => void exportArtifact(artifact, format)}>
                                {_("Download {0}", [format.toUpperCase()])}
                            </Button>
                        ))}
                    </div>
                    {preview?.name === artifact.name && (
                        <div className="max-h-64 space-y-2 overflow-auto break-words border-t border-outline-gray-2 pt-2 text-sm">
                            {preview.language?.toLowerCase() === "markdown" ? (
                                <Markdown skipHtml disallowedElements={["img"]} remarkPlugins={[remarkGfm]}>{preview.content ?? ""}</Markdown>
                            ) : (
                                <pre className="whitespace-pre-wrap">{preview.content}</pre>
                            )}
                            <Button variant="ghost" size="sm" onClick={() => {
                                download(new Blob([preview.content ?? ""], { type: "text/plain" }), preview.name + ".txt")
                            }}>{_("Download text")}</Button>
                        </div>
                    )}
                </div>
            ))}
            {downloadUnavailable && <p role="status" className="text-sm">{_("The download is unavailable.")}</p>}
        </div>
    )
}

export function AgentHistory({ rows, perform, busy, onAnswer, speechConversation }: {
    rows: AgentHistoryMessage[]
    perform: AgentAction
    busy: boolean
    onAnswer: (answer: string) => void
    speechConversation?: string
}) {
    const visible = rows.filter((row) => (row.role === "assistant" || row.role === "user") && row.content)
    return (
        <div className="space-y-2">
            {!visible.length && <p className="text-sm text-ink-gray-5">{_("No messages in this conversation.")}</p>}
            {visible.map((row, index) => (
                <article key={row.name ?? row.conversation_index ?? index} className="space-y-1 break-words rounded-md border border-outline-gray-2 p-2 text-sm">
                    <p className="font-medium">{row.role === "user" ? _("You") : _("Agent")}</p>
                    {row.role === "assistant" ? (
                        <AgentAssistantContent content={row.content ?? ""} onAnswer={index === visible.length - 1 ? onAnswer : undefined} />
                    ) : <p className="whitespace-pre-wrap">{row.content}</p>}
                    {row.role === "assistant" && row.name && (
                        <div className="flex flex-wrap gap-1">
                            {speechConversation && (
                                <AgentReplyAudio key={row.content} message={row.name} conversation={speechConversation}
                                    busy={busy} perform={perform} />
                            )}
                            {(["Thumbs Up", "Thumbs Down"] as const).map((feedback) => (
                                <Button key={feedback} variant="ghost" size="sm" disabled={busy} aria-pressed={row.feedback === feedback}
                                    onClick={() => void perform("feedback", { message: row.name!, feedback })}>
                                    {feedback === "Thumbs Up" ? _("Helpful") : _("Not helpful")}
                                </Button>
                            ))}
                        </div>
                    )}
                </article>
            ))}
        </div>
    )
}

function AgentAssistantContent({ content, onAnswer }: { content: string; onAnswer?: (answer: string) => void }) {
    const { text, questions } = splitAgentQuestions(content)
    return (
        <>
            {text && <Markdown skipHtml disallowedElements={["img"]} remarkPlugins={[remarkGfm]}>{text}</Markdown>}
            {questions.map((question, index) => <AgentQuestionCard key={index} question={question} onAnswer={onAnswer} />)}
        </>
    )
}
