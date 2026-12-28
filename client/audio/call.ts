import type { SupportEvent } from "../../shared/support";
import { defaults, type Settings } from "../../shared/settings";
import type { LiveView, SavedCall } from "../../shared/records";
import { Journal, speechEnd, audibleFrame } from "../records";
export type Status =
  | "Ready to call"
  | "Connecting"
  | "Listening"
  | "Thinking"
  | "Speaking"
  | "Call ended";
export function startCall(
  update: (status: Status, error?: string) => void,
  support: (event: SupportEvent) => void = () => {},
  initial: Settings = defaults,
  show: (view: LiveView) => void = () => {},
  complete: (call: SavedCall) => void = () => {},
) {
  const journal = new Journal(initial, show);
  let handoff: SavedCall["handoff"];
  let origin: number | undefined, detected: number | undefined;
  let audible: number | undefined;
  let current = initial;
  function configure(value: Settings) {
    current = value;
    if (socket?.readyState === 1)
      socket.send("settings:" + JSON.stringify(value));
  }
  let socket: WebSocket | undefined,
    context: AudioContext | undefined,
    stream: MediaStream | undefined;
  let done = false,
    live = false,
    next = 0,
    drain: number | undefined;
  const sources = new Set<AudioBufferSourceNode>();
  function clear() {
    drain = undefined;
    for (const source of sources) {
      source.onended = null;
      source.stop();
    }
    sources.clear();
    next = 0;
  }
  function end(error?: string) {
    if (done) return;
    done = true;
    if (live) complete({ ...journal.finish(error), handoff });
    clearTimeout(timer);
    clear();
    stream?.getTracks().forEach((track) => track.stop());
    if (error) socket?.close();
    else socket?.close(1000, "Call ended");
    void context?.close();
    update("Call ended", error);
  }
  const timer = setTimeout(
    () =>
      end(
        "Couldn’t connect. Check microphone access and your connection, then retry.",
      ),
    20000,
  );
  function acknowledge() {
    if (drain !== undefined && !sources.size && socket?.readyState === 1) {
      socket.send("played:" + drain);
      journal.played();
      drain = undefined;
    }
  }
  function play(ctx: AudioContext, chunk: ArrayBuffer) {
    const samples = new Int16Array(chunk);
    const audio = ctx.createBuffer(1, samples.length, 16000);
    const out = audio.getChannelData(0);
    for (let i = 0; i < samples.length; i++) out[i] = samples[i] / 32768;
    const source = ctx.createBufferSource();
    source.buffer = audio;
    source.connect(ctx.destination);
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      acknowledge();
    };
    next = Math.max(next, ctx.currentTime + 0.015);
    source.start(next);
    journal.playback(performance.now() + (next - ctx.currentTime) * 1000);
    next += audio.duration;
  }
  async function connect() {
    update("Connecting");
    if (!navigator.mediaDevices?.getUserMedia)
      return end("Microphone access requires HTTPS or localhost in Chrome.");
    const ctx = (context = new AudioContext({ sampleRate: 16000 }));
    await ctx.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    if (done) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    stream.getAudioTracks()[0].onended = () =>
      end("Microphone disconnected. Reconnect it and try again.");
    await ctx.audioWorklet.addModule("/mic.js");
    if (done) return;
    const mic = new AudioWorkletNode(ctx, "microphone");
    ctx.createMediaStreamSource(stream).connect(mic);
    mic.connect(ctx.destination);
    const ws = (socket = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/call?panel=1",
    ));
    ws.binaryType = "arraybuffer";
    ws.onopen = () => {
      configure(current);
      try {
        const receipt = localStorage.getItem("aura.cancelled");
        if (receipt) ws.send("receipt:" + receipt);
      } catch {
        end("Allow site storage so order changes can be saved.");
      }
    };
    mic.port.onmessage = ({ data }) => {
      if (live && ws.readyState === 1) {
        if (ws.bufferedAmount > 64000)
          return end("Connection too slow for audio. Please reconnect.");
        ws.send(data);
        origin ??= performance.now() - data.byteLength / 32;
        if (detected === undefined && audibleFrame(new Int16Array(data)))
          audible = performance.now();
      }
    };
    ws.onclose = ws.onerror = () =>
      end("Call connection lost. Check your network and try again.");
    ws.onmessage = ({ data }) => {
      if (done) return;
      try {
        if (data instanceof ArrayBuffer) return play(ctx, data);
        const event = JSON.parse(data);
        const { type, id, message } = event;
        switch (type) {
          case "speechEnd":
            detected = performance.now();
            break;
          case "customer":
            journal.receive(
              event,
              speechEnd(
                origin,
                event.end_s,
                detected,
                performance.now(),
                audible,
              ),
            );
            audible = undefined;
            detected = undefined;
            break;
          case "partial":
          case "tool":
          case "outcome":
            journal.receive(event);
            break;
          case "order":
          case "handoff":
          case "clearOrder":
            support(event);
            if (type === "handoff") handoff = event.handoff;
            if (type === "order" && event.receipt) {
              try {
                localStorage.setItem("aura.cancelled", event.receipt);
              } catch {
                end(
                  "Order cancelled for this call, but the browser couldn't save the change.",
                );
              }
            }
            break;
          case "ready":
            clearTimeout(timer);
            live = true;
            break;
          case "clear":
            journal.interrupt();
            clear();
            break;
          case "listening":
            detected = undefined;
            journal.receive({ type: "partial", text: "" });
            update("Listening");
            break;
          case "thinking":
            update("Thinking");
            break;
          case "speaking":
            journal.receive(event);
            update("Speaking");
            break;
          case "drain":
            drain = id;
            acknowledge();
            break;
          case "ended":
            end();
            break;
          case "error":
            end(message);
        }
      } catch {
        end("Audio playback failed. Please restart the call.");
      }
    };
  }
  void connect().catch((e) =>
    end(
      e.name === "NotAllowedError"
        ? "Microphone blocked. Allow microphone access in Chrome’s site settings, then try again."
        : e.name === "NotFoundError"
          ? "No microphone found. Connect one and try again."
          : "Can’t start audio. Check your microphone and close other apps using it.",
    ),
  );
  return Object.assign(() => end(), { configure });
}
