import { describe, expect, it } from "vitest";
import { allItemIds, domainsOf, getUnit } from "../data/content";
import { FsrsState } from "./fsrs";
import {
  blankProgress,
  bossLockReason,
  completeCorrective,
  continueSession,
  currentSpec,
  describeUnit,
  dueIds,
  getSession,
  markCardRead,
  nextUnlockLabel,
  startBoss,
  startDelayed,
  startDrill,
  startMixed,
  startMock,
  startReview,
  submitAnswer,
  unlockReason,
} from "./mastery";
import { buildMixedSpecs, gradeItem, isTypedFormat, presentItem, type ItemSpec } from "./present";
import type { Progress, Target } from "./types";

const on = (day: number, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute);

function must(result: { ok: boolean; message: string; progress: Progress }): Progress {
  if (!result.ok) throw new Error(result.message);
  return result.progress;
}

function pump(progress: Progress, target: Target, now: Date, correct: (spec: ItemSpec, index: number) => boolean): Progress {
  let current = progress;
  let index = 0;
  for (let guard = 0; guard < 8000; guard++) {
    const session = getSession(current, target);
    const spec = currentSpec(current, target);
    if (!session || !spec || session.phase !== "answer") break;
    const submitted = submitAnswer(current, target, { correct: correct(spec, index), proven: true }, now);
    if (!submitted.ok) throw new Error(submitted.message);
    const continued = continueSession(submitted.progress, target, now);
    if (!continued.ok) throw new Error(continued.message);
    current = continued.progress;
    index += 1;
    if (!getSession(current, target)) break;
  }
  return current;
}

function clearDue(progress: Progress, now: Date): Progress {
  let current = progress;
  for (let guard = 0; guard < 30 && dueIds(current, now).length > 0; guard++) {
    current = pump(must(startReview(current, now)), { area: "review" }, now, () => true);
  }
  return current;
}

function readAndRecall(progress: Progress, unitId: string, now: Date): Progress {
  const unit = getUnit(unitId);
  const record = progress.units[unitId];
  const cards = record?.corrective && record.correctiveCardIds.length ? record.correctiveCardIds : unit.cards.map((card) => card.id);
  let current = progress;
  for (const cardId of cards) {
    if (current.units[unitId]?.cardsRead.includes(cardId)) continue;
    current = must(markCardRead(current, unitId, cardId, now));
  }
  expect(getSession(current, { area: "unit", id: unitId })?.kind).toBe("recall");
  current = pump(current, { area: "unit", id: unitId }, now, () => true);
  expect(current.units[unitId].stage).toBe("drill");
  return current;
}

function passDrill(progress: Progress, unitId: string, now: Date): Progress {
  let current = must(startDrill(progress, unitId, now));
  current = pump(current, { area: "unit", id: unitId }, now, () => true);
  expect(current.units[unitId].stage).toBe("mixed");
  expect(current.units[unitId].outcome?.code).toBe("drill-pass");
  return current;
}

function passMixed(progress: Progress, unitId: string, now: Date): Progress {
  let current = must(startMixed(progress, unitId, now));
  current = pump(current, { area: "unit", id: unitId }, now, () => true);
  expect(current.units[unitId].stage).toBe("delayed");
  expect(current.units[unitId].outcome?.code).toBe("mixed-pass");
  return current;
}

function masterUnit(progress: Progress, unitId: string, opened: Date): { progress: Progress; masteredOn: Date } {
  let current = passMixed(passDrill(readAndRecall(progress, unitId, opened), unitId, opened), unitId, opened);
  const opens = current.units[unitId].checkOpensOn ?? "";
  const [year, month, day] = opens.split("-").map(Number);
  const later = new Date(year, month - 1, day, 12);
  current = clearDue(current, later);
  current = pump(must(startDelayed(current, unitId, later)), { area: "unit", id: unitId }, later, () => true);
  expect(current.units[unitId].stage).toBe("mastered");
  return { progress: current, masteredOn: later };
}

describe("mastery gates", () => {
  it("locks the path until a later-day delayed check is passed", () => {
    const opened = on(17);
    expect(describeUnit(blankProgress(opened), "c1a", opened).stage).toBe("teach");
    expect(describeUnit(blankProgress(opened), "c1b", opened).reason).toMatch(/Master 1\.0/);
    expect(nextUnlockLabel("c1a")).toMatch(/Mobile devices domain boss/);

    const taught = readAndRecall(blankProgress(opened), "c1a", opened);
    const early = startDrill(blankProgress(opened), "c1a", opened);
    expect(early.ok).toBe(false);

    let progress = passDrill(taught, "c1a", opened);
    const target: Target = { area: "unit", id: "c1a" };
    const mixed = must(startMixed(progress, "c1a", opened));
    const total = getSession(mixed, target)?.specs.length ?? 0;
    const minimum = Math.ceil((total * 9) / 10);
    const failed = pump(mixed, target, opened, (_spec, index) => index < minimum - 1);
    expect(failed.units.c1a.outcome?.code).toBe("mixed-fail");
    expect(failed.units.c1a.stage).toBe("drill");
    expect(failed.units.c1a.drillFocusIds?.length).toBe(total - (minimum - 1));

    const passed = pump(mixed, target, opened, (_spec, index) => index < minimum);
    expect(passed.units.c1a.outcome?.code).toBe("mixed-pass");
    expect(passed.units.c1a.checkOpensOn).toBe("2026-12-18");
    expect(startDelayed(passed, "c1a", on(17, 23)).ok).toBe(false);
    expect(startDelayed(passed, "c1a", on(17, 23)).message).toMatch(/Same-day/);

    progress = clearDue(passed, on(18));
    const delayed = must(startDelayed(progress, "c1a", on(18)));
    const specs = getSession(delayed, target)?.specs ?? [];
    const typed = specs.filter((spec) => isTypedFormat(spec.format));
    expect(typed.length).toBeGreaterThan(0);
    expect(specs.some((spec) => spec.format === "order-typed" || spec.format === "t")).toBe(true);
    const typedMiss = pump(delayed, target, on(18), (spec) => spec.id !== typed[0].id);
    expect(typedMiss.units.c1a.stage).toBe("delayed");
    expect(typedMiss.units.c1a.outcome?.detail).toMatch(/typed|ordered-step/);
    expect(typedMiss.units.c1a.correctivePending).toBe(true);
    expect(typedMiss.units.c1a.checkOpensOn).toBe("2026-12-19");
    const reviewed = must(completeCorrective(typedMiss, "c1a", on(18)));
    expect(startDelayed(reviewed, "c1a", on(18)).ok).toBe(false);

    const mastered = pump(must(startDelayed(clearDue(reviewed, on(19)), "c1a", on(19))), target, on(19), () => true);
    expect(mastered.units.c1a.stage).toBe("mastered");
    expect(mastered.xp).toBeGreaterThan(0);
    expect(describeUnit(mastered, "c1b", on(19)).reason).toMatch(/domain boss/);
    expect(dueIds(mastered, on(19))).toHaveLength(0);
    expect(dueIds(mastered, on(20)).length).toBeGreaterThan(0);
  });

  it("returns a missed drill item, then sends two failed attempts back to the cards", () => {
    const now = on(17);
    let progress = readAndRecall(blankProgress(now), "c1a", now);
    progress = must(startDrill(progress, "c1a", now));
    const target: Target = { area: "unit", id: "c1a" };
    const formats = getSession(progress, target)?.specs.map((spec) => spec.format) ?? [];
    expect(formats).not.toContain("t");
    expect(formats).not.toContain("flash-typed");
    expect(formats).toContain("o");
    expect(formats).toContain("p");
    expect(formats).toContain("m");

    const victim = currentSpec(progress, target)?.id ?? "";
    const selfRated = submitAnswer(progress, target, { correct: true, proven: false }, now);
    expect(selfRated.ok).toBe(false);
    expect(getSession(selfRated.progress, target)?.queue[0]).toBe(victim);
    let missedOnce = false;
    const once = pump(progress, target, now, (spec) => {
      if (spec.id !== victim || missedOnce) return true;
      missedOnce = true;
      return false;
    });
    expect(once.units.c1a.stage).toBe("mixed");

    progress = must(startDrill(readAndRecall(blankProgress(now), "c1a", now), "c1a", now));
    const missTwice = (start: Progress) => {
      let current = start;
      const missed = currentSpec(current, target)?.id ?? "";
      for (let guard = 0; guard < 600; guard++) {
        const spec = currentSpec(current, target);
        const session = getSession(current, target);
        if (!spec || session?.kind !== "drill" || session.phase !== "answer") break;
        const submitted = submitAnswer(current, target, { correct: spec.id !== missed, proven: true }, now);
        if (!submitted.ok) throw new Error(submitted.message);
        const continued = continueSession(submitted.progress, target, now);
        if (!continued.ok) throw new Error(continued.message);
        current = continued.progress;
        const code = current.units.c1a.outcome?.code;
        if (code === "drill-retry" || code === "drill-back-to-cards") break;
      }
      return current;
    };
    progress = missTwice(progress);
    expect(progress.units.c1a.outcome?.code).toBe("drill-retry");
    expect(progress.units.c1a.stage).toBe("drill");
    expect(progress.units.c1a.drillFails).toBe(1);
    progress = missTwice(progress);
    expect(progress.units.c1a.outcome?.code).toBe("drill-back-to-cards");
    expect(progress.units.c1a.stage).toBe("teach");
    expect(progress.units.c1a.corrective).toBe(true);
    expect(progress.units.c1a.cardsRead).toEqual([]);
    progress = readAndRecall(progress, "c1a", now);
    progress = must(startDrill(progress, "c1a", now));
    expect(getSession(progress, target)!.specs.length).toBeLessThan(allItemIds("c1a").length);
  });

  it("requires the domain boss before the next domain and a 90% score to pass it", () => {
    const opened = on(17);
    const first = masterUnit(blankProgress(opened), "c1a", opened);
    const progress = first.progress;
    const domain = domainsOf("c1")[0];
    expect(bossLockReason(progress, domain.id)).toBeNull();
    expect(unlockReason(progress, "c1b")).toMatch(/domain boss/);
    const boss = must(startBoss(progress, domain.id, first.masteredOn));
    const target: Target = { area: "boss", id: domain.id };
    const total = getSession(boss, target)?.specs.length ?? 0;
    expect(total).toBeGreaterThanOrEqual(15);
    expect(total).toBeLessThanOrEqual(20);
    const minimum = Math.ceil((total * 9) / 10);
    const failed = pump(boss, target, first.masteredOn, (_spec, index) => index < minimum - 1);
    expect(failed.bosses[domain.id].passed).toBe(false);
    expect(describeUnit(failed, "c1b", first.masteredOn).stage).toBe("locked");
    const passed = pump(boss, target, first.masteredOn, () => true);
    expect(passed.bosses[domain.id].passed).toBe(true);
    expect(describeUnit(passed, "c1b", first.masteredOn).stage).toBe("teach");
    expect(passed.xp).toBeGreaterThan(0);
    expect(describeUnit({ ...passed, xp: 0 }, "c2a", first.masteredOn).stage).toBe("teach");
    expect(describeUnit({ ...passed, xp: 99999 }, "c1c", first.masteredOn).stage).toBe("locked");
  });

  it("flags the weakest mock units and leaves the optional preview off the required path", () => {
    const now = on(20);
    let progress = blankProgress(now);
    for (const domain of domainsOf("c1")) {
      if (domain.optional) continue;
      progress.bosses[domain.id] = { passed: true, session: null, outcome: null };
      for (const unitId of domain.unitIds) {
        progress.units[unitId] = {
          stage: "mastered",
          needsReview: false,
          relearnIds: [],
          cardsRead: [],
          corrective: false,
          correctiveCardIds: [],
          teachRecallDone: true,
          drillFails: 0,
          drillFocusIds: null,
          checkOpensOn: null,
          correctivePending: false,
          correctiveItemIds: [],
          masteredOn: "2026-12-19",
          session: null,
          outcome: null,
        };
      }
    }
    progress = must(startMock(progress, "c1", now));
    const target: Target = { area: "mock", id: "c1" };
    expect(getSession(progress, target)?.specs).toHaveLength(30);
    expect(getSession(progress, target)?.durationMs).toBe(30 * 60 * 1000);
    const failed = pump(progress, target, now, () => false);
    expect(failed.mocks.c1?.passed).toBe(false);
    expect(failed.mocks.c1?.outcome?.weakUnitIds?.length).toBeGreaterThan(0);
    const weak = failed.mocks.c1?.outcome?.weakUnitIds ?? [];
    expect(weak.every((id) => failed.units[id].needsReview)).toBe(true);
    const expired = submitAnswer(progress, target, { correct: true, proven: true }, new Date(now.getTime() + 31 * 60 * 1000));
    expect(expired.progress.mocks.c1?.session).toBeNull();
    expect(expired.progress.mocks.c1?.passed).toBe(false);
  });
});

describe("FSRS review gate", () => {
  it("schedules mastered items, blocks new material when they are due, and decays a miss", () => {
    const opened = on(17);
    const { progress, masteredOn } = masterUnit(blankProgress(opened), "c1a", opened);
    expect(dueIds(progress, masteredOn)).toHaveLength(0);
    const dueDay = on(masteredOn.getDate() + 1);
    expect(dueIds(progress, dueDay).length).toBe(allItemIds("c1a").length);
    expect(startDrill(progress, "c1b", dueDay).message).toMatch(/review/);

    const review = must(startReview(progress, dueDay));
    const target: Target = { area: "review" };
    const missedId = currentSpec(review, target)?.id ?? "";
    const submitted = must(submitAnswer(review, target, { correct: false, proven: true }, dueDay));
    expect(submitted.units.c1a.needsReview).toBe(true);
    expect(submitted.units.c1a.relearnIds).toContain(missedId);
    expect(submitted.items[missedId].fsrs?.state).toBe(FsrsState.Relearning);
    expect(describeUnit(submitted, "c1a", dueDay).stage).toBe("needs-review");
    expect(dueIds(submitted, dueDay)).toContain(missedId);

    let cleared = pump(must(continueSession(submitted, target, dueDay)), target, dueDay, () => true);
    cleared = clearDue(cleared, dueDay);
    expect(cleared.units.c1a.needsReview).toBe(false);
    expect(dueIds(cleared, dueDay)).toHaveLength(0);
    expect(startDrill(cleared, "c1b", dueDay).message).toMatch(/domain boss/);
    const card = cleared.items[missedId].fsrs;
    expect(card && card.stability > 0 && card.difficulty > 0).toBe(true);
  });
});

describe("question grades", () => {
  it("proves recall in the item's own format and ignores self-rating", () => {
    const port = getUnit("c1b").questions.find((question) => question.kind === "t" && question.accept.includes("443"));
    expect(port?.kind).toBe("t");
    if (port?.kind !== "t") throw new Error("missing typed port question");
    const portItem = presentItem({ id: port.id, format: "t" }, 2);
    expect(portItem.typed).toBe(false);
    expect(portItem.options).toContain("443");
    expect(gradeItem(portItem, { type: "choice", value: "443" }).correct).toBe(true);
    expect(gradeItem(portItem, { type: "choice", value: "nope" }).correct).toBe(false);
    expect(gradeItem(portItem, { type: "self-rate" }).proven).toBe(false);
    const command = getUnit("c2c").questions.find((question) => question.kind === "t" && question.accept.includes("dir /a"));
    if (command?.kind !== "t") throw new Error("missing typed command question");
    const typedItem = presentItem({ id: command.id, format: "t" }, 2);
    expect(typedItem.typed).toBe(true);
    expect(gradeItem(typedItem, { type: "text", value: " DIR -A " }).correct).toBe(true);
    expect(gradeItem(typedItem, { type: "text", value: "nope" }).correct).toBe(false);
    const order = getUnit("c1a").questions.find((question) => question.kind === "o");
    if (order?.kind === "o") {
      const item = presentItem({ id: order.id, format: "o" }, 3);
      expect(gradeItem(item, { type: "order", values: order.steps }).correct).toBe(true);
      expect(gradeItem(item, { type: "order", values: [...order.steps].reverse() }).correct).toBe(false);
      const typedOrder = presentItem({ id: order.id, format: "order-typed" }, 4);
      expect(typedOrder.prompt).toContain(order.steps[0]);
      expect(gradeItem(typedOrder, { type: "text", value: (typedOrder.orderKey ?? []).join(",") }).correct).toBe(true);
    }
    const match = getUnit("c1a").questions.find((question) => question.kind === "p");
    if (match?.kind === "p") {
      const item = presentItem({ id: match.id, format: "p" }, 5);
      const pairs = Object.fromEntries(match.pairs);
      expect(gradeItem(item, { type: "match", pairs }).correct).toBe(true);
    }
    const first = getUnit("c1a").questions[0];
    const rewritten = presentItem({ id: first.id, format: "m-reword" }, 6);
    expect(rewritten.prompt).toContain(first.prompt);
    expect(rewritten.options?.slice().sort()).toEqual(first.kind === "m" ? first.options.slice().sort() : []);
    const mixed = buildMixedSpecs("c1b", ["c1a"], 9);
    const fromCurrent = mixed.filter((spec) => spec.id.startsWith("c1b-")).length;
    expect(fromCurrent / mixed.length).toBeGreaterThan(0.6);
    expect(fromCurrent / mixed.length).toBeLessThan(0.75);
    expect(buildMixedSpecs("c1a", [], 3).every((spec) => spec.id.startsWith("c1a-"))).toBe(true);
  });
});
