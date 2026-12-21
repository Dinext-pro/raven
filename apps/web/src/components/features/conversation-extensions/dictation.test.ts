import { describe, expect, it } from "vitest"
import { appendDictation, encodeWave } from "@raven/public/js/conversation_extensions/dictationAudio"

describe("dictation", () => {
    it("encodes mono PCM WAV at 16kHz", () => {
        const wave = new DataView(encodeWave([Float32Array.of(1, 1, 1, -1, -1, -1)], 48000))
        expect(wave.getUint32(0, false)).toBe(0x52494646)
        expect(wave.getUint16(22, true)).toBe(1)
        expect(wave.getUint32(24, true)).toBe(16000)
        expect(wave.getUint16(34, true)).toBe(16)
        expect(wave.getInt16(44, true)).toBe(32767)
        expect(wave.getInt16(46, true)).toBe(-32768)
    })

    it("appends plain text to current draft text", () => {
        expect(appendDictation("Hello @Anna", "  <b>contract</b> ")).toBe("Hello @Anna <b>contract</b>")
    })

    it("preserves a draft unchanged for silence", () => {
        expect(appendDictation("Hello @Anna", "   ")).toBe("Hello @Anna")
    })
})
