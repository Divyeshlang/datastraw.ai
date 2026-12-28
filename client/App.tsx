import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Phone, PhoneOff, Mic, AudioLines, Globe2 } from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/newsreader";
import "./styles.css";
import { startCall, type Status } from "./audio/call";
import type { SupportEvent } from "../shared/support";
import { VoicePanel } from "./VoicePanel";
import { readSettings, saveSettings } from "./preferences";
import type { Settings } from "../shared/settings";
function App() {
  const [result, setResult] = useState<SupportEvent>();
  const [status, setStatus] = useState<Status>("Ready to call");
  const [error, setError] = useState<string>();
  const hangUp = useRef<ReturnType<typeof startCall> | null>(null);
  const [preferences, setPreferences] = useState(readSettings);
  const [saved, setSaved] = useState(true);
  function change(s: Settings) {
    setPreferences(s);
    setSaved(saveSettings(s));
    hangUp.current?.configure(s);
  }
  const active = status !== "Ready to call" && status !== "Call ended";
  function toggle() {
    if (active) return hangUp.current?.();
    setResult(undefined);
    hangUp.current = startCall(
      (state, message) => {
        setStatus(state);
        setError(message);
      },
      setResult,
      preferences,
    );
  }
  return (
    <div className="page">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <svg
            width="43"
            height="43"
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            aria-hidden="true"
          >
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
              <ellipse
                key={angle}
                cx="24"
                cy="14"
                rx="6.6"
                ry="12"
                transform={"rotate(" + angle + " 24 24)"}
              />
            ))}
          </svg>
          <div className="brand">
            Aura<small>SKINCARE</small>
          </div>
        </div>
        <span className="flex items-center gap-2 text-sm font-semibold">
          <AudioLines size={19} />
          Voice support
        </span>
      </header>
      <div className="conversation">
        <main className="flex flex-col items-center justify-center text-center">
          <div className={"orb " + (active ? "active" : "")} aria-hidden="true">
            {[8, 18, 30, 21, 44, 64, 37, 24, 48, 32, 19, 12, 6].map(
              (height, i) => (
                <i
                  key={i}
                  style={{ height, animationDelay: -i * 0.23 + "s" }}
                />
              ),
            )}
          </div>
          <div className="status flex items-center gap-2" role="status">
            <b />
            {status}
          </div>
          <h1>Talk to Aria</h1>
          <p>Aura Skincare’s AI voice assistant</p>
          <button
            onClick={toggle}
            className={
              "flex items-center justify-center gap-3 " + (active ? "end" : "")
            }
          >
            {active ? (
              <>
                <PhoneOff size={19} />
                End Call
              </>
            ) : (
              <>
                <Phone size={19} fill="currentColor" />
                Start Call
              </>
            )}
          </button>
          {error ? (
            <div className="error" role="alert">
              {error}
            </div>
          ) : (
            <div className="hint flex items-center gap-2">
              <Mic size={16} />
              {status === "Connecting"
                ? "Allow microphone access to begin"
                : active
                  ? "Speak naturally, even while Aria is talking"
                  : "Allow microphone access to begin"}
            </div>
          )}
          {result?.type === "order" && (
            <section className="result" aria-live="polite">
              <div className="flex justify-between gap-2">
                <strong>{result.order.id}</strong>
                <strong>{result.order.status}</strong>
              </div>
              <div>
                {result.order.customer} · {result.order.item}
              </div>
              <div>
                ₹{result.order.value.toLocaleString("en-IN")} ·{" "}
                {result.order.payment}
              </div>
              {result.order.status !== "Cancelled" && (
                <div>{result.order.notes}</div>
              )}
            </section>
          )}
          {result?.type === "handoff" && (
            <section className="result" aria-live="polite">
              <strong>Human handoff · Simulated</strong>
              <div>Customer · {result.handoff.customer}</div>
              <div>Order · {result.handoff.order}</div>
              <div>Reason · {result.handoff.reason}</div>
              <div>{result.handoff.summary}</div>
            </section>
          )}
        </main>
        <footer className="flex items-center justify-center gap-3">
          <Globe2 size={17} />
          English <span /> हिन्दी <span /> Hinglish
        </footer>
      </div>
      <div className="settings">
        {!saved && (
          <div className="warning" role="alert">
            Browser storage blocked. Changes will last until refresh.
          </div>
        )}
        <VoicePanel value={preferences} active={active} change={change} />
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
