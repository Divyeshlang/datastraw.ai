import WebSocket from "ws";
import * as provider from "./provider";
import { OrderTools } from "../tools/orders";
import { Support } from "./support";
import { randomUUID } from "node:crypto";
import { Silence, language, prompts } from "./turns";
import { defaults, settings } from "../../shared/settings";
import { selectedLanguage, greeting, styleReply } from "./style";
import { snapshot, type LiveEvent } from "../../shared/records";
import { outcome } from "./outcome";

export function callSession(
  client: WebSocket,
  service: Pick<typeof provider, "recognize" | "classify" | "speak"> = provider,
  initial = defaults,
) {
  let preferences = settings(initial);
  const speech = service.recognize();
  function publish(event: LiveEvent) {
    if (client.readyState === WebSocket.OPEN)
      client.send(JSON.stringify(event));
  }
  const support = new Support(
    new OrderTools(process.env.SARVAM_API_KEY || randomUUID(), (name) =>
      publish({ type: "tool", name }),
    ),
  );
  let onPlayed: (() => void) | undefined;
  let started = false;
  const history: provider.Message[] = [];
  let locale: keyof typeof prompts = "en";
  const silence = new Silence();
  let generation = 0,
    controller = new AbortController(),
    closed = false;
  let deadline: ReturnType<typeof setTimeout>,
    pending: string | undefined,
    ending = false;
  function emit(type: string, message?: string) {
    if (client.readyState === WebSocket.OPEN)
      client.send(JSON.stringify({ type, id: generation, message }));
  }
  function timeout(ms: number) {
    clearTimeout(deadline);
    deadline = setTimeout(
      () => fail("The voice service timed out. Please start a new call."),
      ms,
    );
  }
  function stop() {
    clearTimeout(deadline);
    if (closed) return;
    closed = true;
    controller.abort();
    silence.pause();
    clearTimeout(limit);
    if (speech.readyState === WebSocket.OPEN)
      speech.send(JSON.stringify({ event: "end" }));
    speech.close();
  }
  function fail(
    message = "The voice service is unavailable. Please try again.",
  ) {
    if (closed) return;
    emit("error", message);
    stop();
    client.close();
  }
  function interrupt() {
    generation++;
    controller.abort();
    silence.pause();
    pending = undefined;
    onPlayed = undefined;
    ending = false;
    emit("clear");
  }
  async function reply(fixed?: string, goodbye = false) {
    interrupt();
    const id = generation;
    controller = new AbortController();
    const { signal } = controller;
    timeout(12000);
    emit("thinking");
    try {
      const spoken = selectedLanguage(preferences, locale);
      if (fixed) support.interruptPrompt();
      const result = fixed
        ? undefined
        : await support.respond(
            history.at(-1)!.content,
            spoken,
            () => service.classify(history, signal),
            signal,
          );
      if (signal.aborted) return;
      if (result) publish({ type: "outcome", info: outcome(support, result) });
      if (result?.event) client.send(JSON.stringify(result.event));
      const applied = snapshot(preferences);
      const text =
        fixed ?? styleReply(result!.text, result!.event, spoken, preferences);
      onPlayed = result?.played;
      let first = true;
      await service.speak(
        text,
        signal,
        (bytes) => {
          if (id !== generation || closed) return;
          if (first) {
            first = false;
            publish({
              type: "speaking",
              id,
              text,
              settings: applied,
              reply: !fixed,
            });
          }
          timeout(12000);
          client.send(bytes);
        },
        preferences,
      );
      if (signal.aborted) return;
      pending = text;
      ending = goodbye || Boolean(result?.handoff);
      emit("drain");
      timeout(45000);
    } catch (error) {
      if (signal.aborted) return;
      const reason = error instanceof Error ? error.message : "";
      fail(
        reason.endsWith("402")
          ? "Voice credits are exhausted. Please contact the demo owner."
          : reason.endsWith("429")
            ? "The voice service is busy. Please try again shortly."
            : /^(Conversation|Speech synthesis) HTTP \d{3}$/.test(reason)
              ? reason + ". Please restart the call."
              : reason === "Empty reply"
                ? "The conversation service returned no reply. Please try again."
                : undefined,
      );
    }
  }
  function listen() {
    clearTimeout(deadline);
    emit("listening");
    silence.listen(
      (bye) =>
        void reply(
          prompts[selectedLanguage(preferences, locale)][bye ? 1 : 0],
          bye,
        ),
    );
  }
  const limit = setTimeout(
    () => fail("Call time limit reached. Please start a new call."),
    15 * 60_000,
  );
  timeout(10000);
  speech.on("error", () => fail()).on("close", () => fail());
  speech.on("message", (raw) => {
    if (closed) return;
    try {
      const {
        event,
        text,
        language: detected,
        end_s,
      } = JSON.parse(raw.toString());
      switch (event) {
        case "session.begin":
          emit("ready");
          void reply(
            greeting(selectedLanguage(preferences, locale), preferences),
          );
          break;
        case "vad.speech_start":
          interrupt();
          emit("listening");
          timeout(60000);
          break;
        case "vad.speech_end":
          timeout(8000);
          emit("speechEnd");
          emit("thinking");
          break;
        case "transcript.partial":
          if (typeof text === "string") publish({ type: "partial", text });
          break;
        case "transcript.final":
          started = true;
          if (!text?.trim()) {
            listen();
            break;
          }
          silence.customer();
          if (!/^[\d०-९ .,-]+$/.test(text)) locale = language(text, detected);
          publish({
            type: "customer",
            text: text.trim(),
            language: { en: "English", hi: "Hindi", mixed: "Hinglish" }[locale],
            end_s,
          });
          history.push({ role: "user", content: text.trim() });
          void reply();
          break;
        case "session.end":
        case "error":
          fail();
      }
    } catch {
      fail();
    }
  });
  client.on("message", (raw, binary) => {
    if (closed) return;
    if (binary) {
      if (speech.readyState === WebSocket.OPEN) speech.send(raw);
      return;
    }
    if (raw.toString().startsWith("settings:")) {
      try {
        preferences = settings(JSON.parse(raw.toString().slice(9)));
      } catch {
        fail("Unable to apply voice settings. Please restart the call.");
      }
      return;
    }
    if (!started && raw.toString().startsWith("receipt:"))
      support.tools.restore(raw.toString().slice(8));
    if (pending && raw.toString() === "played:" + generation) {
      onPlayed?.();
      onPlayed = undefined;
      history.push({ role: "assistant", content: pending });
      pending = undefined;
      if (ending) {
        emit("ended");
        stop();
        // Let the browser stop sending audio and initiate the close handshake.
        // Release the socket even if an older client ignores the ended event.
        deadline = setTimeout(() => {
          if (client.readyState === WebSocket.OPEN)
            client.close(1000, "Call ended");
        }, 2000);
      } else listen();
    }
  });
  client.on("close", stop).on("error", stop);
}
