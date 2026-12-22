import type { JSONContent } from "@tiptap/react"

/** Per-channel access to the currently mounted composer for focus and inserting content. */
const registry = new Map<string, { focus: () => void; insert?: (content: JSONContent[]) => boolean }>()

export const registerComposerFocus = (
    channelID: string, focus: () => void, insert?: (content: JSONContent[]) => boolean,
): (() => void) => {
    const composer = { focus, insert }
    registry.set(channelID, composer)
    return () => {
        if (registry.get(channelID) === composer) registry.delete(channelID)
    }
}

export const focusComposer = (channelID: string) => {
    registry.get(channelID)?.focus()
}

export const insertComposerContent = (channelID: string, content: JSONContent[]): boolean =>
    registry.get(channelID)?.insert?.(content) ?? false
