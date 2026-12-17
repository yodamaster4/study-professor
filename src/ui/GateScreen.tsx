import { getDomain, getTrack, type TrackId } from "../data/content";
import { bossLockReason, dueIds, forwardGate, getSession, mockLockReason, outcomeOf, startBoss, startMock, startReview } from "../engine/mastery";
import type { ActionResult, Progress } from "../engine/types";
import { SessionPlayer } from "./SessionPlayer";

export function BossScreen({
  progress,
  domainId,
  now,
  onApply,
  onBack,
  onReviews,
}: {
  progress: Progress;
  domainId: string;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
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
}: {
  progress: Progress;
  trackId: TrackId;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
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
      <h1>Timed mock</h1>
      <p>30 questions in this track's exam proportions. 30 minutes. 90% to pass. A short score sends the weakest units back into review.</p>
      {session ? <SessionPlayer progress={progress} target={target} now={now} onApply={onApply} /> : null}
      {!session && outcome ? <p className={outcome.passed ? "callout good" : "callout warn"}>{outcome.detail}</p> : null}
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
          {progress.mocks[trackId]?.passed ? "Retake the mock" : "Start 30-minute mock"}
        </button>
      ) : null}
    </section>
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
