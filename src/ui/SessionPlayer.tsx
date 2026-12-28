import { useEffect, useRef, useState } from "react";
import { getQuestion } from "../data/content";
import { retrievability } from "../engine/fsrs";
import { continueSession, currentSpec, getSession, submitAnswer } from "../engine/mastery";
import { gradeItem, presentItem, type Format, type Presented, type UserInput } from "../engine/present";
import type { ActionResult, Progress, Session, Target } from "../engine/types";
import { playAnswerSound } from "./sound";

export function formatLabel(format: Format): string {
  if (format === "o") return "Tap in the right order";
  if (format === "p") return "Match each item";
  if (format === "r") return "Choose all that apply";
  if (format === "c") return "Complete the configuration";
  if (format === "s") return "Sort each item";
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
  const [choices, setChoices] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [used, setUsed] = useState<number[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<Record<string, string>>({});
  const [sorted, setSorted] = useState<Record<string, string>>({});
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
    setChoices([]);
    setText("");
    setUsed([]);
    setPairs({});
    setConfig({});
    setSorted({});
  }, [spec?.id, session?.phase, session?.index]);

  useEffect(() => {
    if (session?.kind !== "mock") return;
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [session?.kind, session?.startedAt]);

  if (!session || !spec) return null;
  const item = presentItem(spec, session.seed);
  const position = session.kind === "drill" || session.kind === "recall" ? session.cleared.length + 1 : session.index + 1;
  const ready = answerReady(item, choice, choices, text, used, pairs, config, sorted);

  function check() {
    if (!ready || session?.phase !== "answer") return;
    const verdict = gradeItem(item, inputFor(item, choice, choices, text, used, pairs, config, sorted));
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
      <QuestionBody item={item} />
      {session.phase === "feedback" ? (
        <Feedback item={item} correct={session.lastCorrect === true} onContinue={() => onApply(continueSession(progress, target, now))} />
      ) : (
        <>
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
            onCheck={check}
          />
          <button className="primary" type="button" disabled={!ready} onClick={check}>
            Check
          </button>
        </>
      )}
    </section>
  );
}

export function QuestionBody({ item }: { item: Presented }) {
  return (
    <>
      {item.exhibit ? <ExhibitView exhibit={item.exhibit} /> : null}
      <h2 className="prompt">
        {item.prompt}
        {item.fromNotes ? <span className="note">From your notes</span> : null}
      </h2>
    </>
  );
}

export function ExhibitView({ exhibit }: { exhibit: { kind: "text" | "svg"; title?: string; body: string } }) {
  return (
    <figure className="exhibit">
      {exhibit.title ? <figcaption>{exhibit.title}</figcaption> : null}
      {exhibit.kind === "svg" ? <div className="exhibit-svg" dangerouslySetInnerHTML={{ __html: exhibit.body }} /> : <pre>{exhibit.body}</pre>}
    </figure>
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

export function AnswerFields({
  item,
  choice,
  choices,
  text,
  used,
  pairs,
  config,
  sorted,
  setChoice,
  setChoices,
  setText,
  setUsed,
  setPairs,
  setConfig,
  setSorted,
  onCheck,
}: {
  item: Presented;
  choice: string;
  choices: string[];
  text: string;
  used: number[];
  pairs: Record<string, string>;
  config: Record<string, string>;
  sorted: Record<string, string>;
  setChoice: (value: string) => void;
  setChoices: (value: string[]) => void;
  setText: (value: string) => void;
  setUsed: (value: number[]) => void;
  setPairs: (value: Record<string, string>) => void;
  setConfig: (value: Record<string, string>) => void;
  setSorted: (value: Record<string, string>) => void;
  onCheck: () => void;
}) {
  if (item.format === "r" && item.options) {
    return (
      <div className="options">
        <p className="muted">Choose {item.choose ?? 2}.</p>
        {item.options.map((option) => {
          const on = choices.includes(option);
          return (
            <button
              key={option}
              type="button"
              className={on ? "option on" : "option"}
              onClick={() => {
                if (on) setChoices(choices.filter((value) => value !== option));
                else if (choices.length < (item.choose ?? 2)) setChoices(choices.concat(option));
              }}
            >
              {option}
            </button>
          );
        })}
      </div>
    );
  }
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
  if (item.format === "c" && item.fields) {
    return (
      <div className="pairs">
        {item.fields.map((field) => (
          <label key={field.id}>
            <span>{field.label}</span>
            <select value={config[field.id] ?? ""} onChange={(event) => setConfig({ ...config, [field.id]: event.target.value })}>
              <option value="">Choose</option>
              {field.options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    );
  }
  if (item.format === "s" && item.sortItems && item.categories) {
    const buckets = item.categories.concat(item.unused && item.unused.length > 0 ? ["Unused"] : []);
    return (
      <div className="pairs">
        {item.sortItems.map((row) => (
          <label key={row.text}>
            <span>{row.text}</span>
            <select value={sorted[row.text] ?? ""} onChange={(event) => setSorted({ ...sorted, [row.text]: event.target.value })}>
              <option value="">Choose</option>
              {buckets.map((category) => (
                <option key={category} value={category}>
                  {category}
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
        className="typed"
        value={text}
        placeholder={item.typed ? "Type the command" : "Your answer"}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onCheck();
          }
        }}
      />
    </>
  );
}

export function answerReady(
  item: Presented,
  choice: string,
  choices: string[],
  text: string,
  used: number[],
  pairs: Record<string, string>,
  config: Record<string, string>,
  sorted: Record<string, string>,
): boolean {
  if (item.format === "r") return choices.length === (item.choose ?? 2);
  if (item.options) return choice.length > 0;
  if (item.format === "o") return !!item.bank && used.length === item.bank.length;
  if (item.format === "p") return !!item.pairs && item.pairs.every((pair) => pairs[pair.left]);
  if (item.format === "c") return !!item.fields && item.fields.every((field) => config[field.id]);
  if (item.format === "s") return !!item.sortItems && item.sortItems.every((row) => sorted[row.text]);
  return text.trim().length > 0;
}

export function inputFor(
  item: Presented,
  choice: string,
  choices: string[],
  text: string,
  used: number[],
  pairs: Record<string, string>,
  config: Record<string, string>,
  sorted: Record<string, string>,
): UserInput {
  if (item.format === "r") return { type: "choices", values: choices };
  if (item.options) return { type: "choice", value: choice };
  if (item.format === "o") return { type: "order", values: used.map((index) => item.bank?.[index]?.text ?? "") };
  if (item.format === "p") return { type: "match", pairs };
  if (item.format === "c") return { type: "config", values: config };
  if (item.format === "s") return { type: "sort", values: sorted };
  return { type: "text", value: text };
}

export function formatClock(ms: number): string {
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
  if (session.kind === "practice") return "Remediation practice from missed objectives. Learning mode: you see the explanation after each item.";
  return null;
}
