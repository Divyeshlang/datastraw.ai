import { ChevronRight, PhoneCall, CircleCheck } from "lucide-react";
import type { SavedCall } from "../shared/records";
import { callMetrics, reasonLabel } from "./callMetrics";
import "./dashboard.css";

type Props = {
  calls: SavedCall[];
  open: (id: string) => void;
  loading: boolean;
  warning: string;
};
export function Dashboard({ calls, open, loading, warning }: Props) {
  const { total, resolved, share, reasons, followUp } = callMetrics(calls);
  return (
    <div className="archive dashboard">
      <h1>Manager dashboard</h1>
      {warning && (
        <div className="warning" role="alert">
          {warning}
        </div>
      )}
      {loading ? (
        <p role="status">Loading call history…</p>
      ) : warning && !total ? null : (
        <>
          <p>
            {total
              ? "Based on calls in this browser."
              : "End a call to see its results here. Calls are saved in this browser."}
          </p>
          <div className="overview">
            <div className="metrics">
              <section className="paper metric">
                <h2>
                  <PhoneCall size={17} /> Calls handled
                </h2>
                <strong>{total}</strong>
              </section>
              <section className="paper metric">
                <h2>
                  <CircleCheck size={17} /> Share resolved
                </h2>
                <strong>
                  {share === null
                    ? "—"
                    : share.toLocaleString("en", {
                        style: "percent",
                        maximumFractionDigits: 1,
                      })}
                </strong>
                {total > 0 && (
                  <div>
                    {resolved} of {total} calls
                  </div>
                )}
              </section>
              <section className="paper reasons">
                <h2>Top reasons</h2>
                {total === 0 ? (
                  "No call reasons yet."
                ) : (
                  <ol>
                    {reasons.map(({ reason, count }) => (
                      <li key={reason}>
                        <div className="flex justify-between gap-2">
                          {reason}
                          <strong>{count}</strong>
                        </div>
                        <div className="track" aria-hidden="true">
                          <div style={{ width: (100 * count) / total + "%" }} />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
            <section className="paper follow-up">
              <h2>
                Calls needing follow-up <span>{followUp.length}</span>
              </h2>
              {followUp.length === 0
                ? "No calls need follow-up."
                : followUp.map(({ record: r, started }) => {
                    const handoff =
                      r.handed_off_to_human ||
                      r.resolution_status === "HANDED_OFF";
                    return (
                      <button key={r.call_id} onClick={() => open(r.call_id)}>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <strong>{reasonLabel(r.customer_intent)}</strong>
                            <span
                              className={handoff ? "handoff" : "unresolved"}
                            >
                              {handoff ? "Human handoff" : "Unresolved"}
                            </span>
                          </div>
                          <div className="summary">{r.call_summary}</div>
                          <time>
                            {new Date(started).toLocaleString()} · {r.call_id}
                          </time>
                        </div>
                        <ChevronRight size={17} />
                      </button>
                    );
                  })}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
