import { describe, expect, it } from "vitest";
import { blankProgress, saveExamAnswer, startExam, submitExam } from "./mastery";
import { buildExamSpecs, examPassMark, scaledScore } from "./exam";
import { domainsOf } from "../data/content";
import type { Progress } from "./types";

function unlock(track: "c1" | "c2" | "sec"): Progress {
  const progress = blankProgress(new Date(2026, 11, 20));
  for (const domain of domainsOf(track)) {
    if (domain.optional) continue;
    progress.bosses[domain.id] = { passed: true, session: null, outcome: null };
  }
  return progress;
}

describe("exam mode", () => {
  it("builds a 90-question form and scores unanswered items wrong", () => {
    expect(scaledScore(90, 90)).toBe(900);
    expect(scaledScore(0, 90)).toBe(100);
    expect(examPassMark("c1")).toBe(675);
    expect(examPassMark("c2")).toBe(700);
    expect(examPassMark("sec")).toBe(750);
    const specs = buildExamSpecs("c1", "801", 4);
    expect(specs).toHaveLength(90);
    let progress = unlock("c1");
    const started = startExam(progress, "c1", new Date(2026, 11, 20, 12));
    expect(started.ok).toBe(true);
    progress = started.progress;
    expect(progress.exams.c1?.session?.specs).toHaveLength(90);
    expect(progress.exams.c1?.session?.durationMs).toBe(90 * 60 * 1000);
    const submitted = submitExam(progress, "c1", new Date(2026, 11, 20, 12, 10));
    expect(submitted.ok).toBe(true);
    expect(submitted.progress.exams.c1?.session).toBeNull();
    expect(submitted.progress.exams.c1?.outcome?.scaled).toBe(100);
    expect(submitted.progress.exams.c1?.outcome?.detail).toMatch(/estimate/i);
    expect(submitted.progress.exams.c1?.outcome?.domains?.length).toBe(5);
  });

  it("saves an answer without revealing correctness", () => {
    let progress = unlock("c2");
    progress = startExam(progress, "c2", new Date(2026, 11, 20, 12)).progress;
    const saved = saveExamAnswer(progress, "c2", { type: "choice", value: "nope" }, new Date(2026, 11, 20, 12, 1));
    expect(saved.ok).toBe(true);
    expect(saved.progress.exams.c2?.session?.answers[0]).toEqual({ type: "choice", value: "nope" });
    expect(saved.message).not.toMatch(/Correct|Not yet/);
  });
});
