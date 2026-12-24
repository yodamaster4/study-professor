import { useEffect, useRef, useState } from "react";
import { getQuestion } from "../data/content";
import { retrievability } from "../engine/fsrs";
import { continueSession, currentSpec, getSession, submitAnswer } from "../engine/mastery";
import { gradeItem, presentItem, type Format, type Presented, type UserInput } from "../engine/present";
import type { ActionResult, Progress, Session, Target } from "../engine/types";
import { playAnswerSound } from "./sound";

function formatLabel(format: Format): string {
  if (format === "o") return "Tap in the right order";
  if (format === "order-typed") return "Type the order";
  if (format === "p") return "Match each item";
  if (format === "t" || format === "flash-typed" || format === "reversed-typed") return "Type the command";
  return "Choose one";
}

export function SessionPlayer({
  progress,
  target,
  now,
  onApply,
}: {
  progress: Progress;
  target: Target;
  now: Date;
  onApply: (result: ActionResult) => void;
}) {
  const session = getSession(progress, target);
  const spec = currentSpec(progress, target);
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [used, setUsed] = useState<number[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(() => Date.now());
  const expired = useRef(false);
  const remaining = session?.kind === "mock" && session.durationMs ? session.durationMs - (tick - new Date(session.startedAt).getTime()) : null;

  useEffect(() => {
    if (remaining === null || remaining > 0 || expired.current || !session || session.phase !== "answer") return;
    expired.current = true;
    playAnswerSound(false);
    onApply(submitAnswer(progress, target, { correct: false, proven: true }, new Date()));
  }, [remaining, session, progress, target, onApply]);

  useEffect(() => {
    setChoice("");
    setText("");
    setUsed([]);
    setPairs({});
  }, [spec?.id, session?.phase, session?.index]);

  useEffect(() => {
    if (session?.kind !== "mock") return;
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session?.kind, session?.startedAt]);

  if (!session || !spec) return null;
  const item = presentItem(spec, session.seed);
  const position = session.kind === "drill" || session.kind === "recall" ? session.cleared.length + 1 : session.index + 1;
  const ready = answerReady(item, choice, text, used, pairs);

  function check() {
    if (!ready || session?.phase !== "answer") return;
    const verdict = gradeItem(item, inputFor(item, choice, text, used, pairs));
    playAnswerSound(verdict.correct);
    onApply(submitAnswer(progress, target, verdict, now));
  }

  return (
    <section className="session" aria-live="polite">
      <div className="session-meta">
        <span>
          {position} / {session.specs.length}
        </span>
        <span>{formatLabel(item.format)}</span>
        {remaining !== null ? <span className={remaining < 60_000 ? "warn-text" : ""}>{formatClock(remaining)}</span> : null}
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (position / session.specs.length) * 100)}%` }} />
      </div>
      {session.kind === "review" && progress.items[item.id]?.fsrs ? (
        <p className="recall">Estimated recall {Math.round(retrievability(progress.items[item.id].fsrs!, now) * 100)}%</p>
      ) : null}
      {sessionNote(session) ? <p className="muted">{sessionNote(session)}</p> : null}
      <h2 className="prompt">
        {item.prompt}
        {item.fromNotes ? <span className="note">From your notes</span> : null}
      </h2>
      {session.phase === "feedback" ? (
        <Feedback item={item} correct={session.lastCorrect === true} onContinue={() => onApply(continueSession(progress, target, now))} />
      ) : (
        <>
          <AnswerFields item={item} choice={choice} text={text} used={used} pairs={pairs} setChoice={setChoice} setText={setText} setUsed={setUsed} setPairs={setPairs} onCheck={check} />
          <button className="primary" type="button" disabled={!ready} onClick={check}>
            Check
          </button>
        </>
      )}
    </section>
  );
}

function Feedback({ item, correct, onContinue }: { item: Presented; correct: boolean; onContinue: () => void }) {
  const explanation = item.id.includes("#") ? item.explanation : explanationWithAnswer(item);
  return (
    <div className={correct ? "feedback good" : "feedback bad"}>
      <p className="feedback-title">{correct ? "Correct" : "Not yet"}</p>
      <p className="answer-label">{item.answerLabel}</p>
      {!correct && item.acceptedForms && item.acceptedForms.length > 1 ? (
        <p className="accepted-forms">Accepted: {item.acceptedForms.join(" · ")}</p>
      ) : null}
      <p className="explanation">{explanation}</p>
      <button className="primary" type="button" onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}

function explanationWithAnswer(item: Presented): string {
  try {
    const question = getQuestion(item.id);
    return question.explanation;
  } catch {
    return item.explanation;
  }
}

function AnswerFields({
  item,
  choice,
  text,
  used,
  pairs,
  setChoice,
  setText,
  setUsed,
  setPairs,
  onCheck,
}: {
  item: Presented;
  choice: string;
  text: string;
  used: number[];
  pairs: Record<string, string>;
  setChoice: (value: string) => void;
  setText: (value: string) => void;
  setUsed: (value: number[]) => void;
  setPairs: (value: Record<string, string>) => void;
  onCheck: () => void;
}) {
  if (item.options) {
    return (
      <div className="options">
        {item.options.map((option) => (
          <button key={option} type="button" className={choice === option ? "option on" : "option"} onClick={() => setChoice(option)}>
            {option}
          </button>
        ))}
      </div>
    );
  }
  if (item.format === "o" && item.bank) {
    const chosen = used.map((index) => item.bank?.[index]).filter((entry): entry is { n: number; text: string } => !!entry);
    return (
      <div>
        <ol className="order-chosen">
          {chosen.length === 0 ? <li className="muted">Tap the steps in order.</li> : chosen.map((entry, index) => <li key={`${entry.n}-${index}`}>{entry.text}</li>)}
        </ol>
        <div className="options">
          {item.bank.map((entry, index) => (
            <button key={`${entry.n}-${entry.text}`} type="button" className="option" disabled={used.includes(index)} onClick={() => setUsed(used.concat(index))}>
              {entry.text}
            </button>
          ))}
        </div>
        {used.length > 0 ? (
          <button className="quiet" type="button" onClick={() => setUsed([])}>
            Reset order
          </button>
        ) : null}
      </div>
    );
  }
  if (item.format === "p" && item.pairs && item.choices) {
    return (
      <div className="pairs">
        {item.pairs.map((pair) => (
          <label key={pair.left}>
            <span>{pair.left}</span>
            <select value={pairs[pair.left] ?? ""} onChange={(event) => setPairs({ ...pairs, [pair.left]: event.target.value })}>
              <option value="">Choose</option>
              {item.choices?.map((choiceText) => (
                <option key={choiceText} value={choiceText}>
                  {choiceText}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    );
  }
  return (
    <>
      {item.commandHint ? <p className="muted command-hint">{item.commandHint}</p> : null}
    <textarea
      className={item.format === "order-typed" ? "typed tall" : "typed"}
      value={text}
      placeholder={item.format === "order-typed" ? "2, 1, 4, 3" : item.typed ? "Type the command" : "Your answer"}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && item.format !== "order-typed") {
          event.preventDefault();
          onCheck();
        }
      }}
    />
    </>
  );
}

function answerReady(item: Presented, choice: string, text: string, used: number[], pairs: Record<string, string>): boolean {
  if (item.options) return choice.length > 0;
  if (item.format === "o") return !!item.bank && used.length === item.bank.length;
  if (item.format === "p") return !!item.pairs && item.pairs.every((pair) => pairs[pair.left]);
  return text.trim().length > 0;
}

function inputFor(item: Presented, choice: string, text: string, used: number[], pairs: Record<string, string>): UserInput {
  if (item.options) return { type: "choice", value: choice };
  if (item.format === "o") return { type: "order", values: used.map((index) => item.bank?.[index]?.text ?? "") };
  if (item.format === "p") return { type: "match", pairs };
  return { type: "text", value: text };
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function sessionNote(session: Session | null): string | null {
  if (!session) return null;
  if (session.kind === "drill") return `${session.cleared.length} cleared in this drill. A miss comes back. Miss an item twice and the attempt fails.`;
  if (session.kind === "mixed") return "First attempts count. 90% unlocks tomorrow's check.";
  if (session.kind === "delayed") return "90% overall, and every typed command or ordered-step item has to be right.";
  if (session.kind === "boss" || session.kind === "mock") return "90% to pass. A miss on mastered material goes back into review.";
  return null;
}
