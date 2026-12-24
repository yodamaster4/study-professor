import { useState } from "react";
import { exportProgress, importProgress } from "../engine/storage";
import type { Progress, ThemeChoice } from "../engine/types";

export function ProgressScreen({
  progress,
  muted,
  onMuteChange,
  onChange,
}: {
  progress: Progress;
  muted: boolean;
  onMuteChange: (muted: boolean) => void;
  onChange: (progress: Progress) => void;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const accuracy = progress.answered ? `${Math.round((progress.correct / progress.answered) * 100)}%` : "–";
  return (
    <section>
      <h1>Progress</h1>
      <p className="muted">XP and streaks are feedback. They never unlock a unit, a boss, or a mock.</p>
      <div className="stats">
        <Stat label="XP" value={String(progress.xp)} />
        <Stat label="Streak" value={String(progress.streak)} />
        <Stat label="Best streak" value={String(progress.best)} />
        <Stat label="Day streak" value={String(progress.days)} />
        <Stat label="Accuracy" value={accuracy} />
        <Stat label="Answered" value={String(progress.answered)} />
      </div>
      <h2>Sounds</h2>
      <p className="muted">A short chime plays for a correct answer, and a different tone plays for a miss. The first tap unlocks audio on iPhone.</p>
      <div className="segmented">
        <button type="button" className={!muted ? "on" : ""} onClick={() => onMuteChange(false)}>
          Sounds on
        </button>
        <button type="button" className={muted ? "on" : ""} onClick={() => onMuteChange(true)}>
          Muted
        </button>
      </div>
      <h2>Theme</h2>
      <div className="segmented">
        {(["system", "light", "dark"] as ThemeChoice[]).map((theme) => (
          <button key={theme} type="button" className={progress.theme === theme ? "on" : ""} onClick={() => onChange({ ...progress, theme })}>
            {theme}
          </button>
        ))}
      </div>
      <h2>Backup</h2>
      <p>Export a JSON file, then import it on your other device. That is how the iPhone and the laptop share progress.</p>
      <div className="row">
        <button className="primary" type="button" onClick={() => download(exportProgress(progress))}>
          Export progress
        </button>
        <label className="secondary file">
          Import progress
          <input
            type="file"
            accept="application/json"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const result = importProgress(await file.text());
              if (!result.ok) {
                setMessage(result.error);
                return;
              }
              onChange(result.progress);
              setMessage("Progress imported.");
            }}
          />
        </label>
      </div>
      {message ? <p className="callout">{message}</p> : null}
      {progress.migratedFromV2 ? <p className="muted">This browser's older save was kept as seen practice, not as mastered units.</p> : null}
      <p className="fine">Shane's own study app. Not affiliated with CompTIA, TryHackMe, or Professor Messer. Works offline after the first online open.</p>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function download(json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "master-study-progress.json";
  link.click();
  URL.revokeObjectURL(url);
}
