import WebSocket from "ws";
import * as provider from "./provider";
import { Silence, language, prompts } from "./turns";

export function callSession(
  client: WebSocket,
  service: Pick<typeof provider, "recognize" | "answer" | "speak"> = provider,
) {
  const speech = service.recognize();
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
    closed = true;
    controller.abort();
    silence.pause();
    clearTimeout(deadline);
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
      const text = fixed ?? (await service.answer(history, signal, locale));
      if (signal.aborted) return;
      let first = true;
      await service.speak(text, signal, (bytes) => {
        if (id !== generation || closed) return;
        if (first) {
          first = false;
          emit("speaking");
        }
        timeout(12000);
        client.send(bytes);
      });
      if (signal.aborted) return;
      pending = text;
      ending = goodbye;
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
    silence.listen((bye) => void reply(prompts[locale][bye ? 1 : 0], bye));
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
      const { event, text, language: detected } = JSON.parse(raw.toString());
      switch (event) {
        case "session.begin":
          emit("ready");
          void reply(
            "Hi, I'm Aria from Aura Skincare. How can I help you today?",
          );
          break;
        case "vad.speech_start":
          interrupt();
          emit("listening");
          timeout(60000);
          break;
        case "vad.speech_end":
          timeout(8000);
          emit("thinking");
          break;
        case "transcript.final":
          if (!text?.trim()) {
            listen();
            break;
          }
          silence.customer();
          locale = language(text, detected);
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
    if (pending && raw.toString() === "played:" + generation) {
      history.push({ role: "assistant", content: pending });
      pending = undefined;
      if (ending) {
        emit("ended");
        stop();
        client.close();
      } else listen();
    }
  });
  client.on("close", stop).on("error", stop);
}
