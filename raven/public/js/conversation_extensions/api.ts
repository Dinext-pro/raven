export const extensionMethods = {
    card: "raven.api.conversation_extensions.get_message_card",
    decision: "raven.api.conversation_extensions.decide_message_action",
    settings: "raven.api.conversation_extensions.get_dictation_settings",
    transcribe: "raven.api.conversation_extensions.transcribe_draft",
}

export type ExtensionRequest = <Result>(
    method: string, args: Record<string, string>, type: "GET" | "POST",
) => Promise<Result>

export type Translate = (text: string) => string
