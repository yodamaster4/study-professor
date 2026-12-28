import { describe, expect, it } from "vitest";
import { flashcardsOf, units } from "./content";
import { isCommandQuestion } from "../engine/command";
import { buildDelayedSpecs, presentItem } from "../engine/present";
import { buildExamSpecs, examDomainShare } from "../engine/exam";

const PORT = /\b(?:port|ports|tcp|udp)\b|\b(?:20|21|22|23|25|53|67|68|69|80|88|110|123|137|138|139|143|161|162|389|443|445|465|587|993|995|3389|8080|8000)\b/i;

const SERVICE_PORTS = /\b(?:port|ports)\s+(\d{2,5})\b/i;

function hasTransport(text: string): boolean {
  return /\bTCP\b|\bUDP\b/i.test(text);
}

describe("exam-prep rules", () => {
  it("states TCP or UDP on every port mention", () => {
    const misses: string[] = [];
    const consider = (id: string, text: string) => {
      if (!SERVICE_PORTS.test(text) && !/\bport\b.{0,20}\b(?:8000|8080)\b|\b(?:8000|8080)\b.{0,12}\bport\b/i.test(text)) return;
      if (!hasTransport(text)) misses.push(`${id}: ${text.slice(0, 160)}`);
    };
    for (const unit of units) {
      for (const card of unit.cards) {
        card.lines.forEach((line, index) => consider(`${card.id}.${index}`, line.text));
      }
      for (const question of unit.questions) {
        consider(question.id, `${question.prompt} ${question.explanation} ${question.kind === "m" || question.kind === "r" ? question.options.join(" ") : ""}`);
      }
    }
    expect(misses).toEqual([]);
    void PORT;
  });

  it("never stores non-CLI typed questions and never presents typed ordering", () => {
    for (const unit of units) {
      for (const question of unit.questions) {
        if (question.kind === "t") expect(isCommandQuestion(question)).toBe(true);
      }
      for (const spec of buildDelayedSpecs(unit.id, 3)) {
        const presented = presentItem(spec, 3);
        expect(presented.format).not.toBe("order-typed");
        if (presented.typed) {
          if (spec.id.includes("#")) {
            const flash = flashcardsOf(unit.id).find((item) => item.id === spec.id);
            expect(flash).toBeTruthy();
          } else {
            const question = unit.questions.find((item) => item.id === spec.id);
            expect(question?.kind).toBe("t");
          }
        }
      }
    }
  });

  it("keeps CompTIA scenario rate and option-length bias in range", () => {
    for (const track of ["c1", "c2", "sec"] as const) {
      const questions = units.filter((unit) => unit.track === track).flatMap((unit) => unit.questions);
      const scenario = questions.filter((question) =>
        /\b(BEST|FIRST|NEXT|MOST likely|MOST appropriate|technician|A user|A company)\b/i.test(question.prompt) || question.prompt.length > 90,
      );
      expect(scenario.length / questions.length).toBeGreaterThanOrEqual(0.5);
      const choice = questions.filter((question) => question.kind === "m");
      const longest = choice.filter((question) => question.kind === "m" && question.options[0].length > Math.max(...question.options.slice(1).map((option) => option.length)));
      expect(longest.length / choice.length).toBeLessThanOrEqual(0.32);
    }
  });

  it("weights Exam Mode within 2 points of the official blueprint", () => {
    for (const [track, version] of [
      ["c1", "801"],
      ["c2", "801"],
      ["sec", "701"],
      ["sec", "801"],
    ] as const) {
      const specs = buildExamSpecs(track, version, 11);
      expect(specs.length).toBe(90);
      for (const row of examDomainShare(specs, track, version)) {
        expect(Math.abs(row.share - row.weight)).toBeLessThanOrEqual(2);
      }
    }
  });
});
