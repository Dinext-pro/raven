import { Button } from "@components/ui/button"
import _ from "@lib/translate"
import { randomUUID } from "@lib/uuid"
import { agentRunPending, agentRunRetryable, type AgentAction, type AgentRun } from "./agentChat"

const statusLabel = (status: string) => {
    switch (status) {
        case "Pending": return _("Pending")
        case "Running": return _("Running")
        case "Delivered": return _("Delivered")
        case "Failed": return _("Failed")
        case "Denied": return _("Denied")
        case "Uncertain": return _("Uncertain")
        default: return status
    }
}

export function AgentRunList({ events, perform, busy, refresh, showRequest }: {
    events: AgentRun[]
    perform: AgentAction
    busy: boolean
    refresh: () => void
    showRequest: (messageID: string) => void
}) {
    return (
        <div className="space-y-2">
            <Button variant="outline" size="sm" onClick={refresh}>{_("Refresh run status")}</Button>
            {!events.length && <p className="text-sm text-ink-gray-5">{_("No agent requests in this conversation.")}</p>}
            {events.map((event) => (
                <div key={event.name} className="flex flex-wrap items-center gap-2 rounded-md border border-outline-gray-2 px-2 py-1">
                    <span className="flex-1 whitespace-nowrap text-sm" role="status" data-status={event.status}>{statusLabel(event.status)}</span>
                    {event.source_message && (
                        <Button variant="ghost" size="sm" onClick={() => showRequest(event.source_message!)}>{_("View request")}</Button>
                    )}
                    {agentRunPending(event) && (
                        <Button variant="ghost" theme="red" size="sm" disabled={busy}
                            onClick={() => void perform("stop", { event: event.name })}>{_("Stop")}</Button>
                    )}
                    {event.preview && <p className="order-last basis-full whitespace-pre-wrap break-words text-sm">{event.preview}</p>}
                    {agentRunRetryable(event) && (
                        <Button variant="ghost" size="sm" disabled={busy}
                            onClick={() => void perform("retry", { event: event.name, client_id: randomUUID() })}>{_("Retry")}</Button>
                    )}
                </div>
            ))}
        </div>
    )
}
