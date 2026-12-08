import React, { useCallback, useEffect, useRef, useState } from "react"
import { extensionMethods, type ExtensionRequest, type Translate } from "./api"
import { decisionStatusTranslationKey, isDecisionPending } from "./cardActions"

type Value = string | number | boolean | null | Value[] | { [key: string]: Value }

type Action = {
    id: string
    label: string
    details?: Value
    status?: string
    can_decide: boolean
}

type Card = {
    text?: string
    records?: Record<string, Value>[]
    files?: { name: string; url: string }[]
    actions?: Action[]
}

type Decision = "confirm" | "reject"

const layout = { display: "grid", gap: "0.5rem", minWidth: 0 }
const group = { display: "flex", flexWrap: "wrap", gap: "0.5rem" } as const

function ValueBlock({ value }: { value: Value }) {
    if (value === null) return null
    if (Array.isArray(value)) return <ul>{value.map((item, index) => <li key={index}><ValueBlock value={item} /></li>)}</ul>
    if (typeof value === "object") return <dl style={{ margin: 0 }}>
        {Object.entries(value).map(([field, item]) => <React.Fragment key={field}>
            <dt>{field}</dt>
            <dd style={{ margin: 0 }}><ValueBlock value={item} /></dd>
        </React.Fragment>)}
    </dl>
    return <span style={{ whiteSpace: "pre-wrap" }}>{String(value)}</span>
}

function localDownload(url: string): boolean {
    return url.startsWith("/") && !/^\/[\/\\]/.test(url)
}

type Props = {
    messageID: string
    request: ExtensionRequest
    translate: Translate
    buttonClassName: string
}

export function MessageCard({ messageID, request, translate, buttonClassName }: Props) {
    const [card, setCard] = useState<Card | null>(null)
    const [error, setError] = useState(false)
    const [pending, setPending] = useState(false)
    const [checkDecisions, setCheckDecisions] = useState(false)
    const [submittedAction, setSubmittedAction] = useState<string>()
    const active = useRef(false)
    const sequence = useRef(0)

    const refresh = useCallback(async (clearCard = false) => {
        const generation = ++sequence.current
        if (clearCard) setCard(null)
        try {
            const result = await request<Card | null>(extensionMethods.card, { message_id: messageID }, "POST")
            if (active.current && generation === sequence.current) {
                setCard(result ?? null)
                setCheckDecisions(result?.actions?.some((action) => isDecisionPending(action.status)) ?? false)
            }
        } catch {
            // Remove viewer data on failure. A queued action can still be checked again.
            if (active.current && generation === sequence.current) setCard(null)
        }
    }, [messageID, request])

    useEffect(() => {
        active.current = true
        function openCard() { void refresh(true) }
        openCard()
        window.addEventListener("focus", openCard)
        return () => {
            active.current = false
            sequence.current++
            window.removeEventListener("focus", openCard)
        }
    }, [refresh])

    useEffect(() => {
        if (!checkDecisions) return
        let remaining = 24
        let timer: number | undefined
        let stopped = false

        function scheduleCheck() {
            timer = window.setTimeout(async () => {
                await refresh()
                if (!stopped && --remaining > 0) scheduleCheck()
            }, 2500)
        }

        scheduleCheck()
        return () => {
            stopped = true
            window.clearTimeout(timer)
        }
    }, [checkDecisions, refresh])

    async function decide(actionID: string, decision: Decision) {
        if (pending) return
        setPending(true)
        setError(false)
        try {
            const result = await request<{ status?: string }>(extensionMethods.decision,
                { message_id: messageID, action_id: actionID, decision }, "POST")
            if (active.current && isDecisionPending(result?.status)) {
                setSubmittedAction(actionID)
                setCheckDecisions(true)
            }
        } catch {
            if (active.current) setError(true)
        } finally {
            if (active.current) {
                await refresh()
                if (active.current) setPending(false)
            }
        }
    }

    if (!card && !error) return null
    return <section data-testid="raven-message-card" aria-label={translate("Message details")}
        style={{ ...layout, padding: "0.75rem", maxWidth: "42rem", overflowWrap: "anywhere", border: "1px solid var(--border-color, var(--color-outline-gray-2, #ccc))", borderRadius: "0.5rem" }}>
        {error && <p role="alert">{translate("The decision could not be saved. Check the current status and try again.")}</p>}
        {card?.text && <div style={{ whiteSpace: "pre-wrap" }}>{card.text}</div>}
        {card?.records?.map((record, index) => <ValueBlock key={index} value={record} />)}
        {card?.files?.filter((file) => localDownload(file.url)).map((file) =>
            <a key={file.url} href={file.url} style={{ textDecoration: "underline" }}>{file.name}</a>)}
        {card?.actions?.map((action) => <div key={action.id} style={layout}>
            <strong>{action.label}</strong>
            {action.details != null && <ValueBlock value={action.details} />}
            {action.status && <span role="status">{translate(decisionStatusTranslationKey(action.status))}</span>}
            {(action.can_decide || (submittedAction === action.id && isDecisionPending(action.status))) && <div style={group}>
                <button type="button" className={buttonClassName} data-testid="raven-action-confirm"
                    disabled={pending || isDecisionPending(action.status)} onClick={() => void decide(action.id, "confirm")}>{translate("Confirm")}</button>
                <button type="button" className={buttonClassName} data-testid="raven-action-reject"
                    disabled={pending || isDecisionPending(action.status)} onClick={() => void decide(action.id, "reject")}>{translate("Decline")}</button>
            </div>}
        </div>)}
    </section>
}
