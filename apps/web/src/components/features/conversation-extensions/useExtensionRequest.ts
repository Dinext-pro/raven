import { useCallback, useContext } from "react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import type { ExtensionRequest } from "@raven/public/js/conversation_extensions/api"

export function useExtensionRequest(): ExtensionRequest {
    const { call } = useContext(FrappeContext) as FrappeConfig
    return useCallback(async <Result,>(method: string, args: Record<string, string>, type: "GET" | "POST") => {
        const result = await (type === "GET" ? call.get(method, args) : call.post(method, args))
        return result.message as Result
    }, [call])
}
