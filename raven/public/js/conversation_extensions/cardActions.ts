export function isDecisionPending(status?: string): boolean {
    const value = status?.toLowerCase()
    return value === "queued" || value === "applying"
}

export function decisionStatusTranslationKey(status: string): string {
    return status === "Applied" ? "Change applied" : status
}
