import React, { useCallback, useEffect, useRef, useState } from "react"
import { extensionMethods, type ExtensionRequest, type Translate } from "./api"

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
    const active = useRef(false)
    const sequence = useRef(0)

    const refresh = useCallback(async () => {
        const generation = ++sequence.current
        setCard(null)
        try {
            const result = await request<Card | null>(extensionMethods.card, { message_id: messageID }, "POST")
            if (active.current && generation === sequence.current) setCard(result ?? null)
        } catch {
            // The shared message remains available when the private view cannot be loaded.
        }
    }, [messageID, request])

    useEffect(() => {
        active.current = true
        void refresh()
        window.addEventListener("focus", refresh)
        return () => {
            active.current = false
            sequence.current++
            window.removeEventListener("focus", refresh)
        }
    }, [refresh])

    async function decide(actionID: string, decision: Decision) {
        if (pending) return
        setPending(true)
        setError(false)
        try {
            await request(extensionMethods.decision, { message_id: messageID, action_id: actionID, decision }, "POST")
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
            {action.status && <span role="status">{translate(action.status)}</span>}
            {action.can_decide && <div style={group}>
                <button type="button" className={buttonClassName} data-testid="raven-action-confirm"
                    disabled={pending} onClick={() => void decide(action.id, "confirm")}>{translate("Confirm")}</button>
                <button type="button" className={buttonClassName} data-testid="raven-action-reject"
                    disabled={pending} onClick={() => void decide(action.id, "reject")}>{translate("Decline")}</button>
            </div>}
        </div>)}
    </section>
}
