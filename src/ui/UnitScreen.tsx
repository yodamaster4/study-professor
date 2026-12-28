import { getFlash, getQuestion, getUnit, type StudyCard } from "../data/content";
import {
  completeCorrective,
  describeUnit,
  getSession,
  markCardRead,
  startDelayed,
  startDrill,
  startMixed,
} from "../engine/mastery";
import type { ActionResult, Progress } from "../engine/types";
import { StageRail, StudyLineView, stageLabel } from "./bits";
import { SessionPlayer } from "./SessionPlayer";

export function UnitScreen({
  progress,
  unitId,
  now,
  onApply,
  onBack,
  onReviews,
}: {
  progress: Progress;
  unitId: string;
  now: Date;
  onApply: (result: ActionResult) => void;
  onBack: () => void;
  onReviews: () => void;
}) {
  const unit = getUnit(unitId);
  const view = describeUnit(progress, unitId, now);
  const target = { area: "unit" as const, id: unitId };
  const session = getSession(progress, target);
  const record = progress.units[unitId];
  const required = record?.corrective && record.correctiveCardIds.length ? record.correctiveCardIds : unit.cards.map((card) => card.id);
  const nextCard = unit.cards.find((card) => required.includes(card.id) && !record?.cardsRead.includes(card.id));

  return (
    <section>
      <button className="back" type="button" onClick={onBack}>
        Today
      </button>
      <p className="kicker">
        {unit.code} · {unit.weight}
      </p>
      <h1>{unit.name}</h1>
      <p className="muted">{unit.ref}</p>
      <StageRail stage={view.stage} />
      <p className="next-unlock">
        Next unlock: <strong>{view.nextUnlock}</strong>
      </p>
      {view.blockedByReview ? (
        <div className="callout warn">
          <p>{view.dueCount} mastered reviews are due. New material waits until they're cleared.</p>
          <button className="primary" type="button" onClick={onReviews}>
            Review due items
          </button>
        </div>
      ) : null}
      {session && view.outcome ? <p className="callout">{view.outcome.detail}</p> : null}
      {session && !view.blockedByReview ? <SessionPlayer progress={progress} target={target} now={now} onApply={onApply} /> : null}
      {!session && view.outcome ? (
        <div className={view.outcome.passed ? "callout good" : "callout warn"}>
          <p>{view.outcome.detail}</p>
        </div>
      ) : null}
      {!session && !view.blockedByReview && view.stage === "teach" && nextCard ? (
        <Teach card={nextCard} index={required.indexOf(nextCard.id)} total={required.length} corrective={view.corrective} onRead={() => onApply(markCardRead(progress, unitId, nextCard.id, now))} />
      ) : null}
      {!session && !view.blockedByReview && view.stage === "drill" ? (
        <GateAction
          title="Drill"
          detail={`${view.drillTotal} items. Questions stay in their original format, and flashcards have to be answered, not self-rated. Two failed attempts send you back to the missed cards.`}
          label="Start drill"
          onClick={() => onApply(startDrill(progress, unitId, now))}
        />
      ) : null}
      {!session && !view.blockedByReview && view.stage === "mixed" ? (
        <GateAction
          title="Mixed retrieval"
          detail="About two thirds of this unit and one third from earlier mastered units. 90% on first attempts."
          label="Start mixed retrieval"
          onClick={() => onApply(startMixed(progress, unitId, now))}
        />
      ) : null}
      {!session && view.stage === "delayed-wait" ? (
        <div className="callout">
          <p>The delayed check opens {view.checkOpensOn}. Same-day passes don't count as mastery. Reread the cards below if you want.</p>
        </div>
      ) : null}
      {!session && !view.blockedByReview && view.stage === "delayed" && view.correctivePending ? (
        <Corrective ids={view.correctiveItemIds} opensOn={view.checkOpensOn} onDone={() => onApply(completeCorrective(progress, unitId, now))} />
      ) : null}
      {!session && !view.blockedByReview && view.stage === "delayed" && !view.correctivePending ? (
        <GateAction
          title="Delayed check"
          detail="Varied wording, reversed cards, typed command-line recall, and ordered steps. 90%, with every typed command and ordered-step item correct."
          label="Start delayed check"
          onClick={() => onApply(startDelayed(progress, unitId, now))}
        />
      ) : null}
      {view.stage === "locked" ? (
        <div className="callout warn">
          <p>{view.reason}</p>
        </div>
      ) : null}
      {view.stage === "mastered" || view.stage === "needs-review" || view.stage === "delayed-wait" ? <CardList cards={unit.cards} /> : null}
      {view.stage === "needs-review" ? <p className="muted">This unit is mastered, and at least one item is back in review.</p> : null}
      <p className="muted stage-foot">{stageLabel(view.stage)}</p>
    </section>
  );
}

function Teach({ card, index, total, corrective, onRead }: { card: StudyCard; index: number; total: number; corrective: boolean; onRead: () => void }) {
  return (
    <article className="card-block">
      <p className="kicker">{corrective ? "Reread the missed cards" : "Study card"} · {index + 1} of {total}</p>
      <h2>{card.title}</h2>
      {card.lines.map((line, lineIndex) => (
        <StudyLineView key={lineIndex} line={line} />
      ))}
      <button className="primary" type="button" onClick={onRead}>
        I've read this card
      </button>
    </article>
  );
}

function GateAction({ title, detail, label, onClick }: { title: string; detail: string; label: string; onClick: () => void }) {
  return (
    <div className="card-block">
      <h2>{title}</h2>
      <p>{detail}</p>
      <button className="primary" type="button" onClick={onClick}>
        {label}
      </button>
    </div>
  );
}

function Corrective({ ids, opensOn, onDone }: { ids: string[]; opensOn: string | null; onDone: () => void }) {
  return (
    <div className="card-block">
      <h2>Corrective review</h2>
      <p>The full prompts and explanations are below. The next check opens {opensOn}.</p>
      {ids.map((id) => (
        <MissedItem key={id} id={id} />
      ))}
      <button className="primary" type="button" onClick={onDone}>
        I've reviewed these
      </button>
    </div>
  );
}

function MissedItem({ id }: { id: string }) {
  if (id.includes("#")) {
    const flash = getFlash(id);
    return (
      <p>
        <strong>{flash.front}</strong> — {flash.back}
      </p>
    );
  }
  const question = getQuestion(id);
  const answer =
    question.kind === "m"
      ? question.options[0]
      : question.kind === "r"
        ? question.options.slice(0, question.choose).join(" · ")
        : question.kind === "t"
          ? question.accept.join(" or ")
          : question.kind === "o"
            ? question.steps.join(" → ")
            : question.kind === "c"
              ? question.fields.map((field) => `${field.label}: ${field.answer}`).join(" · ")
              : question.kind === "s"
                ? question.items.map((item) => `${item.text} → ${item.category}`).join(" · ")
                : question.pairs.map((pair) => `${pair[0]} → ${pair[1]}`).join(" · ");
  return (
    <div className="miss">
      <p>{question.prompt}</p>
      <p>
        <strong>Answer.</strong> {answer}
      </p>
      <p>{question.explanation}</p>
    </div>
  );
}

function CardList({ cards }: { cards: StudyCard[] }) {
  return (
    <div className="stack">
      {cards.map((card) => (
        <details key={card.id} className="fold">
          <summary>{card.title}</summary>
          {card.lines.map((line, index) => (
            <StudyLineView key={index} line={line} />
          ))}
        </details>
      ))}
    </div>
  );
}
