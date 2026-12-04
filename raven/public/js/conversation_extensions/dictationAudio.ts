const WAVE_RATE = 16000

export function encodeWave(chunks: Float32Array[], sampleRate: number): ArrayBuffer {
    const samples = new Float32Array(chunks.reduce((length, chunk) => length + chunk.length, 0))
    let offset = 0
    for (const chunk of chunks) {
        samples.set(chunk, offset)
        offset += chunk.length
    }

    const stride = sampleRate / WAVE_RATE
    const length = Math.floor(samples.length / stride)
    const buffer = new ArrayBuffer(44 + length * 2)
    const wave = new DataView(buffer)
    wave.setUint32(0, 0x52494646)
    wave.setUint32(4, buffer.byteLength - 8, true)
    wave.setUint32(8, 0x57415645)
    wave.setUint32(12, 0x666d7420)
    wave.setUint32(16, 16, true)
    wave.setUint16(20, 1, true)
    wave.setUint16(22, 1, true)
    wave.setUint32(24, WAVE_RATE, true)
    wave.setUint32(28, WAVE_RATE * 2, true)
    wave.setUint16(32, 2, true)
    wave.setUint16(34, 16, true)
    wave.setUint32(36, 0x64617461)
    wave.setUint32(40, length * 2, true)

    for (let index = 0; index < length; index++) {
        const start = Math.floor(index * stride)
        const end = Math.max(start + 1, Math.floor((index + 1) * stride))
        let total = 0
        for (let sample = start; sample < end; sample++) total += samples[sample]
        const value = Math.max(-1, Math.min(1, total / (end - start)))
        wave.setInt16(44 + index * 2, value * (value >= 0 ? 32767 : 32768), true)
    }
    return buffer
}

export function appendDictation(draft: string, transcript: string): string {
    const text = transcript.trim()
    if (!text) return draft
    return draft && !/\s$/.test(draft) ? draft + " " + text : draft + text
}

export function waveBase64(chunks: Float32Array[], sampleRate: number): string {
    const bytes = new Uint8Array(encodeWave(chunks, sampleRate))
    let binary = ""
    for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
    }
    return btoa(binary)
}
