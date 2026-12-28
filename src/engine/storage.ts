import { itemExists, questionExists, units } from "../data/content";
import { blankProgress, blankUnit } from "./mastery";
import { isTypedFormat, resolveFormat, type Format } from "./present";
import type { Progress, Session, ThemeChoice, UnitRecord } from "./types";

const FORMATS = new Set<Format>(["m", "t", "o", "p", "r", "c", "s", "m-reword", "order-typed", "flash-mc", "flash-typed", "reversed-mc", "reversed-typed"]);

export const V3_KEY = "master-study-shane-v3";
export const V2_KEY = "master-study-shane-v2";

type V2Progress = {
  xp?: number;
  best?: number;
  answered?: number;
  correct?: number;
  mastered?: unknown;
  days?: number;
  lastDay?: string;
};

const STAGES = new Set(["teach", "drill", "mixed", "delayed", "mastered"]);
const KINDS = new Set(["recall", "drill", "mixed", "delayed", "review", "boss", "mock", "practice"]);
const THEMES = new Set<ThemeChoice>(["system", "light", "dark"]);

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function sanitizeSession(value: unknown): Session | null {
  if (!value || typeof value !== "object") return null;
  const session = value as Partial<Session>;
  if (typeof session.kind !== "string" || !KINDS.has(session.kind)) return null;
  if (!Array.isArray(session.specs) || session.phase !== "answer" && session.phase !== "feedback") return null;
  if (!session.specs.every((spec) => spec && typeof spec.id === "string" && itemExists(spec.id) && typeof spec.format === "string")) return null;
  return reviveSession({
    kind: session.kind,
    specs: session.specs.map((spec) => ({ id: spec.id, format: spec.format })),
    queue: Array.isArray(session.queue) ? session.queue.filter((id): id is string => typeof id === "string") : [],
    index: num(session.index),
    results: Array.isArray(session.results) ? session.results.map((item) => (item === true ? true : item === false ? false : null)) : [],
    cleared: Array.isArray(session.cleared) ? session.cleared.filter((id): id is string => typeof id === "string") : [],
    missCounts: session.missCounts && typeof session.missCounts === "object" ? session.missCounts : {},
    phase: session.phase,
    lastCorrect: session.lastCorrect === true ? true : session.lastCorrect === false ? false : null,
    lastId: typeof session.lastId === "string" ? session.lastId : null,
    seed: num(session.seed) || 1,
    startedAt: typeof session.startedAt === "string" ? session.startedAt : new Date(0).toISOString(),
    durationMs: typeof session.durationMs === "number" ? session.durationMs : undefined,
    focusIds: Array.isArray(session.focusIds) ? session.focusIds.filter((id): id is string => typeof id === "string") : null,
  });
}

function asFormat(value: string): Format | null {
  return FORMATS.has(value as Format) ? (value as Format) : null;
}

function reviveSession(session: Session): Session {
  const specs = session.specs.map((spec) => {
    const format = asFormat(spec.format);
    if (!format) return spec;
    try {
      return { id: spec.id, format: resolveFormat({ id: spec.id, format }) };
    } catch {
      return spec;
    }
  });
  const results = session.results.slice();
  let index = session.index;
  let phase = session.phase;
  let lastCorrect = session.lastCorrect;
  let reopened = false;
  if (session.kind === "delayed") {
    for (let i = 0; i < session.specs.length; i++) {
      const before = asFormat(session.specs[i]?.format ?? "");
      const after = asFormat(specs[i]?.format ?? "");
      if (!before || !after) continue;
      if ((isTypedFormat(before) || before === "order-typed") && !isTypedFormat(after) && results[i] === false) {
        results[i] = null;
        index = Math.min(index, i);
        reopened = true;
      }
    }
  }
  if (reopened) {
    phase = "answer";
    lastCorrect = null;
  }
  return { ...session, specs, results, index, phase, lastCorrect };
}

function sanitizeUnit(value: unknown): UnitRecord | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<UnitRecord>;
  if (typeof record.stage !== "string" || !STAGES.has(record.stage)) return null;
  const blank = blankUnit();
  return {
    ...blank,
    stage: record.stage as UnitRecord["stage"],
    needsReview: record.needsReview === true,
    relearnIds: Array.isArray(record.relearnIds) ? record.relearnIds.filter((id): id is string => typeof id === "string" && itemExists(id)) : [],
    cardsRead: Array.isArray(record.cardsRead) ? record.cardsRead.filter((id): id is string => typeof id === "string") : [],
    corrective: record.corrective === true,
    correctiveCardIds: Array.isArray(record.correctiveCardIds) ? record.correctiveCardIds.filter((id): id is string => typeof id === "string") : [],
    teachRecallDone: record.teachRecallDone === true,
    drillFails: num(record.drillFails),
    drillFocusIds: Array.isArray(record.drillFocusIds) ? record.drillFocusIds.filter((id): id is string => typeof id === "string" && itemExists(id)) : null,
    checkOpensOn: typeof record.checkOpensOn === "string" ? record.checkOpensOn : null,
    correctivePending: record.correctivePending === true,
    correctiveItemIds: Array.isArray(record.correctiveItemIds) ? record.correctiveItemIds.filter((id): id is string => typeof id === "string" && itemExists(id)) : [],
    masteredOn: typeof record.masteredOn === "string" ? record.masteredOn : null,
    session: sanitizeSession(record.session),
    outcome: record.outcome && typeof record.outcome === "object" && typeof record.outcome.detail === "string" ? record.outcome : null,
  };
}

export function migrateV2(v2: V2Progress, now: Date): Progress {
  const progress = blankProgress(now);
  progress.xp = num(v2.xp);
  progress.best = num(v2.best);
  progress.answered = num(v2.answered);
  progress.correct = num(v2.correct);
  progress.days = num(v2.days);
  progress.lastDay = typeof v2.lastDay === "string" ? v2.lastDay : "";
  progress.migratedFromV2 = true;
  const mastered = Array.isArray(v2.mastered) ? v2.mastered : [];
  for (const id of mastered) {
    if (typeof id !== "string" || !questionExists(id)) continue;
    progress.seenQuestionIds.push(id);
    progress.items[id] = { seen: true, proven: false };
  }
  return progress;
}

export function exportProgress(progress: Progress, now = new Date()): string {
  return JSON.stringify({ app: "master-study", version: 3, exportedAt: now.toISOString(), progress }, null, 2);
}

export function importProgress(rawText: string): { ok: true; progress: Progress } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "That file isn't valid JSON." };
  }
  const body = parsed && typeof parsed === "object" && parsed !== null && "progress" in parsed ? (parsed as { progress: unknown }).progress : parsed;
  if (!body || typeof body !== "object" || (body as { version?: unknown }).version !== 3) {
    return { ok: false, error: "This file isn't a Master Study v3 backup." };
  }
  const source = body as Partial<Progress>;
  const progress = blankProgress(new Date());
  progress.xp = Math.max(0, num(source.xp));
  progress.streak = Math.max(0, num(source.streak));
  progress.best = Math.max(0, num(source.best));
  progress.answered = Math.max(0, num(source.answered));
  progress.correct = Math.max(0, num(source.correct));
  progress.days = Math.max(0, num(source.days));
  progress.lastDay = typeof source.lastDay === "string" ? source.lastDay : "";
  progress.theme = typeof source.theme === "string" && THEMES.has(source.theme) ? source.theme : "system";
  progress.rng = Math.max(1, num(source.rng));
  progress.migratedFromV2 = source.migratedFromV2 === true;
  progress.seenQuestionIds = Array.isArray(source.seenQuestionIds)
    ? source.seenQuestionIds.filter((id): id is string => typeof id === "string" && questionExists(id))
    : [];
  if (source.units && typeof source.units === "object") {
    for (const [id, record] of Object.entries(source.units)) {
      if (!units.some((unit) => unit.id === id)) continue;
      const clean = sanitizeUnit(record);
      if (clean) progress.units[id] = clean;
    }
  }
  if (source.items && typeof source.items === "object") {
    for (const [id, record] of Object.entries(source.items)) {
      if (!itemExists(id) || !record || typeof record !== "object") continue;
      const item = record as Partial<Progress["items"][string]>;
      progress.items[id] = {
        seen: item.seen === true,
        proven: item.proven === true,
        fsrs: item.fsrs && typeof item.fsrs === "object" && typeof item.fsrs.due === "string" ? item.fsrs : undefined,
      };
    }
  }
  if (source.bosses && typeof source.bosses === "object") {
    for (const [id, record] of Object.entries(source.bosses)) {
      if (!record || typeof record !== "object") continue;
      progress.bosses[id] = {
        passed: record.passed === true,
        session: sanitizeSession(record.session),
        outcome: record.outcome && typeof record.outcome === "object" ? record.outcome : null,
      };
    }
  }
  if (source.mocks && typeof source.mocks === "object") {
    for (const track of ["c1", "c2", "sec", "thm"] as const) {
      const record = source.mocks[track];
      if (!record) continue;
      progress.mocks[track] = {
        passed: record.passed === true,
        bestScore: num(record.bestScore),
        session: sanitizeSession(record.session),
        outcome: record.outcome ?? null,
      };
    }
  }
  progress.securityVersion = source.securityVersion === "701" ? "701" : "801";
  progress.practiceSession = sanitizeSession(source.practiceSession);
  progress.practiceOutcome = source.practiceOutcome && typeof source.practiceOutcome === "object" ? source.practiceOutcome : null;
  if (source.exams && typeof source.exams === "object") {
    for (const track of ["c1", "c2", "sec", "thm"] as const) {
      const record = source.exams[track];
      if (!record) continue;
      progress.exams[track] = {
        passed: record.passed === true,
        bestScaled: num(record.bestScaled),
        attempts: Array.isArray(record.attempts) ? record.attempts : [],
        session: record.session && typeof record.session === "object" ? record.session : null,
        outcome: record.outcome ?? null,
      };
    }
  }
  progress.reviewSession = sanitizeSession(source.reviewSession);
  progress.reviewOutcome = source.reviewOutcome && typeof source.reviewOutcome === "object" ? source.reviewOutcome : null;
  return { ok: true, progress };
}

export function loadProgress(v3raw: string | null, v2raw: string | null, now: Date): Progress {
  if (v3raw) {
    const imported = importProgress(v3raw);
    if (imported.ok) return imported.progress;
  }
  if (v2raw) {
    try {
      return migrateV2(JSON.parse(v2raw) as V2Progress, now);
    } catch {
      return blankProgress(now);
    }
  }
  return blankProgress(now);
}

export function loadFromStorage(storage: Pick<Storage, "getItem">, now: Date): Progress {
  return loadProgress(storage.getItem(V3_KEY), storage.getItem(V2_KEY), now);
}

export function saveToStorage(storage: Pick<Storage, "setItem">, progress: Progress) {
  storage.setItem(V3_KEY, JSON.stringify(progress));
}
