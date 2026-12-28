import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  ArrowLeft,
  ClipboardList,
  RotateCcw,
} from "lucide-react";
import type { LiveView, SavedCall } from "../shared/records";
import { resetDemo } from "./history";
import "./records.css";

export function DemoOrders({
  active,
  cleared,
}: {
  active: boolean;
  cleared: () => void;
}) {
  const [orders, setOrders] = useState<{ id: string; phone: string }[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    fetch("/demo-orders", { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .then((rows) => {
        if (!Array.isArray(rows)) throw Error();
        setOrders(rows);
      })
      .catch(() => setNotice("Could not load samples. Refresh to retry."));
  }, []);
  function reset() {
    try {
      resetDemo();
      cleared();
      setNotice("Original orders restored.");
    } catch {
      setNotice("Reset failed. Allow browser storage and try again.");
    }
  }
  return (
    <details
      className="samples"
      onToggle={() => {
        if (orders.length) setNotice("");
      }}
    >
      <summary>
        <ClipboardList size={16} /> Sample orders <ChevronRight size={15} />
      </summary>
      <div>Order ID · Last four phone digits</div>
      <div className="pair-grid">
        {orders.map((o) => (
          <div key={o.id}>
            {o.id} · <strong>{o.phone}</strong>
          </div>
        ))}
      </div>
      <button disabled={active} onClick={reset}>
        <RotateCcw size={14} />
        Reset demo data
      </button>
      {active && <div>End the call to reset orders.</div>}
      <div role="status">{notice}</div>
    </details>
  );
}

export function Transcript({
  lines,
  partial,
  tools,
  live = false,
}: LiveView & { live?: boolean }) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (live && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines, partial, live]);
  return (
    <section className="paper transcript">
      <h2>{live ? "Live transcript" : "Transcript"}</h2>
      <div className="entries" ref={log} role="log">
        {!lines.length && !partial && (
          <div>{live ? "Waiting for speech…" : "No speech recorded."}</div>
        )}
        {lines.map((line, i) => (
          <div key={i} className="entry">
            <div>
              <strong>{line.speaker}</strong>{" "}
              <time>{new Date(line.at).toLocaleTimeString()}</time>
              {line.ms !== undefined && (
                <span>Response · {(line.ms / 1000).toFixed(2)} s</span>
              )}
              {line.interrupted && <em>Interrupted</em>}
            </div>
            {line.text}
          </div>
        ))}
        {partial && <em>Customer · {partial}</em>}
      </div>
      <div className="tools">
        Tools used · {tools.length ? tools.join(" → ") : "None"}
      </div>
    </section>
  );
}
export function CallHistory({
  calls,
  selected,
  open,
  warning,
}: {
  calls: SavedCall[];
  selected: string;
  open: (id: string) => void;
  warning: string;
}) {
  const call = calls.find((c) => c.record.call_id === selected);
  return (
    <div className="archive">
      {warning && (
        <div role="alert" className="warning">
          {warning}
        </div>
      )}
      {call ? (
        <article key={selected}>
          <button onClick={() => open("history")}>
            <ArrowLeft size={16} /> All calls
          </button>
          <h1>Call record</h1>
          <div>
            {selected} · {new Date(call.started).toLocaleString()}
          </div>
          {call.error && (
            <div role="alert" className="error">
              {call.error}
            </div>
          )}
          <p>{call.record.call_summary}</p>
          {call.handoff && (
            <div className="paper">
              <strong>Human handoff · Simulated</strong>
              <div>
                {call.handoff.customer} · {call.handoff.order}
              </div>
              <div>{call.handoff.reason}</div>
              {call.handoff.summary}
            </div>
          )}
          <div className="detail">
            <Transcript
              lines={call.lines}
              tools={call.record.tools_used}
              partial=""
            />
            <section className="paper">
              <h2>Structured record</h2>
              <pre>{JSON.stringify(call.record, null, 2)}</pre>
            </section>
          </div>
        </article>
      ) : (
        <>
          <h1>Call history</h1>
          <p>
            {calls.length
              ? "Calls saved in this browser, newest first."
              : "No calls saved in this browser yet."}
          </p>
          {calls.map(({ record: r, started }) => (
            <button
              key={r.call_id}
              className="paper row"
              onClick={() => open(r.call_id)}
            >
              <div>
                <strong>{r.call_id}</strong> ·{" "}
                {new Date(started).toLocaleString()}
                <div>{r.call_summary}</div>
              </div>
              <ChevronRight size={18} />
            </button>
          ))}
        </>
      )}
    </div>
  );
}
