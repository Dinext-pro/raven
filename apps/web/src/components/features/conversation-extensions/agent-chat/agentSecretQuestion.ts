import { createContext } from "react"
import type { ProtectedAgentQuestion } from "./agentQuestions"
import type { EnabledAgentChat } from "./agentChat"

export const agentStashSecretMethod = "huf.ai.secrets.stash_secret"
export const AgentSecretQuestionContext = createContext<string | null>(null)

type AgentScope = Pick<EnabledAgentChat, "private_chat" | "active"> & { agent: Pick<EnabledAgentChat["agent"], "bot_user"> }

export function getAgentSecretQuestionScope(channelID: string, chat: AgentScope, open: boolean): string | null {
    return open && chat.private_chat === true && chat.active && chat.agent.bot_user
        ? JSON.stringify([channelID, chat.active, chat.agent.bot_user])
        : null
}

type Stash = (values: Record<string, string>, purpose: string) => Promise<{ credentials_ref?: string } | undefined>
type Outcome = "saved" | "failed" | "canceled"

export function createAgentSecretSubmission(scope: string | null) {
    let pending = false
    let saved = false
    let canceled = false

    return {
        cancel() { canceled = true },
        submit(question: ProtectedAgentQuestion, values: Record<string, string>, stash: Stash, writeDraft: (reference: string) => void): Promise<Outcome> | undefined {
            if (!scope || pending || saved || canceled) return
            const fields = question.fields.map((field) => field.id)
            if (!fields.length || fields.some((id) => !values[id])) return
            pending = true
            return (async () => {
                try {
                    const result = await stash(values, question.purpose)
                    if (canceled) return "canceled"
                    const reference = result?.credentials_ref
                    if (typeof reference !== "string" || !/^SS-\d+$/.test(reference)) return "failed"
                    saved = true
                    writeDraft(`[secret provided: credentials_ref=${reference}, fields=${fields.join(",")}]`)
                    return "saved"
                } catch {
                    return canceled ? "canceled" : "failed"
                } finally {
                    pending = false
                }
            })()
        },
    }
}
