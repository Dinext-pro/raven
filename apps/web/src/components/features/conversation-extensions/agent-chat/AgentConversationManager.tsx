import { useState, type FormEvent } from "react"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import _ from "@lib/translate"
import type { AgentAction, EnabledAgentChat } from "./agentChat"

const selectionClass = "h-9 min-w-0 flex-1 rounded-md border border-outline-gray-2 bg-surface-base px-2 text-sm"
type Edit = "rename" | "fork" | "create_project"
type ForkMode = "full_history" | "summary" | "last_output"

export function AgentConversationManager({ chat, perform, busy }: {
    chat: EnabledAgentChat
    perform: AgentAction
    busy: boolean
}) {
    const [edit, setEdit] = useState<Edit>()
    const [title, setTitle] = useState("")
    const [forkMode, setForkMode] = useState<ForkMode>("summary")
    const conversations = chat.conversations ?? []
    const active = conversations.find((row) => row.name === chat.active)
    const projects = chat.projects ?? []
    const label = edit === "rename" ? _("Rename conversation") : edit === "fork" ? _("Fork conversation") : _("Create project")

    const begin = (next: Edit) => {
        setEdit(next)
        setTitle(next === "rename" ? active?.title ?? "" : "")
    }

    const submit = async (event: FormEvent) => {
        event.preventDefault()
        if (!edit || busy) return
        const name = title.trim()
        if (!name && edit !== "fork") return
        const payload: Record<string, string | null> = { title: name || null }
        if (edit === "fork") payload.mode = forkMode
        if (await perform(edit, payload) !== undefined) setEdit(undefined)
    }

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <select className={selectionClass} aria-label={_("Agent conversations")} value={chat.active ?? ""} disabled={busy}
                    onChange={(event) => { if (event.target.value) void perform("open", undefined, event.target.value) }}>
                    <option value="" disabled>{_("Select a conversation")}</option>
                    {chat.active && !active && <option value={chat.active}>{_("Current conversation")}</option>}
                    {conversations.some((row) => row.pinned) && (
                        <optgroup label={_("Pinned conversations")}>
                            {conversations.filter((row) => row.pinned).map((row) => (
                                <option key={row.name} value={row.name}>{row.title || _("Untitled conversation")}</option>
                            ))}
                        </optgroup>
                    )}
                    {conversations.some((row) => !row.pinned) && (
                        <optgroup label={_("Recent conversations")}>
                            {conversations.filter((row) => !row.pinned).map((row) => (
                                <option key={row.name} value={row.name}>{row.title || _("Untitled conversation")}</option>
                            ))}
                        </optgroup>
                    )}
                </select>
                {chat.private_chat && (
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => void perform("new")}>{_("New conversation")}</Button>
                )}
            </div>

            <div className="flex flex-wrap gap-1">
                {chat.active && (
                    <>
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => begin("rename")}>{_("Rename")}</Button>
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void perform(active?.pinned ? "unpin" : "pin")}>
                            {active?.pinned ? _("Unpin") : _("Pin")}
                        </Button>
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => begin("fork")}>{_("Fork conversation")}</Button>
                    </>
                )}
                {chat.can_create_project && (
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => begin("create_project")}>{_("Create project")}</Button>
                )}
            </div>

            {chat.active && (projects.length > 0 || active?.project) && (
                <label className="flex items-center gap-2 text-sm">
                    {_("Project")}
                    <select className={selectionClass} aria-label={_("Project")} value={active?.project ?? ""} disabled={busy}
                        onChange={(event) => void perform("move", { project: event.target.value || null })}>
                        <option value="">{_("No project")}</option>
                        {active?.project && !projects.some((project) => project.name === active.project) && (
                            <option value={active.project} disabled>{active.project}</option>
                        )}
                        {projects.map((project) => (
                            <option key={project.name} value={project.name}>{project.title || project.project_name || project.name}</option>
                        ))}
                    </select>
                </label>
            )}

            {edit && (
                <form className="space-y-2 rounded-md border border-outline-gray-2 p-2" onSubmit={(event) => void submit(event)}>
                    {edit === "fork" && (
                        <label className="flex items-center gap-2 text-sm">
                            {_("Context")}
                            <select className={selectionClass} value={forkMode} onChange={(event) => setForkMode(event.target.value as ForkMode)}>
                                <option value="full_history">{_("Full history")}</option>
                                <option value="summary">{_("Summary")}</option>
                                <option value="last_output">{_("Last output")}</option>
                            </select>
                        </label>
                    )}
                    <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label={_("Title")}
                        placeholder={edit === "fork" ? _("Optional title") : _("Title")} maxLength={140} required={edit !== "fork"} />
                    <div className="flex gap-2">
                        <Button type="submit" size="sm" disabled={busy}>{label}</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEdit(undefined)}>{_("Cancel")}</Button>
                    </div>
                </form>
            )}
        </div>
    )
}
