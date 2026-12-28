import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contentCounts, domains, flashcardsOf, reference, tracks, units } from "./content";

describe("study content", () => {
  it("keeps every unit, study card, flashcard, and question", () => {
    const counts = contentCounts();
    expect(counts).toEqual({
      units: 53,
      cards: 181,
      flashes: 1587,
      questions: 1054,
      notesQ: 134,
      notesL: 228,
      chars: 510177,
    });
    const bytes = readFileSync(fileURLToPath(new URL("./units.json", import.meta.url)));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("59325c357f403ab2b377bb10cbbebbd7b474927484af4b8604eefb62b097e418");
  });

  it("keeps exam-grade wording and the quick reference", () => {
    const mobile = units.find((unit) => unit.id === "c1a");
    expect(mobile?.cards[0].lines[0].text.startsWith("SO-DIMM — Small-outline RAM used in laptops")).toBe(true);
    const ports = units.find((unit) => unit.id === "c1b");
    const https = ports?.questions.find((question) => question.id === "c1b-11");
    expect(https).toMatchObject({ kind: "m" });
    expect(https && https.kind === "m" ? https.options[0] : "").toBe("443");
    const dns = ports?.questions.find((question) => question.prompt.includes("DNS use for normal name queries"));
    expect(dns && dns.kind === "m" ? dns.options[0] : "").toBe("UDP 53");
    expect(reference.ports).toHaveLength(35);
    expect(reference.portsNote).toMatch(/SNMP UDP 161\/162 is Security\+/);
    expect(reference.v8.rows.map((row) => row.change)).toContain("AI coverage");
    expect(reference.troubleshooting).toHaveLength(6);
    expect(reference.attacks).toHaveLength(9);
    expect(tracks.map((track) => track.key)).toEqual(["c1", "c2", "sec", "thm"]);
    expect(domains.filter((domain) => domain.optional).map((domain) => domain.id)).toEqual(["sec:new version"]);
    expect(flashcardsOf("c1a")).toHaveLength(27);
    expect(units.reduce((sum, unit) => sum + unit.questions.length, 0)).toBe(1054);
    const added = units.flatMap((unit) => unit.questions.filter((question) => question.id.includes("-x")));
    expect(added.length).toBeGreaterThanOrEqual(163);
    expect(units.find((unit) => unit.id === "c2i")?.questions.length).toBeGreaterThanOrEqual(60);
    expect(units.find((unit) => unit.id === "s8")?.questions.some((question) => /exam code|SY0-801/.test(question.prompt) && /trivia|weight change/i.test(question.prompt))).toBeFalsy();
  });
});
