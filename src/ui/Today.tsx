import { getUnit } from "../data/content";
import { describeHome, dueIds, startReview, type HomeTrack } from "../engine/mastery";
import type { ActionResult, Progress } from "../engine/types";
import { stageLabel } from "./bits";

export function Today({
  progress,
  now,
  onApply,
  onOpen,
}: {
  progress: Progress;
  now: Date;
  onApply: (result: ActionResult) => void;
  onOpen: (screen: { name: "unit"; unitId: string } | { name: "boss"; domainId: string } | { name: "mock"; trackId: HomeTrack["trackId"] } | { name: "review" }) => void;
}) {
  const home = describeHome(progress, now);
  return (
    <section>
      <header className="hero">
        <p className="kicker">Master Study</p>
        <h1>Today</h1>
        <div className="stats">
          <Stat label="XP" value={String(progress.xp)} />
          <Stat label="Streak" value={String(progress.streak)} />
          <Stat label="Day streak" value={String(progress.days)} />
          <Stat label="Best" value={String(progress.best)} />
        </div>
      </header>
      {home.dueCount > 0 ? (
        <article className="feature">
          <p className="kicker">Review gate</p>
          <h2>{home.dueCount} due</h2>
          <p>Overdue reviews from mastered units come first. New units, bosses, and mocks wait until this is clear.</p>
          <button
            className="primary"
            type="button"
            onClick={() => {
              if (progress.reviewSession) {
                onOpen({ name: "review" });
                return;
              }
              const result = startReview(progress, now);
              onApply(result);
              if (result.ok) onOpen({ name: "review" });
            }}
          >
            {progress.reviewSession ? "Continue review" : `Review ${Math.min(15, dueIds(progress, now).length)}`}
          </button>
        </article>
      ) : (
        <p className="callout good">No reviews are due. You can move a track forward.</p>
      )}
      {progress.migratedFromV2 && progress.seenQuestionIds.length > 0 ? (
        <p className="muted">Earlier practice marked {progress.seenQuestionIds.length} questions as seen. None of them were counted as mastered.</p>
      ) : null}
      <div className="stack">
        {home.tracks.map((track) => (
          <TrackCard key={track.trackId} track={track} progress={progress} now={now} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
}

function TrackCard({
  track,
  progress,
  now,
  onOpen,
}: {
  track: HomeTrack;
  progress: Progress;
  now: Date;
  onOpen: (screen: { name: "unit"; unitId: string } | { name: "boss"; domainId: string } | { name: "mock"; trackId: HomeTrack["trackId"] }) => void;
}) {
  const active = track.active;
  let title = "Exam ready";
  let detail = "Every required gate on this track is passed.";
  let action = "Open";
  let go = () => onOpen({ name: "mock", trackId: track.trackId });
  let blocked = false;
  if (active.type === "unit") {
    const unit = getUnit(active.unitId);
    title = `${unit.code} ${unit.name}`;
    detail = active.view.stage === "locked" ? active.view.reason : `${stageLabel(active.view.stage)}. Next: ${active.view.nextUnlock}.`;
    action = active.view.inSession ? "Continue" : active.view.stage === "locked" ? "Why it's locked" : "Continue";
    blocked = active.view.blockedByReview;
    go = () => onOpen({ name: "unit", unitId: active.unitId });
  } else if (active.type === "boss") {
    title = `${active.name} boss`;
    detail = active.reason ?? "15–20 mixed questions from this domain. 90% to pass.";
    action = progress.bosses[active.domainId]?.session ? "Continue boss" : active.ready ? "Start boss" : "Boss locked";
    blocked = !active.ready && dueIds(progress, now).length > 0;
    go = () => onOpen({ name: "boss", domainId: active.domainId });
  } else if (active.type === "mock") {
    title = `${track.short} timed mock`;
    detail = active.reason ?? "30 questions in exam proportions. 30 minutes. 90% to pass.";
    action = progress.mocks[track.trackId]?.session ? "Continue mock" : active.ready ? "Start mock" : "Mock locked";
    go = () => onOpen({ name: "mock", trackId: track.trackId });
  }
  return (
    <article className="track-card">
      <div className="track-top">
        <p className="kicker">{track.short}</p>
        <p className="muted">
          {track.mastered}/{track.total} mastered
          {track.needsReview > 0 ? ` · ${track.needsReview} need review` : ""}
        </p>
      </div>
      <h2>{title}</h2>
      <p>{detail}</p>
      {blocked ? <p className="warn-text">Clear due reviews before this moves forward.</p> : null}
      {track.optionalUnit && !track.optionalUnit.mastered ? (
        <p className="muted">
          Optional {track.optionalUnit.code} {track.optionalUnit.name}
          {track.optionalUnit.ready ? " is open." : " stays locked until SY0-701 is mastered."}
        </p>
      ) : null}
      <button className="primary" type="button" onClick={go}>
        {action}
      </button>
    </article>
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
