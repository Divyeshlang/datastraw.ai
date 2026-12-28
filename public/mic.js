// 40 ms of mono 16-bit PCM per WebSocket frame.
class Microphone extends AudioWorkletProcessor {
  samples = new Int16Array(640);
  index = 0;
  process(inputs) {
    const input = inputs[0]?.[0];
    if (input)
      for (const value of input) {
        this.samples[this.index++] = Math.max(-1, Math.min(1, value)) * 32767;
        if (this.index === this.samples.length) {
          this.port.postMessage(this.samples.buffer);
          this.index = 0;
        }
      }
    return true;
  }
}
registerProcessor("microphone", Microphone);
