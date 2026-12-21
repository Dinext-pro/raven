export function createDraftTranscription(
    channelID: string,
    writeDraft: (channelID: string, transcript: string) => void,
) {
    let canceled = false
    return {
        cancel() { canceled = true },
        async finish(result: Promise<string | undefined>): Promise<boolean> {
            const transcript = (await result)?.trim()
            if (canceled || !transcript) return false
            writeDraft(channelID, transcript)
            return true
        },
    }
}
