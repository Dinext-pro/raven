import React, { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { extensionMethods } from "../../../../conversation_extensions/api"
import { MessageCard } from "../../../../conversation_extensions/MessageCard"
import { DictationControls } from "../../../../conversation_extensions/DictationControls"

const buttonClassName = "btn btn-default btn-sm"

export function request(method, args, type) {
    return frappe.call({ method, args, type, silent: true }).then((result) => result.message)
}

export function useDeskVoiceTranscriptionEnabled(channelID) {
    const { data } = useSWR(channelID ? extensionMethods.settings : null,
        () => request(extensionMethods.settings, {}, "GET"), { shouldRetryOnError: false })
    return data?.enabled === true
}

export function DeskMessageCard({ messageID }) {
    const anchor = useRef(null)
    const [visible, setVisible] = useState(false)

    useEffect(() => {
        if (!anchor.current) return
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
        observer.observe(anchor.current)
        return () => observer.disconnect()
    }, [])

    return <div ref={anchor}>
        {visible && <MessageCard key={messageID} messageID={messageID} request={request} translate={__}
            buttonClassName={buttonClassName} />}
    </div>
}

export function DeskDictation({ channelID, onText }) {
    return <DictationControls channelID={channelID} request={request} translate={__} onText={(_channelID, text) => onText(text)}
        buttonClassName={buttonClassName} />
}
