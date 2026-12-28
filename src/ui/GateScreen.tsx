import { getDomain, getTrack, type TrackId } from "../data/content";
import { examPassMark } from "../engine/exam";
import {
  bossLockReason,
  dueIds,
  examLockReason,
  forwardGate,
  getSession,
  mockLockReason,
  outcomeOf,
  readinessFor,
  setSecurityVersion,
  startBoss,
  startExam,
  startMock,
  startReview,
} from "../engine/mastery";
import type { ActionResult, Progress } from "../engine/types";
import { DomainBreakdown, ExamOutcome, ExamPlayer } from "./ExamPlayer";
import { SessionPlayer } from "./SessionPlayer";

export function BossScreen({
  progress,
  domainId,
  now,
  onApply,
  onBack,
  onReviews,
  onPractice,
}: {
  progress: Progress;
  domainId: string;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
  onPractice: () => void;
}) {
  const domain = getDomain(domainId);
  const target = { area: "boss" as const, id: domainId };
  const session = getSession(progress, target);
  const reason = bossLockReason(progress, domainId);
  const gate = forwardGate(progress, now);
  const outcome = outcomeOf(progress, target);
  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">{getTrack(domain.track).short}</p>
      <h1>{domain.name} boss</h1>
      <p>15–20 mixed questions from this domain. 90% to pass, then the next domain opens. XP can't skip it.</p>
      {session ? <SessionPlayer progress={progress} target={target} now={now} onApply={onApply} /> : null}
      {!session && outcome ? <p className={outcome.passed ? "callout good" : "callout warn"}>{outcome.detail}</p> : null}
      {!session && outcome ? <DomainBreakdown progress={progress} trackId={domain.track} outcome={outcome} now={now} onApply={onApply} onPractice={onPractice} /> : null}
      {!session && gate ? (
        <div className="callout warn">
          <p>{gate}</p>
          <button className="primary" type="button" onClick={onReviews}>
            Review due items
          </button>
        </div>
      ) : null}
      {!session && !gate && reason ? (
        <div className="callout warn">
          <p>{reason}</p>
        </div>
      ) : null}
      {!session && !gate && !reason ? (
        <button className="primary" type="button" onClick={() => onApply(startBoss(progress, domainId, now))}>
          {progress.bosses[domainId]?.passed ? "Practice the boss again" : "Start domain boss"}
        </button>
      ) : null}
    </section>
  );
}

export function MockScreen({
  progress,
  trackId,
  now,
  onApply,
  onBack,
  onReviews,
  onPractice,
}: {
  progress: Progress;
  trackId: TrackId;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
  onPractice: () => void;
}) {
  const track = getTrack(trackId);
  const target = { area: "mock" as const, id: trackId };
  const session = getSession(progress, target);
  const reason = mockLockReason(progress, trackId);
  const gate = forwardGate(progress, now);
  const outcome = outcomeOf(progress, target);
  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">{track.short}</p>
      <h1>Quick mock</h1>
      <p>30 questions in this track's exam proportions. 30 minutes. 90% to pass this learning check. A short score sends the weakest units back into review. Use Exam Mode for a full 90-question rehearsal.</p>
      {trackId === "sec" ? <VersionToggle progress={progress} onChange={(version) => onApply({ progress: setSecurityVersion(progress, version), ok: true, message: "" })} /> : null}
      {session ? <SessionPlayer progress={progress} target={target} now={now} onApply={onApply} /> : null}
      {!session && outcome ? <p className={outcome.passed ? "callout good" : "callout warn"}>{outcome.detail}</p> : null}
      {!session && outcome ? <DomainBreakdown progress={progress} trackId={trackId} outcome={outcome} now={now} onApply={onApply} onPractice={onPractice} /> : null}
      {!session && gate ? (
        <div className="callout warn">
          <p>{gate}</p>
          <button className="primary" type="button" onClick={onReviews}>
            Review due items
          </button>
        </div>
      ) : null}
      {!session && !gate && reason ? (
        <div className="callout warn">
          <p>{reason}</p>
        </div>
      ) : null}
      {!session && !gate && !reason ? (
        <button className="primary" type="button" onClick={() => onApply(startMock(progress, trackId, now))}>
          {progress.mocks[trackId]?.passed ? "Retake the quick mock" : "Start 30-minute quick mock"}
        </button>
      ) : null}
    </section>
  );
}

export function ExamScreen({
  progress,
  trackId,
  now,
  onApply,
  onBack,
  onReviews,
  onPractice,
}: {
  progress: Progress;
  trackId: TrackId;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
  onPractice: () => void;
}) {
  const track = getTrack(trackId);
  const session = progress.exams?.[trackId]?.session ?? null;
  const reason = examLockReason(progress, trackId);
  const gate = forwardGate(progress, now);
  const outcome = outcomeOf(progress, { area: "exam", id: trackId });
  const ready = readinessFor(progress, trackId);
  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">{track.short}</p>
      <h1>Exam Mode</h1>
      <p>
        Up to 90 questions in 90 minutes, weighted to the official blueprint. PBQ-style items come first. No feedback until the end. Unanswered questions count as wrong. Pass marks: Core 1 675, Core 2 700, Security+ 750. Scaled scores are estimates.
      </p>
      {trackId === "sec" ? <VersionToggle progress={progress} onChange={(version) => onApply({ progress: setSecurityVersion(progress, version), ok: true, message: "" })} /> : null}
      <p className="muted">
        Readiness estimate {ready.predicted} / 900 · pass {examPassMark(trackId)} · {Math.round(ready.masteryRatio * 100)}% of units mastered
        {ready.lastScaled ? ` · last exam ${ready.lastScaled}` : ""}
      </p>
      {session ? <ExamPlayer progress={progress} trackId={trackId} now={now} onApply={onApply} /> : null}
      {!session && outcome ? <ExamOutcome progress={progress} trackId={trackId} now={now} onApply={onApply} onPractice={onPractice} /> : null}
      {!session && gate ? (
        <div className="callout warn">
          <p>{gate}</p>
          <button className="primary" type="button" onClick={onReviews}>
            Review due items
          </button>
        </div>
      ) : null}
      {!session && !gate && reason ? (
        <div className="callout warn">
          <p>{reason}</p>
        </div>
      ) : null}
      {!session && !gate && !reason ? (
        <button className="primary" type="button" onClick={() => onApply(startExam(progress, trackId, now))}>
          {progress.exams?.[trackId]?.passed ? "Retake Exam Mode" : "Start 90-minute Exam Mode"}
        </button>
      ) : null}
    </section>
  );
}

export function PracticeScreen({
  progress,
  now,
  onApply,
  onBack,
}: {
  progress: Progress;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
}) {
  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">Remediation</p>
      <h1>Weak objectives</h1>
      {progress.practiceSession ? <SessionPlayer progress={progress} target={{ area: "practice" }} now={now} onApply={onApply} /> : null}
      {!progress.practiceSession && progress.practiceOutcome ? <p className="callout">{progress.practiceOutcome.detail}</p> : null}
    </section>
  );
}

function VersionToggle({ progress, onChange }: { progress: Progress; onChange: (version: "701" | "801") => void }) {
  const version = progress.securityVersion ?? "801";
  return (
    <div className="segmented" role="tablist" aria-label="Security+ version">
      <button type="button" className={version === "701" ? "on" : ""} onClick={() => onChange("701")}>
        SY0-701
      </button>
      <button type="button" className={version === "801" ? "on" : ""} onClick={() => onChange("801")}>
        SY0-801
      </button>
    </div>
  );
}

export function ReviewScreen({
  progress,
  now,
  onApply,
  onBack,
}: {
  progress: Progress;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
}) {
  const target = { area: "review" as const };
  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">Daily review</p>
      <h1>Due items</h1>
      {progress.reviewSession ? <SessionPlayer progress={progress} target={target} now={now} onApply={onApply} /> : null}
      {!progress.reviewSession && progress.reviewOutcome ? <p className="callout">{progress.reviewOutcome.detail}</p> : null}
      {!progress.reviewSession && dueIds(progress, now).length > 0 ? (
        <button className="primary" type="button" onClick={() => onApply(startReview(progress, now))}>
          Review the next {Math.min(15, dueIds(progress, now).length)}
        </button>
      ) : null}
      {!progress.reviewSession ? (
        <button className="secondary" type="button" onClick={onBack}>
          Back to today
        </button>
      ) : null}
    </section>
  );
}
