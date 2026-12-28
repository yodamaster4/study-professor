import { useEffect, useMemo, useState } from "react";
import { getTrack, type TrackId } from "../data/content";
import { examPassMark } from "../engine/exam";
import {
  flagExamItem,
  jumpExam,
  outcomeOf,
  reviewExam,
  saveAndJumpExam,
  saveExamAnswer,
  startRemediation,
  submitExam,
} from "../engine/mastery";
import { presentItem } from "../engine/present";
import type { ActionResult, Progress, StoredAnswer } from "../engine/types";
import { AnswerFields, ExhibitView, answerReady, formatClock, formatLabel, inputFor } from "./SessionPlayer";

export function ExamPlayer({
  progress,
  trackId,
  now,
  onApply,
}: {
  progress: Progress;
  trackId: TrackId;
  now: Date;
  onApply: (result: ActionResult) => void;
}) {
  const session = progress.exams?.[trackId]?.session ?? null;
  const spec = session ? session.specs[session.index] : null;
  const stored = session ? session.answers[session.index] : null;
  const [choice, setChoice] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [used, setUsed] = useState<number[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<Record<string, string>>({});
  const [sorted, setSorted] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(() => Date.now());

  const remaining = session ? session.durationMs - (tick - new Date(session.startedAt).getTime()) : null;

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session?.startedAt]);

  useEffect(() => {
    if (!session || remaining === null || remaining > 0) return;
    onApply(submitExam(progress, trackId, new Date()));
  }, [remaining, session, progress, trackId, onApply]);

  useEffect(() => {
    setChoice(stored?.type === "choice" ? stored.value : "");
    setChoices(stored?.type === "choices" ? stored.values : []);
    setText(stored?.type === "text" ? stored.value : "");
    setUsed([]);
    setPairs(stored?.type === "match" ? stored.pairs : {});
    setConfig(stored?.type === "config" ? stored.values : {});
    setSorted(stored?.type === "sort" ? stored.values : {});
  }, [session?.index, spec?.id]);

  const item = useMemo(() => (session && spec ? presentItem(spec, session.seed) : null), [session, spec]);
  if (!session || !spec || !item) return null;

  if (session.phase === "review") {
    const unanswered = session.answers.filter((answer) => !answer).length;
    const flagged = session.flags.filter(Boolean).length;
    return (
      <section className="session">
        <h2>Review before you submit</h2>
        <p>
          {unanswered} unanswered {unanswered === 1 ? "question counts" : "questions count"} as wrong. {flagged} flagged for review.
        </p>
        <div className="palette">
          {session.specs.map((row, index) => (
            <button
              key={`${row.id}-${index}`}
              type="button"
              className={`pal ${session.answers[index] ? "done" : ""} ${session.flags[index] ? "flag" : ""}`}
              onClick={() => onApply(jumpExam(progress, trackId, index))}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <button className="primary" type="button" onClick={() => onApply(submitExam(progress, trackId, now))}>
          Submit exam
        </button>
        <button className="secondary" type="button" onClick={() => onApply(jumpExam(progress, trackId, session.index))}>
          Return to questions
        </button>
      </section>
    );
  }

  const ready = answerReady(item, choice, choices, text, used, pairs, config, sorted);

  function save() {
    if (!ready || !item) return;
    onApply(saveExamAnswer(progress, trackId, inputFor(item, choice, choices, text, used, pairs, config, sorted) as StoredAnswer, now));
  }

  return (
    <section className="session">
      <div className="session-meta">
        <span>
          {session.index + 1} / {session.specs.length}
        </span>
        <span>{formatLabel(item.format)}</span>
        {remaining !== null ? <span className={remaining < 60_000 ? "warn-text" : ""}>{formatClock(remaining)}</span> : null}
      </div>
      <div className="palette" aria-label="Question palette">
        {session.specs.map((row, index) => (
          <button
            key={`${row.id}-${index}`}
            type="button"
            className={`pal ${index === session.index ? "now" : ""} ${session.answers[index] ? "done" : ""} ${session.flags[index] ? "flag" : ""}`}
            onClick={() => {
              const answer = ready && item ? (inputFor(item, choice, choices, text, used, pairs, config, sorted) as StoredAnswer) : null;
              onApply(saveAndJumpExam(progress, trackId, answer, index, now));
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
      {item.exhibit ? <ExhibitView exhibit={item.exhibit} /> : null}
      <h2 className="prompt">{item.prompt}</h2>
      <AnswerFields
        item={item}
        choice={choice}
        choices={choices}
        text={text}
        used={used}
        pairs={pairs}
        config={config}
        sorted={sorted}
        setChoice={setChoice}
        setChoices={setChoices}
        setText={setText}
        setUsed={setUsed}
        setPairs={setPairs}
        setConfig={setConfig}
        setSorted={setSorted}
        onCheck={save}
      />
      <div className="exam-actions">
        <button className="secondary" type="button" onClick={() => onApply(flagExamItem(progress, trackId))}>
          {session.flags[session.index] ? "Unflag" : "Flag for review"}
        </button>
        <button className="secondary" type="button" disabled={session.index === 0} onClick={() => onApply(jumpExam(progress, trackId, session.index - 1))}>
          Previous
        </button>
        <button
          className="primary"
          type="button"
          disabled={!ready}
          onClick={() => {
            const answer = inputFor(item, choice, choices, text, used, pairs, config, sorted) as StoredAnswer;
            if (session.index < session.specs.length - 1) onApply(saveAndJumpExam(progress, trackId, answer, session.index + 1, now));
            else {
              const saved = saveExamAnswer(progress, trackId, answer, now);
              onApply(saved);
              if (saved.ok) onApply(reviewExam(saved.progress, trackId));
            }
          }}
        >
          {session.index < session.specs.length - 1 ? "Save and next" : "Save and review"}
        </button>
        <button className="secondary" type="button" onClick={() => onApply(reviewExam(progress, trackId))}>
          Review and submit
        </button>
      </div>
      <p className="muted">Exam Mode gives no feedback until you submit. You can jump back and forth and change answers.</p>
    </section>
  );
}

export function ExamOutcome({
  progress,
  trackId,
  now,
  onApply,
  onPractice,
}: {
  progress: Progress;
  trackId: TrackId;
  now: Date;
  onApply: (result: ActionResult) => void;
  onPractice: () => void;
}) {
  const outcome = outcomeOf(progress, { area: "exam", id: trackId });
  if (!outcome) return null;
  return (
    <div className={outcome.passed ? "callout good" : "callout warn"}>
      <p>
        <strong>Estimated scaled score {outcome.scaled ?? "–"} / 900.</strong> Official pass mark {outcome.passMark ?? examPassMark(trackId)}.
      </p>
      <p>{outcome.detail}</p>
      {outcome.domains ? (
        <table>
          <thead>
            <tr>
              <th>Domain</th>
              <th>Weight</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            {outcome.domains.map((domain) => (
              <tr key={domain.id}>
                <td>{domain.name}</td>
                <td>{domain.weight}%</td>
                <td>
                  {domain.correct}/{domain.total} ({domain.percent}%)
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {outcome.weakObjectives && outcome.weakObjectives.length > 0 ? (
        <>
          <p>Weakest objectives: {outcome.weakObjectives.slice(0, 8).join(", ")}</p>
          <button
            className="primary"
            type="button"
            onClick={() => {
              const result = startRemediation(progress, trackId, outcome.weakObjectives ?? [], now);
              onApply(result);
              if (result.ok) onPractice();
            }}
          >
            Remediate weak domains
          </button>
        </>
      ) : null}
    </div>
  );
}

export function DomainBreakdown({
  progress,
  trackId,
  outcome,
  now,
  onApply,
  onPractice,
}: {
  progress: Progress;
  trackId: TrackId;
  outcome: { domains?: { id: string; name: string; weight: number; correct: number; total: number; percent: number }[]; weakObjectives?: string[] } | null;
  now: Date;
  onApply: (result: ActionResult) => void;
  onPractice: () => void;
}) {
  if (!outcome?.domains) return null;
  return (
    <div className="callout">
      <p>
        <strong>Domain and objective breakdown</strong>
      </p>
      <ul>
        {outcome.domains.map((domain) => (
          <li key={domain.id}>
            {domain.name}: {domain.correct}/{domain.total} ({domain.percent}%) · exam weight {domain.weight}%
          </li>
        ))}
      </ul>
      {outcome.weakObjectives && outcome.weakObjectives.length > 0 ? (
        <button
          className="primary"
          type="button"
          onClick={() => {
            const result = startRemediation(progress, trackId, outcome.weakObjectives ?? [], now);
            onApply(result);
            if (result.ok) onPractice();
          }}
        >
          Remediate weak domains
        </button>
      ) : null}
    </div>
  );
}

void getTrack;
