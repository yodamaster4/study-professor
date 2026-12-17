import { describe, expect, it } from "vitest";
import { domainsOf } from "../data/content";
import { blankProgress, blankUnit, describeUnit, mockLockReason, unlockReason } from "./mastery";
import { exportProgress, importProgress, loadProgress, migrateV2 } from "./storage";

const now = new Date(2026, 11, 17, 12);

describe("progress storage", () => {
  it("migrates v2 mastered ids as seen, not mastered", () => {
    const progress = migrateV2(
      { xp: 40, best: 6, answered: 8, correct: 5, days: 3, lastDay: "2026-12-01", mastered: ["c1a-0", "missing", 4, "c2c-1"] },
      now,
    );
    expect(progress.version).toBe(3);
    expect(progress.xp).toBe(40);
    expect(progress.best).toBe(6);
    expect(progress.seenQuestionIds).toEqual(["c1a-0", "c2c-1"]);
    expect(progress.items["c1a-0"]).toEqual({ seen: true, proven: false });
    expect(progress.items["c1a-0"].fsrs).toBeUndefined();
    expect(Object.values(progress.units)).toHaveLength(0);
    expect(describeUnit(progress, "c1a", now).stage).toBe("teach");
    expect(describeUnit(progress, "c1b", now).stage).toBe("locked");
    expect(progress.migratedFromV2).toBe(true);
  });

  it("prefers an existing v3 save over v2", () => {
    const saved = blankProgress(now);
    saved.units.c1a = { ...blankUnit(), stage: "mastered", masteredOn: "2026-12-02" };
    saved.xp = 80;
    const loaded = loadProgress(JSON.stringify(saved), JSON.stringify({ xp: 1, mastered: ["c1a-0"] }), now);
    expect(loaded.xp).toBe(80);
    expect(loaded.units.c1a.stage).toBe("mastered");
    expect(loaded.seenQuestionIds).toEqual([]);
  });

  it("round-trips export and import without granting mastery from xp", () => {
    const progress = blankProgress(now);
    progress.xp = 5000;
    progress.theme = "dark";
    progress.units.c1a = { ...blankUnit(), stage: "mastered", masteredOn: "2026-12-10", teachRecallDone: true };
    const raw = exportProgress(progress, now);
    const imported = importProgress(raw);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.progress.units.c1a.stage).toBe("mastered");
    expect(imported.progress.theme).toBe("dark");
    expect(imported.progress.xp).toBe(5000);
    expect(describeUnit(imported.progress, "c1b", now).stage).toBe("locked");
    expect(importProgress("{")).toMatchObject({ ok: false });
    expect(importProgress(JSON.stringify({ version: 2, mastered: ["c1a-0"] })).ok).toBe(false);
  });

  it("does not let the optional V8 unit block the Security+ mock", () => {
    const progress = blankProgress(now);
    const required = domainsOf("sec").filter((domain) => !domain.optional);
    for (const domain of required) {
      progress.bosses[domain.id] = { passed: true, session: null, outcome: null };
      for (const unitId of domain.unitIds) progress.units[unitId] = { ...blankUnit(), stage: "mastered", masteredOn: "2026-12-10" };
    }
    expect(mockLockReason(progress, "sec")).toBeNull();
    expect(progress.units.s8).toBeUndefined();
    expect(unlockReason(progress, "s8")).toBeNull();
    expect(describeUnit(progress, "s8", now).stage).toBe("teach");
  });
});
