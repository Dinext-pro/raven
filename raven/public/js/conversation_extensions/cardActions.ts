export function isDecisionPending(status?: string): boolean {
    const value = status?.toLowerCase()
    return value === "queued" || value === "applying"
}
