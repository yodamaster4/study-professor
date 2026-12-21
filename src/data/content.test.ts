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
      flashes: 1562,
      questions: 927,
      notesQ: 134,
      notesL: 227,
      chars: 308491,
    });
    const bytes = readFileSync(fileURLToPath(new URL("./units.json", import.meta.url)));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe("f7a48adf4d65b580340d5d034b5781488c950563fc101378f5a518f70847802b");
  });

  it("keeps exam-grade wording and the quick reference", () => {
    const mobile = units.find((unit) => unit.id === "c1a");
    expect(mobile?.cards[0].lines[0].text.startsWith("SO-DIMM — Small-outline RAM used in laptops")).toBe(true);
    const ports = units.find((unit) => unit.id === "c1b");
    const https = ports?.questions.find((question) => question.prompt === "Type the port number HTTPS uses (TCP).");
    expect(https).toMatchObject({ kind: "t", accept: ["443"] });
    const dns = ports?.questions.find((question) => question.prompt.includes("DNS use for normal name queries"));
    expect(dns && dns.kind === "m" ? dns.options[0] : "").toBe("UDP 53");
    expect(reference.ports).toHaveLength(35);
    expect(reference.v8.rows.map((row) => row.change)).toContain("AI coverage");
    expect(reference.troubleshooting).toHaveLength(6);
    expect(reference.attacks).toHaveLength(9);
    expect(tracks.map((track) => track.key)).toEqual(["c1", "c2", "sec", "thm"]);
    expect(domains.filter((domain) => domain.optional).map((domain) => domain.id)).toEqual(["sec:new version"]);
    expect(flashcardsOf("c1a")).toHaveLength(27);
    expect(units.reduce((sum, unit) => sum + unit.questions.length, 0)).toBe(927);
    const added = units.flatMap((unit) => unit.questions.filter((question) => question.id.includes("-x")));
    expect(added).toHaveLength(163);
    expect(added.filter((question) => question.kind === "t")).toHaveLength(16);
    expect(units.find((unit) => unit.id === "s8")?.questions.filter((question) => question.id.includes("-x"))).toHaveLength(6);
  });
});
