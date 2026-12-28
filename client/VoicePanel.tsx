import { useEffect, useRef, useState } from "react";
import {
  Play,
  Square,
  RotateCcw,
  LoaderCircle,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import {
  defaults,
  tones,
  voices,
  guidance,
  languages,
  lengths,
  type Settings,
} from "../shared/settings";

export function VoicePanel({
  value,
  change,
  active,
}: {
  value: Settings;
  change: (s: Settings) => void;
  active: boolean;
}) {
  const [playing, setPlaying] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const audio = useRef<AudioContext | null>(null);
  function stop() {
    const ctx = audio.current;
    audio.current = null;
    if (ctx) void ctx.close();
    setPlaying("");
    setLoading(false);
  }
  useEffect(() => {
    if (active) stop();
    return () => {
      void audio.current?.close();
      audio.current = null;
    };
  }, [active]);
  async function preview(voice: string) {
    stop();
    setError("");
    if (playing === voice) return;
    const ctx = new AudioContext();
    audio.current = ctx;
    setPlaying(voice);
    setLoading(true);
    try {
      await ctx.resume();
      const r = await fetch("/preview/" + voice, {
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw Error();
      const samples = new Int16Array(await r.arrayBuffer());
      if (ctx !== audio.current) return;
      const source = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, samples.length, 16000);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
      source.buffer = buffer;
      source.playbackRate.value = value.speed;
      source.connect(ctx.destination);
      source.onended = () => {
        if (ctx === audio.current) stop();
      };
      source.start();
      setLoading(false);
    } catch {
      if (ctx === audio.current) {
        stop();
        setError("Voice preview unavailable. Please try again.");
      }
    }
  }
  const update = (patch: Partial<Settings>) => change({ ...value, ...patch });
  const guide = guidance(value.instructions);
  return (
    <aside className="panel" aria-label="Voice control panel">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2">
          <SlidersHorizontal size={20} />
          Voice controls
        </h2>
        <button
          className="reset"
          onClick={() => {
            stop();
            setError("");
            change(defaults);
          }}
        >
          <RotateCcw size={14} />
          Reset defaults
        </button>
      </div>
      <p className="caption">
        {active
          ? "Changes apply from Aria’s next reply."
          : "Settings are saved in this browser."}
      </p>
      <div className="control">
        <label htmlFor="speed" className="flex justify-between items-center">
          Speed<output>{value.speed.toFixed(1)}×</output>
        </label>
        <input
          type="range"
          id="speed"
          min=".7"
          max="1.3"
          step=".1"
          value={value.speed}
          onChange={(e) => update({ speed: e.target.valueAsNumber })}
        />
        <div className="range-labels flex justify-between">
          <span>0.7×</span>
          <span>1.0×</span>
          <span>1.3×</span>
        </div>
      </div>
      <fieldset className="control">
        <legend>Tone</legend>
        <div className="segment">
          {tones.map((t) => (
            <button
              key={t}
              aria-pressed={value.tone === t}
              onClick={() => update({ tone: t })}
            >
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="control">
        <legend>Voice</legend>
        <div className="flex gap-2">
          {voices.map((v) => (
            <div
              key={v}
              className={"voice " + (value.voice === v ? "chosen" : "")}
            >
              <button
                className="choose"
                aria-pressed={value.voice === v}
                onClick={() => update({ voice: v })}
              >
                <span>{value.voice === v && <Check size={12} />}</span>
                {v}
              </button>
              <button
                title={"Preview " + v}
                aria-label={(playing === v ? "Stop preview " : "Preview ") + v}
                className="preview"
                onClick={() => preview(v)}
              >
                {playing !== v ? (
                  <Play size={13} fill="currentColor" />
                ) : loading ? (
                  <LoaderCircle size={14} className="animate-spin" />
                ) : (
                  <Square size={12} fill="currentColor" />
                )}
              </button>
            </div>
          ))}
        </div>
        {error && (
          <div className="warning" role="alert">
            {error}
          </div>
        )}
      </fieldset>
      <div className="control">
        <label htmlFor="language">Language</label>
        <select
          id="language"
          value={value.language}
          onChange={(e) =>
            update({ language: e.target.value as Settings["language"] })
          }
        >
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </div>
      <fieldset className="control">
        <legend>Reply length</legend>
        <div className="segment">
          {lengths.map((l) => (
            <button
              key={l}
              aria-pressed={value.length === l}
              onClick={() => update({ length: l })}
            >
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="control">
        <label htmlFor="instructions">Custom instructions</label>
        <textarea
          id="instructions"
          maxLength={500}
          rows={3}
          value={value.instructions}
          placeholder="Tell customers about this week’s offer, 10% off orders above ₹999."
          onChange={(e) => update({ instructions: e.target.value })}
        />
        <div
          className={guide.unsupported ? "warning" : "caption"}
          role="status"
        >
          {guide.unsupported
            ? "Not applied. Use a percentage offer, thank customers, use their first name or ask if they need more help. Brand policies always apply."
            : guide.offer
              ? `Offer enabled · ${guide.offer.percent}% off orders ${guide.offer.inclusive ? "from" : "above"} ₹${guide.offer.amount}`
              : value.instructions.trim()
                ? "Guidance enabled. Brand policies always apply."
                : "Offers and service guidance must follow Aura policies."}
        </div>
      </div>
    </aside>
  );
}
