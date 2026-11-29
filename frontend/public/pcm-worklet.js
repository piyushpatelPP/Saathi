class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1600; // 100ms at 16kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
    this.resampleCarry = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channelData = input[0];
    if (!channelData || channelData.length === 0) return true;

    const srcRate = sampleRate;
    if (srcRate === this.targetSampleRate) {
      for (let i = 0; i < channelData.length; i++) {
        const s = Math.max(-1, Math.min(1, channelData[i]));
        this.buffer[this.offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.offset >= this.chunkSamples) {
          const out = this.buffer.slice(0);
          this.port.postMessage(out.buffer, [out.buffer]);
          this.offset = 0;
        }
      }
    } else {
      const ratio = srcRate / this.targetSampleRate;
      let pos = this.resampleCarry;
      while (pos < channelData.length) {
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = channelData[idx];
        const s1 = idx + 1 < channelData.length ? channelData[idx + 1] : s0;
        const interpolated = s0 + (s1 - s0) * frac;
        const clamped = Math.max(-1, Math.min(1, interpolated));
        this.buffer[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
        if (this.offset >= this.chunkSamples) {
          const out = this.buffer.slice(0);
          this.port.postMessage(out.buffer, [out.buffer]);
          this.offset = 0;
        }
        pos += ratio;
      }
      this.resampleCarry = pos - channelData.length;
    }

    return true;
  }
}

registerProcessor("pcm-processor", PcmProcessor);
