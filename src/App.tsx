import { useEffect, useState } from "react";
import type { TrackId } from "./data/content";
import { startReview } from "./engine/mastery";
import type { ActionResult } from "./engine/types";
import { BossScreen, ExamScreen, MockScreen, PracticeScreen, ReviewScreen } from "./ui/GateScreen";
import { Path } from "./ui/Path";
import { ProgressScreen } from "./ui/ProgressScreen";
import { Sheets } from "./ui/Sheets";
import { installAudioUnlock, readMuted, writeMuted } from "./ui/sound";
import { Today } from "./ui/Today";
import { UnitScreen } from "./ui/UnitScreen";
import { useProgress } from "./ui/useProgress";

type Tab = "today" | "path" | "sheets" | "progress";
type Screen =
  | { name: Tab }
  | { name: "unit"; unitId: string }
  | { name: "boss"; domainId: string }
  | { name: "mock"; trackId: TrackId }
  | { name: "exam"; trackId: TrackId }
  | { name: "practice" }
  | { name: "review" };

export function App() {
  const { progress, setProgress, now, ready } = useProgress();
  const [screen, setScreen] = useState<Screen>({ name: "today" });
  const [banner, setBanner] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => readMuted());

  useEffect(() => {
    installAudioUnlock();
  }, []);

  if (!ready || !progress) return <p className="boot">Loading Master Study…</p>;

  function apply(result: ActionResult) {
    setProgress(result.progress);
    setBanner(result.ok ? null : result.message);
  }

  function openReviews() {
    if (!progress || progress.reviewSession) {
      setScreen({ name: "review" });
      return;
    }
    const result = startReview(progress, now);
    apply(result);
    if (result.ok) setScreen({ name: "review" });
  }

  const tab: Tab = screen.name === "path" || screen.name === "sheets" || screen.name === "progress" ? screen.name : "today";

  function toggleMute() {
    const next = !muted;
    writeMuted(next);
    setMuted(next);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <span>Master Study</span>
        <button type="button" className="mute" aria-pressed={muted} onClick={toggleMute}>
          {muted ? "Unmute sounds" : "Mute sounds"}
        </button>
      </header>
      <nav className="nav">
        <button type="button" className={tab === "today" ? "on" : ""} onClick={() => setScreen({ name: "today" })}>
          Today
        </button>
        <button type="button" className={tab === "path" ? "on" : ""} onClick={() => setScreen({ name: "path" })}>
          Path
        </button>
        <button type="button" className={tab === "sheets" ? "on" : ""} onClick={() => setScreen({ name: "sheets" })}>
          Sheets
        </button>
        <button type="button" className={tab === "progress" ? "on" : ""} onClick={() => setScreen({ name: "progress" })}>
          Progress
        </button>
      </nav>
      <main className="screen">
        {banner ? <p className="callout warn">{banner}</p> : null}
        {screen.name === "today" ? <Today progress={progress} now={now} onApply={apply} onOpen={setScreen} /> : null}
        {screen.name === "path" ? <Path progress={progress} now={now} onOpen={setScreen} onChange={setProgress} /> : null}
        {screen.name === "sheets" ? <Sheets /> : null}
        {screen.name === "progress" ? <ProgressScreen progress={progress} muted={muted} onMuteChange={(next) => { writeMuted(next); setMuted(next); }} onChange={setProgress} /> : null}
        {screen.name === "unit" ? (
          <UnitScreen progress={progress} unitId={screen.unitId} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} onReviews={openReviews} />
        ) : null}
        {screen.name === "boss" ? (
          <BossScreen progress={progress} domainId={screen.domainId} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} onReviews={openReviews} onPractice={() => setScreen({ name: "practice" })} />
        ) : null}
        {screen.name === "mock" ? (
          <MockScreen progress={progress} trackId={screen.trackId} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} onReviews={openReviews} onPractice={() => setScreen({ name: "practice" })} />
        ) : null}
        {screen.name === "exam" ? (
          <ExamScreen progress={progress} trackId={screen.trackId} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} onReviews={openReviews} onPractice={() => setScreen({ name: "practice" })} />
        ) : null}
        {screen.name === "practice" ? <PracticeScreen progress={progress} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} /> : null}
        {screen.name === "review" ? <ReviewScreen progress={progress} now={now} onApply={apply} onBack={() => setScreen({ name: "today" })} /> : null}
      </main>
    </div>
  );
}
