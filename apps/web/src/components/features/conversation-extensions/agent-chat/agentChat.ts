import type { JSONContent } from "@tiptap/react"

export type AgentConversation = { name: string; title?: string; pinned?: boolean | 0 | 1; project?: string | null }
export type AgentProject = { name: string; title?: string; project_name?: string }
export type AgentRun = { name: string; status: string; source_message?: string; huf_conversation?: string; preview?: string }
export type AgentHistoryMessage = {
    name?: string
    role: string
    content?: string
    conversation_index?: number
    feedback?: "Thumbs Up" | "Thumbs Down" | null
}
export type AgentArtifact = { name: string; title?: string; artifact_type?: string; language?: string; content?: string }
export type AgentConfirmation = {
    id: string
    tool?: string
    summary?: { action?: string; channel?: string; recipient_count?: number | null; template?: string; sample?: string }
}

export type EnabledAgentChat = {
    enabled: true
    agent: { name: string; title: string; bot_user: string; starter_prompts?: string[]; voice_enabled?: boolean }
    private_chat: boolean
    can_create_project?: boolean
    active?: string | null
    conversations?: AgentConversation[]
    projects?: AgentProject[]
    events?: AgentRun[]
    history?: AgentHistoryMessage[]
    artifacts?: AgentArtifact[]
    confirmations?: AgentConfirmation[]
}

export type AgentChatWindow = EnabledAgentChat | { enabled: false }
export type AgentChatOperation = "open" | "new" | "rename" | "pin" | "unpin" | "move" | "fork" | "create_project"
    | "stop" | "retry" | "approve_tool" | "reject_tool" | "artifact" | "export" | "feedback" | "start_voice" | "end_voice"
export type AgentAction = <Result = unknown>(
    operation: AgentChatOperation, payload?: Record<string, string | null>, conversation?: string,
) => Promise<Result | undefined>

export type AgentChatRequest = <Result>(
    operation: AgentChatOperation, payload?: Record<string, string | null>, conversation?: string,
) => Promise<Result>

const AGENT_POLL_INTERVAL_MS = 2000
const AGENT_POLL_WINDOW_MS = 120_000

export const agentRunPending = (event: Pick<AgentRun, "status">) => event.status === "Pending" || event.status === "Running"
export const agentRunRetryable = (event: AgentRun) => ["Failed", "Denied", "Uncertain", "Delivered"].includes(event.status)

export const agentChatPollInterval = (
    open: boolean, events: readonly Pick<AgentRun, "status">[], started: number, now: number,
) => open && now - started < AGENT_POLL_WINDOW_MS && events.some(agentRunPending) ? AGENT_POLL_INTERVAL_MS : 0

export function agentPromptContent(prompt: string, mention?: { id: string; label: string }): JSONContent[] {
    return prompt.trim().split(/\r?\n/).map((line, index) => {
        const content: JSONContent[] = []
        const address = index === 0 && mention
        if (address) {
            content.push({ type: "userMention", attrs: { ...mention, mentionSuggestionChar: "@" } })
        }
        if (line) content.push({ type: "text", text: address ? " " + line : line })
        return { type: "paragraph", content }
    })
}

/** The export endpoint returns a private File in the same site. */
export function authorizedExportPath(value: string | undefined, site: string): string | null {
    if (!value) return null
    try {
        const url = new URL(value, site)
        if (url.origin === site && url.pathname.startsWith("/private/files/")) return url.pathname + url.search
    } catch {
        return null
    }
    return null
}
