import type { StudyLine } from "../data/content";
import type { UnitStageView } from "../engine/types";

export function StudyLineView({ line }: { line: StudyLine }) {
  const note = line.fromNotes ? <span className="note">From your notes</span> : null;
  const tip = /^(Tip|Trap):\s*/.exec(line.text);
  if (tip) {
    const kind = tip[1] === "Tip" ? "tip" : "trap";
    return (
      <p className={kind}>
        <strong>{tip[1] === "Tip" ? "Exam tip" : "Common trap"}.</strong> {line.text.slice(tip[0].length)} {note}
      </p>
    );
  }
  const split = line.text.indexOf(" — ");
  if (split > 0) {
    return (
      <p>
        <strong>{line.text.slice(0, split)}</strong> — {line.text.slice(split + 3)} {note}
      </p>
    );
  }
  return (
    <p>
      {line.text} {note}
    </p>
  );
}

const RAIL = [
  { id: "teach", label: "Teach" },
  { id: "drill", label: "Drill" },
  { id: "mixed", label: "Mixed" },
  { id: "delayed", label: "Next day" },
  { id: "mastered", label: "Mastered" },
] as const;

export function StageRail({ stage }: { stage: UnitStageView }) {
  const current = stage === "delayed-wait" ? "delayed" : stage === "needs-review" ? "mastered" : stage === "locked" ? "teach" : stage;
  const index = RAIL.findIndex((step) => step.id === current);
  return (
    <ol className="rail">
      {RAIL.map((step, stepIndex) => {
        const state = stage === "locked" ? "wait" : stepIndex < index ? "done" : stepIndex === index ? "now" : "wait";
        return (
          <li key={step.id} className={state}>
            {step.label}
          </li>
        );
      })}
    </ol>
  );
}

export function stageLabel(stage: UnitStageView): string {
  switch (stage) {
    case "locked":
      return "Locked";
    case "teach":
      return "Teach";
    case "drill":
      return "Drill";
    case "mixed":
      return "Mixed";
    case "delayed":
      return "Delayed check";
    case "delayed-wait":
      return "Opens tomorrow";
    case "mastered":
      return "Mastered";
    case "needs-review":
      return "Needs review";
  }
}
