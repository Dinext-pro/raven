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
    agent: { name: string; title: string; bot_user: string; starter_prompts?: string[]; voice_enabled?: boolean; tts_enabled?: boolean }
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

export type AgentChatWindow = EnabledAgentChat | { enabled: false; provider_available?: boolean }
export type AgentChatOperation = "open" | "new" | "rename" | "pin" | "unpin" | "move" | "fork" | "create_project"
    | "stop" | "retry" | "approve_tool" | "reject_tool" | "artifact" | "export" | "feedback" | "start_voice" | "end_voice" | "speak_reply"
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

export type AgentArtifactExport = {
    file_name: string
    mime_type: string
    content_base64: string
    size: number
    sha256: string
    format: string
}

/** Download the authorized response without persisting a file URL. */
export function agentArtifactBlob(result: AgentArtifactExport): Blob | null {
    if (typeof result.content_base64 !== "string" || typeof result.mime_type !== "string") return null
    try {
        const bytes = Uint8Array.from(atob(result.content_base64), (character) => character.charCodeAt(0))
        if (bytes.length !== result.size) return null
        return new Blob([bytes], { type: result.mime_type })
    } catch {
        return null
    }
}
