import {
  allItemIds,
  domainsOf,
  flashcardsOf,
  getDomain,
  getTrack,
  getUnit,
  isOptionalUnit,
  itemExists,
  unitIdOfItem,
  unitsInTrack,
  type TrackId,
} from "../data/content";
import { localDay, nextLocalDay } from "./day";
import { initialMasteredCard, isDue, reviewCard } from "./fsrs";
import {
  buildBossSpecs,
  buildDelayedSpecs,
  buildMixedSpecs,
  buildMockSpecs,
  drillFormatFor,
  isTypedFormat,
  resolveFormat,
  reviewFormatFor,
  type ItemSpec,
} from "./present";
import {
  breakdownFromResults,
  examPassMark,
  newExamSession,
  predictedScaled,
  remediateIds,
  scoreExam,
  weakObjectives,
} from "./exam";
import { shuffle } from "./rng";
import type {
  ActionResult,
  BossRecord,
  ExamRecord,
  MockRecord,
  Outcome,
  Progress,
  SecurityVersion,
  Session,
  StoredAnswer,
  Target,
  UnitRecord,
  UnitView,
  Verdict,
} from "./types";

const MOCK_MS = 30 * 60 * 1000;
const REVIEW_CHUNK = 15;

export function blankUnit(): UnitRecord {
  return {
    stage: "teach",
    needsReview: false,
    relearnIds: [],
    cardsRead: [],
    corrective: false,
    correctiveCardIds: [],
    teachRecallDone: false,
    drillFails: 0,
    drillFocusIds: null,
    checkOpensOn: null,
    correctivePending: false,
    correctiveItemIds: [],
    masteredOn: null,
    session: null,
    outcome: null,
  };
}

export function blankProgress(_now: Date): Progress {
  return {
    version: 3,
    xp: 0,
    streak: 0,
    best: 0,
    answered: 0,
    correct: 0,
    days: 0,
    lastDay: "",
    theme: "system",
    rng: 1,
    seenQuestionIds: [],
    migratedFromV2: false,
    units: {},
    items: {},
    bosses: {},
    mocks: { c1: undefined, c2: undefined, sec: undefined, thm: undefined },
    exams: { c1: undefined, c2: undefined, sec: undefined, thm: undefined },
    securityVersion: "801",
    practiceSession: null,
    practiceOutcome: null,
    reviewSession: null,
    reviewOutcome: null,
  };
}

function clone(progress: Progress): Progress {
  return structuredClone(progress);
}

function stop(progress: Progress, message: string): ActionResult {
  return { progress, ok: false, message };
}

function go(progress: Progress, message: string): ActionResult {
  return { progress, ok: true, message };
}

function takeSeed(progress: Progress): number {
  progress.rng = (progress.rng + 1) >>> 0;
  if (progress.rng === 0) progress.rng = 1;
  return progress.rng;
}

function unitRec(progress: Progress, unitId: string): UnitRecord {
  if (!progress.units[unitId]) progress.units[unitId] = blankUnit();
  return progress.units[unitId];
}

function bossRec(progress: Progress, domainId: string): BossRecord {
  if (!progress.bosses[domainId]) progress.bosses[domainId] = { passed: false, session: null, outcome: null };
  return progress.bosses[domainId];
}

function mockRec(progress: Progress, track: TrackId): MockRecord {
  if (!progress.mocks[track]) progress.mocks[track] = { passed: false, bestScore: 0, session: null, outcome: null };
  return progress.mocks[track] as MockRecord;
}

function examRec(progress: Progress, track: TrackId): ExamRecord {
  if (!progress.exams) progress.exams = { c1: undefined, c2: undefined, sec: undefined, thm: undefined };
  if (!progress.exams[track]) progress.exams[track] = { passed: false, bestScaled: 0, attempts: [], session: null, outcome: null };
  return progress.exams[track] as ExamRecord;
}

export function dueIds(progress: Progress, now: Date): string[] {
  const ids = new Set<string>();
  for (const [id, record] of Object.entries(progress.items)) {
    if (record.fsrs && isDue(record.fsrs, now) && itemExists(id)) ids.add(id);
  }
  for (const unit of Object.values(progress.units)) {
    for (const id of unit.relearnIds) if (itemExists(id)) ids.add(id);
  }
  return [...ids].sort((a, b) => {
    const aDue = progress.items[a]?.fsrs ? new Date(progress.items[a].fsrs!.due).getTime() : 0;
    const bDue = progress.items[b]?.fsrs ? new Date(progress.items[b].fsrs!.due).getTime() : 0;
    return aDue - bDue;
  });
}

export function forwardGate(progress: Progress, now: Date): string | null {
  const count = dueIds(progress, now).length;
  if (count === 0) return null;
  return `${count} review${count === 1 ? "" : "s"} from mastered material ${count === 1 ? "is" : "are"} due. Clear them before moving forward.`;
}

export function unlockReason(progress: Progress, unitId: string): string | null {
  const unit = getUnit(unitId);
  const trackUnits = unitsInTrack(unit.track);
  const index = trackUnits.findIndex((item) => item.id === unitId);
  if (index > 0) {
    const previous = trackUnits[index - 1];
    if (progress.units[previous.id]?.stage !== "mastered") {
      return `Master ${previous.code} ${previous.name} first. The next unit stays locked until that delayed check is passed.`;
    }
  }
  if (!isOptionalUnit(unit)) {
    const domains = domainsOf(unit.track).filter((domain) => !domain.optional);
    const domain = domains.find((item) => item.unitIds[0] === unitId);
    if (domain) {
      const domainIndex = domains.findIndex((item) => item.id === domain.id);
      if (domainIndex > 0 && !progress.bosses[domains[domainIndex - 1].id]?.passed) {
        return `Pass the ${domains[domainIndex - 1].name} domain boss at 90% or better to open this domain.`;
      }
    }
  }
  return null;
}

export function bossLockReason(progress: Progress, domainId: string): string | null {
  const domain = getDomain(domainId);
  if (domain.optional) return "The V8 preview has no domain boss.";
  for (const unitId of domain.unitIds) {
    if (progress.units[unitId]?.stage !== "mastered") {
      const unit = getUnit(unitId);
      return `Master ${unit.code} ${unit.name} before the ${domain.name} boss.`;
    }
  }
  return null;
}

export function mockLockReason(progress: Progress, track: TrackId): string | null {
  for (const domain of domainsOf(track)) {
    if (domain.optional) continue;
    if (!progress.bosses[domain.id]?.passed) return `Pass the ${domain.name} domain boss before the timed mock.`;
  }
  return null;
}

export function nextUnlockLabel(unitId: string): string {
  const unit = getUnit(unitId);
  const trackUnits = unitsInTrack(unit.track);
  const domains = domainsOf(unit.track).filter((domain) => !domain.optional);
  const domain = domains.find((item) => item.unitIds.includes(unit.id));
  if (isOptionalUnit(unit)) return "Nothing else is locked behind this preview.";
  if (!domain) return "the next step";
  const lastInDomain = domain.unitIds[domain.unitIds.length - 1] === unit.id;
  if (!lastInDomain) {
    const next = trackUnits[trackUnits.findIndex((item) => item.id === unit.id) + 1];
    return next ? `${next.code} ${next.name}` : "the next unit";
  }
  const domainIndex = domains.findIndex((item) => item.id === domain.id);
  const boss = `${domain.name} domain boss`;
  if (domainIndex < domains.length - 1) return boss;
  const optional = trackUnits.find((item) => isOptionalUnit(item));
  return optional ? `${boss}. The optional ${optional.code} preview opens too` : boss;
}

function requiredCardIds(unitId: string, record: UnitRecord): string[] {
  if (record.corrective && record.correctiveCardIds.length > 0) return record.correctiveCardIds;
  return getUnit(unitId).cards.map((card) => card.id);
}

function cardsForMisses(unitId: string, missed: string[]): string[] {
  const unit = getUnit(unitId);
  const cards = new Set<string>();
  let questionMiss = false;
  for (const id of missed) {
    if (id.includes("#")) {
      const flash = flashcardsOf(unitId).find((item) => item.id === id);
      if (flash) cards.add(flash.cardId);
    } else questionMiss = true;
  }
  if (questionMiss || cards.size === 0) return unit.cards.map((card) => card.id);
  return unit.cards.map((card) => card.id).filter((id) => cards.has(id));
}

function pickRecall(unitId: string, focus: string[] | null, seed: number): string[] {
  let pool = flashcardsOf(unitId);
  if (focus) {
    const wanted = new Set(focus.filter((id) => id.includes("#")));
    const subset = pool.filter((flash) => wanted.has(flash.id));
    if (subset.length >= 2) pool = subset;
  }
  const shuffled = shuffle(pool, seed);
  const picked = [];
  const seenCards = new Set<number>();
  for (const flash of shuffled) {
    if (picked.length >= 3) break;
    if (seenCards.has(flash.cardIndex)) continue;
    seenCards.add(flash.cardIndex);
    picked.push(flash);
  }
  for (const flash of shuffled) {
    if (picked.length >= 3) break;
    if (!picked.some((item) => item.id === flash.id)) picked.push(flash);
  }
  return picked.map((flash) => flash.id);
}

function newSession(kind: Session["kind"], specs: ItemSpec[], seed: number, now: Date, queue: string[], extras: Partial<Session> = {}): Session {
  return {
    kind,
    specs,
    queue,
    index: 0,
    results: specs.map(() => null),
    cleared: [],
    missCounts: {},
    phase: "answer",
    lastCorrect: null,
    lastId: null,
    seed,
    startedAt: now.toISOString(),
    focusIds: null,
    ...extras,
  };
}

function touchStats(progress: Progress, correct: boolean, now: Date) {
  const day = localDay(now);
  if (progress.lastDay !== day) {
    const yesterday = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    progress.days = progress.lastDay === yesterday ? progress.days + 1 : 1;
    progress.lastDay = day;
  }
  const xp = correct ? (progress.streak >= 4 ? 15 : 10) : 0;
  progress.xp += xp;
  progress.streak = correct ? progress.streak + 1 : 0;
  progress.best = Math.max(progress.best, progress.streak);
  progress.answered += 1;
  if (correct) progress.correct += 1;
}

function noteRecall(progress: Progress, itemId: string, correct: boolean, now: Date) {
  const unitId = unitIdOfItem(itemId);
  const unit = progress.units[unitId];
  const item = progress.items[itemId] ?? { seen: true, proven: false };
  item.seen = true;
  if (unit?.stage === "mastered") {
    const base = item.fsrs ?? initialMasteredCard(now);
    item.fsrs = reviewCard(base, now, correct ? "good" : "again");
    if (correct) {
      item.proven = true;
      unit.relearnIds = unit.relearnIds.filter((id) => id !== itemId);
      if (unit.relearnIds.length === 0) unit.needsReview = false;
    } else {
      unit.needsReview = true;
      if (!unit.relearnIds.includes(itemId)) unit.relearnIds.push(itemId);
    }
  } else if (correct) {
    item.proven = true;
  }
  progress.items[itemId] = item;
}

function scheduleUnit(progress: Progress, unitId: string, now: Date) {
  for (const id of allItemIds(unitId)) {
    progress.items[id] = { seen: true, proven: true, fsrs: initialMasteredCard(now) };
  }
  const unit = unitRec(progress, unitId);
  unit.needsReview = false;
  unit.relearnIds = [];
}

function percent(correct: number, total: number): number {
  return total === 0 ? 0 : correct / total;
}

function passedRatio(correct: number, total: number): boolean {
  return correct * 10 >= total * 9;
}

export function getSession(progress: Progress, target: Target): Session | null {
  if (target.area === "review") return progress.reviewSession;
  if (target.area === "practice") return progress.practiceSession;
  if (target.area === "boss") return progress.bosses[target.id]?.session ?? null;
  if (target.area === "mock") return progress.mocks[target.id]?.session ?? null;
  if (target.area === "exam") return null;
  return progress.units[target.id]?.session ?? null;
}

export function currentSpec(progress: Progress, target: Target): ItemSpec | null {
  const session = getSession(progress, target);
  if (!session) return null;
  if (session.kind === "drill" || session.kind === "recall") {
    const id = session.queue[0];
    return session.specs.find((spec) => spec.id === id) ?? null;
  }
  return session.specs[session.index] ?? null;
}

export function markCardRead(progress: Progress, unitId: string, cardId: string, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate && !progress.units[unitId]?.session) return stop(progress, gate);
  const lock = unlockReason(progress, unitId);
  if (lock) return stop(progress, lock);
  const existing = progress.units[unitId];
  if (existing && existing.stage !== "teach") return stop(progress, "The study cards for this step are already finished.");
  const progressNext = clone(progress);
  const unit = unitRec(progressNext, unitId);
  const required = requiredCardIds(unitId, unit);
  if (!required.includes(cardId)) return stop(progress, "That card is not part of this step.");
  if (!unit.cardsRead.includes(cardId)) unit.cardsRead.push(cardId);
  if (required.every((id) => unit.cardsRead.includes(id)) && !unit.session) {
    const ids = pickRecall(unitId, unit.drillFocusIds, takeSeed(progressNext));
    unit.teachRecallDone = false;
    unit.session = newSession(
      "recall",
      ids.map((id) => ({ id, format: "flash-mc" })),
      progressNext.rng,
      now,
      ids.slice(),
    );
    unit.outcome = null;
    return go(progressNext, "Cards read. Answer the recall prompts.");
  }
  return go(progressNext, "Card read.");
}

export function startDrill(progress: Progress, unitId: string, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = unlockReason(progress, unitId);
  if (lock) return stop(progress, lock);
  const existing = progress.units[unitId];
  if (!existing || existing.stage !== "drill") return stop(progress, "Finish the study cards and recall prompts first.");
  if (existing.session) return stop(progress, "The drill is already open.");
  const progressNext = clone(progress);
  const unit = unitRec(progressNext, unitId);
  const ids = unit.drillFocusIds ?? allItemIds(unitId);
  const seed = takeSeed(progressNext);
  unit.session = newSession(
    "drill",
    ids.map((id) => ({ id, format: drillFormatFor(id) })),
    seed,
    now,
    shuffle(ids, seed),
    { focusIds: unit.drillFocusIds },
  );
  unit.outcome = null;
  return go(progressNext, ids.length === allItemIds(unitId).length ? "Drill started." : "Drill the items you missed.");
}

export function startMixed(progress: Progress, unitId: string, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = unlockReason(progress, unitId);
  if (lock) return stop(progress, lock);
  const existing = progress.units[unitId];
  if (!existing || existing.stage !== "mixed") return stop(progress, "Pass the drill before mixed retrieval.");
  if (existing.session) return stop(progress, "Mixed retrieval is already open.");
  const progressNext = clone(progress);
  const unit = unitRec(progressNext, unitId);
  const earlier = unitsInTrack(getUnit(unitId).track)
    .slice(0, unitsInTrack(getUnit(unitId).track).findIndex((item) => item.id === unitId))
    .filter((item) => progressNext.units[item.id]?.stage === "mastered")
    .map((item) => item.id);
  const seed = takeSeed(progressNext);
  const specs = buildMixedSpecs(unitId, earlier, seed);
  unit.session = newSession("mixed", specs, seed, now, []);
  unit.outcome = null;
  return go(progressNext, "Mixed retrieval started. First attempts count.");
}

export function startDelayed(progress: Progress, unitId: string, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = unlockReason(progress, unitId);
  if (lock) return stop(progress, lock);
  const existing = progress.units[unitId];
  if (!existing || existing.stage !== "delayed") return stop(progress, "Pass mixed retrieval before the delayed check.");
  if (existing.correctivePending) return stop(progress, "Review the misses before the next delayed check.");
  if (!existing.checkOpensOn || localDay(now) < existing.checkOpensOn) {
    return stop(progress, `The delayed check opens ${existing.checkOpensOn ?? "tomorrow"}. Same-day mastery doesn't count.`);
  }
  if (existing.session) return stop(progress, "The delayed check is already open.");
  const progressNext = clone(progress);
  const unit = unitRec(progressNext, unitId);
  const seed = takeSeed(progressNext);
  unit.session = newSession("delayed", buildDelayedSpecs(unitId, seed), seed, now, []);
  unit.outcome = null;
  return go(progressNext, "Delayed check started.");
}

export function completeCorrective(progress: Progress, unitId: string, now: Date): ActionResult {
  const existing = progress.units[unitId];
  if (!existing?.correctivePending) return stop(progress, "There isn't a corrective review waiting.");
  const progressNext = clone(progress);
  const unit = unitRec(progressNext, unitId);
  unit.correctivePending = false;
  unit.outcome = {
    code: "corrective-done",
    passed: true,
    detail: `Reviewed. The delayed check opens ${unit.checkOpensOn}.`,
  };
  void now;
  return go(progressNext, unit.outcome.detail);
}

export function startBoss(progress: Progress, domainId: string, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = bossLockReason(progress, domainId);
  if (lock) return stop(progress, lock);
  if (progress.bosses[domainId]?.session) return stop(progress, "The domain boss is already open.");
  const progressNext = clone(progress);
  const boss = bossRec(progressNext, domainId);
  const domain = getDomain(domainId);
  const seed = takeSeed(progressNext);
  boss.session = newSession("boss", buildBossSpecs(domain.unitIds, seed), seed, now, []);
  boss.outcome = null;
  return go(progressNext, `${domain.name} boss started.`);
}

export function startMock(progress: Progress, track: TrackId, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = mockLockReason(progress, track);
  if (lock) return stop(progress, lock);
  if (progress.mocks[track]?.session) return stop(progress, "The mock exam is already open.");
  const progressNext = clone(progress);
  const mock = mockRec(progressNext, track);
  const seed = takeSeed(progressNext);
  const domains = domainsOf(track).filter((domain) => !domain.optional);
  mock.session = newSession("mock", buildMockSpecs(domains, seed), seed, now, [], { durationMs: MOCK_MS });
  mock.outcome = null;
  return go(progressNext, `${getTrack(track).short} quick mock started. 30 minutes.`);
}

export function examLockReason(progress: Progress, track: TrackId): string | null {
  if (track === "thm") return "Exam Mode is for the CompTIA tracks.";
  return mockLockReason(progress, track);
}

export function startExam(progress: Progress, track: TrackId, now: Date): ActionResult {
  const gate = forwardGate(progress, now);
  if (gate) return stop(progress, gate);
  const lock = examLockReason(progress, track);
  if (lock) return stop(progress, lock);
  if (progress.exams?.[track]?.session) return stop(progress, "Exam Mode is already open.");
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  const seed = takeSeed(progressNext);
  exam.session = newExamSession(track, progressNext.securityVersion ?? "801", seed, now);
  exam.outcome = null;
  return go(progressNext, `${getTrack(track).short} Exam Mode started. Up to 90 questions, 90 minutes.`);
}

export function setSecurityVersion(progress: Progress, version: SecurityVersion): Progress {
  const next = clone(progress);
  next.securityVersion = version;
  return next;
}

export function saveExamAnswer(progress: Progress, track: TrackId, answer: StoredAnswer, now: Date): ActionResult {
  const session = progress.exams?.[track]?.session;
  if (!session) return stop(progress, "Exam Mode is not open.");
  if (now.getTime() - new Date(session.startedAt).getTime() >= session.durationMs) return submitExam(progress, track, now);
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  if (!exam.session) return stop(progress, "Exam Mode is not open.");
  exam.session.answers[exam.session.index] = answer;
  return go(progressNext, "Answer saved.");
}

export function flagExamItem(progress: Progress, track: TrackId): ActionResult {
  const session = progress.exams?.[track]?.session;
  if (!session) return stop(progress, "Exam Mode is not open.");
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  if (!exam.session) return stop(progress, "Exam Mode is not open.");
  exam.session.flags[exam.session.index] = !exam.session.flags[exam.session.index];
  return go(progressNext, exam.session.flags[exam.session.index] ? "Flagged for review." : "Flag cleared.");
}

export function saveAndJumpExam(progress: Progress, track: TrackId, answer: StoredAnswer | null, index: number, now: Date): ActionResult {
  let next = progress;
  if (answer) {
    const saved = saveExamAnswer(next, track, answer, now);
    if (!saved.ok) return saved;
    next = saved.progress;
  }
  return jumpExam(next, track, index);
}

export function jumpExam(progress: Progress, track: TrackId, index: number): ActionResult {
  const session = progress.exams?.[track]?.session;
  if (!session) return stop(progress, "Exam Mode is not open.");
  if (index < 0 || index >= session.specs.length) return stop(progress, "That question is not on this form.");
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  if (!exam.session) return stop(progress, "Exam Mode is not open.");
  exam.session.index = index;
  exam.session.phase = "answer";
  return go(progressNext, "Moved.");
}

export function reviewExam(progress: Progress, track: TrackId): ActionResult {
  if (!progress.exams?.[track]?.session) return stop(progress, "Exam Mode is not open.");
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  if (!exam.session) return stop(progress, "Exam Mode is not open.");
  exam.session.phase = "review";
  return go(progressNext, "Review your answers before submitting.");
}

export function submitExam(progress: Progress, track: TrackId, now: Date): ActionResult {
  const session = progress.exams?.[track]?.session;
  if (!session) return stop(progress, "Exam Mode is not open.");
  const progressNext = clone(progress);
  const exam = examRec(progressNext, track);
  if (!exam.session) return stop(progress, "Exam Mode is not open.");
  const scored = scoreExam(exam.session);
  const passMark = examPassMark(track);
  const passed = scored.scaled >= passMark;
  const weak = weakObjectives(scored.objectives);
  exam.session = null;
  exam.bestScaled = Math.max(exam.bestScaled, scored.scaled);
  exam.passed = exam.passed || passed;
  exam.attempts = exam.attempts.concat({
    at: now.toISOString(),
    scaled: scored.scaled,
    rawCorrect: scored.correct,
    rawTotal: scored.total,
    passed,
    version: progressNext.securityVersion ?? "801",
    domains: scored.domains,
    weakObjectives: weak,
  });
  exam.outcome = {
    code: passed ? "exam-pass" : "exam-fail",
    passed,
    score: scored.correct / scored.total,
    scaled: scored.scaled,
    passMark,
    domains: scored.domains,
    weakObjectives: weak,
    detail: `Estimated scaled score ${scored.scaled} of 900. Pass mark ${passMark}. ${passed ? "That estimate meets the official pass mark." : "That estimate is below the official pass mark."} CompTIA does not publish its scaling, so this score is an estimate. Raw ${scored.correct}/${scored.total}. Unanswered items counted as wrong.`,
  };
  return go(progressNext, exam.outcome.detail);
}

export function startRemediation(progress: Progress, track: TrackId, objectives: string[], now: Date): ActionResult {
  if (progress.practiceSession) return stop(progress, "A remediation session is already open.");
  const progressNext = clone(progress);
  const seed = takeSeed(progressNext);
  const ids = remediateIds(track, progressNext.securityVersion ?? "801", objectives, seed);
  if (ids.length === 0) return stop(progress, "No practice items were found for those objectives.");
  progressNext.practiceSession = newSession(
    "practice",
    ids.map((id) => ({ id, format: drillFormatFor(id) })),
    seed,
    now,
    [],
  );
  progressNext.practiceOutcome = null;
  return go(progressNext, "Remediation practice started.");
}

export function readinessFor(progress: Progress, track: TrackId) {
  const version = progress.securityVersion ?? "801";
  const units = unitsInTrack(track).filter((unit) => (version === "801" || track !== "sec" ? true : unit.weight !== "new version"));
  const mastered = units.filter((unit) => progress.units[unit.id]?.stage === "mastered").length;
  const masteryRatio = units.length ? mastered / units.length : 0;
  const attempts = progress.exams?.[track]?.attempts ?? [];
  return {
    predicted: predictedScaled(attempts, masteryRatio),
    passMark: examPassMark(track),
    masteryRatio,
    attempts: attempts.length,
    lastScaled: attempts.at(-1)?.scaled ?? null,
  };
}

export function startReview(progress: Progress, now: Date): ActionResult {
  if (progress.reviewSession) return stop(progress, "A review is already open.");
  const ids = dueIds(progress, now);
  if (ids.length === 0) return stop(progress, "Nothing is due.");
  const progressNext = clone(progress);
  const chunk = ids.slice(0, REVIEW_CHUNK);
  const seed = takeSeed(progressNext);
  progressNext.reviewSession = newSession(
    "review",
    chunk.map((id) => ({ id, format: reviewFormatFor(id) })),
    seed,
    now,
    [],
  );
  progressNext.reviewOutcome = null;
  return go(progressNext, "Review started.");
}

function scoreOf(session: Session): { correct: number; total: number; missed: string[] } {
  const total = session.specs.length;
  const correct = session.results.filter((result) => result === true).length;
  const missed = session.specs.filter((_, index) => session.results[index] !== true).map((spec) => spec.id);
  return { correct, total, missed };
}

function finishMixed(progress: Progress, unit: UnitRecord, session: Session, now: Date): ActionResult {
  const { correct, total, missed } = scoreOf(session);
  const score = percent(correct, total);
  unit.session = null;
  if (passedRatio(correct, total)) {
    unit.stage = "delayed";
    unit.checkOpensOn = nextLocalDay(localDay(now));
    unit.correctivePending = false;
    unit.outcome = {
      code: "mixed-pass",
      passed: true,
      score,
      detail: `Mixed retrieval ${Math.round(score * 100)}%. The delayed check opens ${unit.checkOpensOn}.`,
    };
  } else {
    unit.stage = "drill";
    unit.drillFails = 0;
    unit.drillFocusIds = missed;
    unit.outcome = {
      code: "mixed-fail",
      passed: false,
      score,
      detail: `Mixed retrieval ${Math.round(score * 100)}%. 90% on first attempts is required, so the misses go back to the drill.`,
    };
  }
  return go(progress, unit.outcome.detail);
}

function finishDelayed(progress: Progress, unitId: string, unit: UnitRecord, session: Session, now: Date): ActionResult {
  const { correct, total, missed } = scoreOf(session);
  const score = percent(correct, total);
  const typedOk = session.specs.every((spec, index) => {
    const format = resolveFormat(spec);
    const critical = isTypedFormat(format) || format === "o";
    return !critical || session.results[index] === true;
  });
  unit.session = null;
  if (passedRatio(correct, total) && typedOk) {
    unit.stage = "mastered";
    unit.masteredOn = localDay(now);
    unit.checkOpensOn = null;
    unit.correctivePending = false;
    unit.drillFocusIds = null;
    scheduleUnit(progress, unitId, now);
    unit.outcome = {
      code: "delayed-pass",
      passed: true,
      score,
      detail: `Delayed check passed. ${nextUnlockLabel(unitId)} is unlocked.`,
    };
  } else {
    unit.stage = "delayed";
    unit.correctivePending = true;
    unit.correctiveItemIds = missed;
    unit.checkOpensOn = nextLocalDay(localDay(now));
    const why = typedOk ? "90% is required." : "Every typed command and ordered-step item has to be correct.";
    unit.outcome = {
      code: "delayed-fail",
      passed: false,
      score,
      detail: `${why} Review the misses. The next check opens ${unit.checkOpensOn}.`,
    };
  }
  return go(progress, unit.outcome.detail);
}

function weakUnits(session: Session): string[] {
  const tally = new Map<string, { ok: number; total: number }>();
  session.specs.forEach((spec, index) => {
    const unitId = unitIdOfItem(spec.id);
    const row = tally.get(unitId) ?? { ok: 0, total: 0 };
    row.total += 1;
    if (session.results[index] === true) row.ok += 1;
    tally.set(unitId, row);
  });
  const weak = [...tally.entries()].filter(([, row]) => !passedRatio(row.ok, row.total)).map(([id]) => id);
  if (weak.length > 0) return weak;
  const ranked = [...tally.entries()].sort((a, b) => a[1].ok / a[1].total - b[1].ok / b[1].total);
  return ranked[0] ? [ranked[0][0]] : [];
}

function finishBoss(progress: Progress, domainId: string, session: Session): ActionResult {
  const boss = bossRec(progress, domainId);
  const { correct, total } = scoreOf(session);
  const score = percent(correct, total);
  const domain = getDomain(domainId);
  const breakdown = breakdownFromResults(session.specs, session.results, domain.track, progress.securityVersion ?? "801");
  const weak = weakObjectives(breakdown.objectives);
  boss.session = null;
  if (passedRatio(correct, total)) {
    boss.passed = true;
    const next = nextDomainLabel(domainId);
    boss.outcome = {
      code: "boss-pass",
      passed: true,
      score,
      domains: breakdown.domains,
      weakObjectives: weak,
      detail: `${domain.name} boss passed at ${Math.round(score * 100)}%. ${next}`,
    };
  } else {
    boss.outcome = {
      code: "boss-fail",
      passed: false,
      score,
      weakUnitIds: weakUnits(session),
      domains: breakdown.domains,
      weakObjectives: weak,
      detail: `${domain.name} boss was ${Math.round(score * 100)}%. 90% is required. Clear the misses, then try the boss again.`,
    };
  }
  return go(progress, boss.outcome.detail);
}

function nextDomainLabel(domainId: string): string {
  const domain = getDomain(domainId);
  const domains = domainsOf(domain.track).filter((item) => !item.optional);
  const index = domains.findIndex((item) => item.id === domainId);
  if (index < domains.length - 1) {
    const next = domains[index + 1];
    const unit = getUnit(next.unitIds[0]);
    return `${unit.code} ${unit.name} is unlocked.`;
  }
  return `${getTrack(domain.track).short} timed mock is unlocked.`;
}

function finishMock(progress: Progress, track: TrackId, session: Session): ActionResult {
  const mock = mockRec(progress, track);
  const { correct, total } = scoreOf(session);
  const score = percent(correct, total);
  mock.session = null;
  mock.bestScore = Math.max(mock.bestScore, score);
  const breakdown = breakdownFromResults(session.specs, session.results, track, progress.securityVersion ?? "801");
  const weakObjs = weakObjectives(breakdown.objectives);
  if (passedRatio(correct, total)) {
    mock.passed = true;
    const optional = unitsInTrack(track).find((unit) => isOptionalUnit(unit));
    mock.outcome = {
      code: "mock-pass",
      passed: true,
      score,
      domains: breakdown.domains,
      weakObjectives: weakObjs,
      detail: optional && progress.units[optional.id]?.stage !== "mastered"
        ? `${getTrack(track).short} quick mock passed at ${Math.round(score * 100)}%. The optional ${optional.code} preview is there when you want it.`
        : `${getTrack(track).short} quick mock passed at ${Math.round(score * 100)}%. This track is exam ready.`,
    };
  } else {
    const weak = weakUnits(session);
    mock.outcome = {
      code: "mock-fail",
      passed: false,
      score,
      weakUnitIds: weak,
      domains: breakdown.domains,
      weakObjectives: weakObjs,
      detail: `${getTrack(track).short} quick mock was ${Math.round(score * 100)}%. The weakest units go back into review: ${weak.map((id) => getUnit(id).name).join(", ")}.`,
    };
  }
  return go(progress, mock.outcome.detail);
}

function finishReview(progress: Progress, now: Date): ActionResult {
  progress.reviewSession = null;
  const left = dueIds(progress, now).length;
  progress.reviewOutcome = left
    ? { code: "review-chunk", passed: false, detail: `${left} review${left === 1 ? "" : "s"} still due.` }
    : { code: "review-done", passed: true, detail: "Reviews are clear. New material is open." };
  return go(progress, progress.reviewOutcome.detail);
}

function expireMock(progress: Progress, track: TrackId, session: Session, now: Date): ActionResult | null {
  if (!session.durationMs) return null;
  if (now.getTime() - new Date(session.startedAt).getTime() < session.durationMs) return null;
  const start = session.phase === "feedback" ? session.index + 1 : session.index;
  for (let index = start; index < session.specs.length; index++) {
    if (session.results[index] == null) {
      session.results[index] = false;
      noteRecall(progress, session.specs[index].id, false, now);
    }
  }
  return finishMock(progress, track, session);
}

export function submitAnswer(progress: Progress, target: Target, verdict: Verdict, now: Date): ActionResult {
  const session = getSession(progress, target);
  if (!session) return stop(progress, "Nothing is waiting for an answer.");
  if (!verdict.proven) return stop(progress, "Self-rated cards don't count. Answer it by typing, choosing, ordering, or matching.");
  if (session.phase !== "answer") return stop(progress, "Continue to the next item.");
  const spec = currentSpec(progress, target);
  if (!spec) return stop(progress, "This session is already finished.");
  const progressNext = clone(progress);
  const nextSession = getSession(progressNext, target);
  if (!nextSession) return stop(progress, "Nothing is waiting for an answer.");
  if (target.area === "mock") {
    const expired = expireMock(progressNext, target.id, nextSession, now);
    if (expired) return expired;
  }
  if (nextSession.kind === "drill" || nextSession.kind === "recall") {
    nextSession.lastId = nextSession.queue[0] ?? spec.id;
  } else {
    nextSession.results[nextSession.index] = verdict.correct;
    nextSession.lastId = nextSession.specs[nextSession.index]?.id ?? spec.id;
  }
  nextSession.phase = "feedback";
  nextSession.lastCorrect = verdict.correct;
  if (target.area === "unit" && progressNext.units[target.id]) progressNext.units[target.id].outcome = null;
  touchStats(progressNext, verdict.correct, now);
  noteRecall(progressNext, spec.id, verdict.correct, now);
  return go(progressNext, verdict.correct ? "Correct." : "Not yet.");
}

export function continueSession(progress: Progress, target: Target, now: Date): ActionResult {
  const session = getSession(progress, target);
  if (!session) return stop(progress, "Nothing is in progress.");
  if (session.phase !== "feedback") return stop(progress, "Answer the item first.");
  const progressNext = clone(progress);
  const nextSession = getSession(progressNext, target);
  if (!nextSession) return stop(progress, "Nothing is in progress.");
  if (target.area === "mock") {
    const expired = expireMock(progressNext, target.id, nextSession, now);
    if (expired) return expired;
  }
  if (nextSession.kind === "recall" || nextSession.kind === "drill") {
    if (target.area !== "unit") return stop(progress, "This session is out of place.");
    return nextSession.kind === "recall"
      ? continueRecall(progressNext, target.id, nextSession)
      : continueDrill(progressNext, target.id, nextSession);
  }
  nextSession.index += 1;
  nextSession.phase = "answer";
  nextSession.lastCorrect = null;
  if (nextSession.index < nextSession.specs.length) return go(progressNext, "Next item.");
  if (nextSession.kind === "mixed" || nextSession.kind === "delayed") {
    if (target.area !== "unit") return stop(progress, "This session is out of place.");
    return nextSession.kind === "mixed"
      ? finishMixed(progressNext, unitRec(progressNext, target.id), nextSession, now)
      : finishDelayed(progressNext, target.id, unitRec(progressNext, target.id), nextSession, now);
  }
  if (nextSession.kind === "boss") {
    if (target.area !== "boss") return stop(progress, "This session is out of place.");
    return finishBoss(progressNext, target.id, nextSession);
  }
  if (nextSession.kind === "mock") {
    if (target.area !== "mock") return stop(progress, "This session is out of place.");
    return finishMock(progressNext, target.id, nextSession);
  }
  if (nextSession.kind === "practice") {
    progressNext.practiceSession = null;
    const { correct, total } = scoreOf(nextSession);
    progressNext.practiceOutcome = {
      code: "practice-done",
      passed: true,
      score: percent(correct, total),
      detail: `Remediation practice ${correct}/${total}. Missed objectives stay on the readiness summary until you retest them.`,
    };
    return go(progressNext, progressNext.practiceOutcome.detail);
  }
  return finishReview(progressNext, now);
}

function continueRecall(progress: Progress, unitId: string, session: Session): ActionResult {
  const unit = unitRec(progress, unitId);
  const id = session.queue[0];
  session.phase = "answer";
  if (session.lastCorrect) {
    if (!session.cleared.includes(id)) session.cleared.push(id);
    session.queue.shift();
    if (session.specs.every((spec) => session.cleared.includes(spec.id))) {
      unit.session = null;
      unit.teachRecallDone = true;
      unit.stage = "drill";
      unit.corrective = false;
      unit.outcome = { code: "recall-done", passed: true, detail: "Recall checked. Start the drill when you're ready." };
      return go(progress, unit.outcome.detail);
    }
    return go(progress, "Next prompt.");
  }
  session.queue.shift();
  const at = Math.min(2, session.queue.length);
  session.queue.splice(at, 0, id);
  return go(progress, "That prompt will come back.");
}

function continueDrill(progress: Progress, unitId: string, session: Session): ActionResult {
  const unit = unitRec(progress, unitId);
  const id = session.queue[0];
  session.phase = "answer";
  const required = session.specs.map((spec) => spec.id);
  if (session.lastCorrect) {
    if (!session.cleared.includes(id)) session.cleared.push(id);
    session.queue.shift();
    if (required.every((itemId) => session.cleared.includes(itemId))) {
      unit.session = null;
      unit.stage = "mixed";
      unit.drillFails = 0;
      unit.drillFocusIds = null;
      unit.outcome = { code: "drill-pass", passed: true, detail: "Every item is correct. Mixed retrieval is unlocked." };
      return go(progress, unit.outcome.detail);
    }
    return go(progress, "Next item.");
  }
  session.missCounts[id] = (session.missCounts[id] ?? 0) + 1;
  if (session.missCounts[id] >= 2) {
    unit.drillFails += 1;
    const missed = required.filter((itemId) => !session.cleared.includes(itemId));
    if (unit.drillFails >= 2) {
      unit.stage = "teach";
      unit.corrective = true;
      unit.correctiveCardIds = cardsForMisses(unitId, missed);
      unit.cardsRead = [];
      unit.teachRecallDone = false;
      unit.drillFails = 0;
      unit.drillFocusIds = missed;
      unit.session = null;
      unit.outcome = {
        code: "drill-back-to-cards",
        passed: false,
        detail: "Two drill attempts missed. Reread the study cards for those items, then drill them again.",
      };
      return go(progress, unit.outcome.detail);
    }
    const seed = takeSeed(progress);
    session.queue = shuffle(missed, seed);
    session.specs = missed.map((itemId) => ({ id: itemId, format: drillFormatFor(itemId) }));
    session.missCounts = {};
    session.cleared = session.cleared.filter((itemId) => !missed.includes(itemId));
    session.focusIds = missed;
    unit.drillFocusIds = missed;
    unit.outcome = {
      code: "drill-retry",
      passed: false,
      detail: "That item was missed twice. Everything you haven't cleared is back in the queue.",
    };
    return go(progress, unit.outcome.detail);
  }
  session.queue.shift();
  const at = Math.min(2, session.queue.length);
  session.queue.splice(at, 0, id);
  return go(progress, "It comes back in this drill.");
}

export function describeUnit(progress: Progress, unitId: string, now: Date): UnitView {
  const stored = progress.units[unitId];
  const dueCount = dueIds(progress, now).length;
  const lock = unlockReason(progress, unitId);
  const session = stored?.session ?? null;
  const base: UnitView = {
    unitId,
    stage: "teach",
    reason: "",
    blockedByReview: false,
    dueCount,
    cardsRead: stored?.cardsRead.length ?? 0,
    cardsTotal: stored ? requiredCardIds(unitId, stored).length : getUnit(unitId).cards.length,
    recallDone: stored?.teachRecallDone ?? false,
    inSession: !!session,
    sessionKind: session?.kind ?? null,
    sessionIndex: session ? (session.kind === "drill" || session.kind === "recall" ? session.cleared.length : session.index) : 0,
    sessionSize: session?.specs.length ?? 0,
    drillCleared: session?.kind === "drill" ? session.cleared.length : 0,
    drillTotal: stored?.stage === "drill" ? (stored.drillFocusIds ?? allItemIds(unitId)).length : allItemIds(unitId).length,
    checkOpensOn: stored?.checkOpensOn ?? null,
    corrective: stored?.corrective ?? false,
    correctivePending: stored?.correctivePending ?? false,
    correctiveItemIds: stored?.correctiveItemIds ?? [],
    outcome: stored?.outcome ?? null,
    nextUnlock: nextUnlockLabel(unitId),
    needsReview: stored?.needsReview ?? false,
  };
  if (stored?.stage === "mastered") {
    return { ...base, stage: stored.needsReview ? "needs-review" : "mastered", blockedByReview: false };
  }
  if (lock) return { ...base, stage: "locked", reason: lock, blockedByReview: dueCount > 0 };
  let stage: UnitView["stage"] = stored?.stage ?? "teach";
  if (stored?.stage === "delayed" && stored.checkOpensOn && localDay(now) < stored.checkOpensOn) stage = "delayed-wait";
  return { ...base, stage, blockedByReview: dueCount > 0 && !session };
}

export type HomeActive =
  | { type: "unit"; unitId: string; optional: boolean; view: UnitView }
  | { type: "boss"; domainId: string; name: string; ready: boolean; reason: string | null; passed: boolean }
  | { type: "mock"; ready: boolean; reason: string | null; passed: boolean }
  | { type: "ready" };

export type HomeTrack = {
  trackId: TrackId;
  title: string;
  short: string;
  info: string;
  mastered: number;
  total: number;
  needsReview: number;
  active: HomeActive;
  optionalUnit: { unitId: string; code: string; name: string; ready: boolean; mastered: boolean } | null;
};

export function describeHome(progress: Progress, now: Date): { dueCount: number; tracks: HomeTrack[] } {
  const dueCount = dueIds(progress, now).length;
  const tracks = (["c1", "c2", "sec", "thm"] as TrackId[]).map((trackId) => {
    const info = getTrack(trackId);
    const trackUnits = unitsInTrack(trackId);
    const mastered = trackUnits.filter((unit) => progress.units[unit.id]?.stage === "mastered").length;
    const needsReview = trackUnits.filter((unit) => progress.units[unit.id]?.needsReview).length;
    const optional = trackUnits.find((unit) => isOptionalUnit(unit));
    return {
      trackId,
      title: info.title,
      short: info.short,
      info: info.info,
      mastered,
      total: trackUnits.length,
      needsReview,
      active: activeForTrack(progress, trackId, now),
      optionalUnit: optional
        ? {
            unitId: optional.id,
            code: optional.code,
            name: optional.name,
            ready: unlockReason(progress, optional.id) === null,
            mastered: progress.units[optional.id]?.stage === "mastered",
          }
        : null,
    };
  });
  return { dueCount, tracks };
}

function activeForTrack(progress: Progress, track: TrackId, now: Date): HomeActive {
  const domains = domainsOf(track).filter((domain) => !domain.optional);
  for (let index = 0; index < domains.length; index++) {
    const domain = domains[index];
    for (const unitId of domain.unitIds) {
      const view = describeUnit(progress, unitId, now);
      if (view.stage === "mastered" || view.stage === "needs-review") continue;
      if (view.stage === "locked" && view.reason.includes("domain boss") && index > 0) {
        const previous = domains[index - 1];
        return {
          type: "boss",
          domainId: previous.id,
          name: previous.name,
          ready: bossLockReason(progress, previous.id) === null,
          reason: bossLockReason(progress, previous.id),
          passed: !!progress.bosses[previous.id]?.passed,
        };
      }
      return { type: "unit", unitId, optional: false, view };
    }
    if (!progress.bosses[domain.id]?.passed) {
      return {
        type: "boss",
        domainId: domain.id,
        name: domain.name,
        ready: bossLockReason(progress, domain.id) === null,
        reason: bossLockReason(progress, domain.id),
        passed: false,
      };
    }
  }
  if (!progress.mocks[track]?.passed) {
    return { type: "mock", ready: mockLockReason(progress, track) === null, reason: mockLockReason(progress, track), passed: false };
  }
  const optional = unitsInTrack(track).find((unit) => isOptionalUnit(unit));
  if (optional && progress.units[optional.id]?.stage !== "mastered") {
    return { type: "unit", unitId: optional.id, optional: true, view: describeUnit(progress, optional.id, now) };
  }
  return { type: "ready" };
}

export function dismissOutcome(progress: Progress, target: Target): Progress {
  const progressNext = clone(progress);
  if (target.area === "review") progressNext.reviewOutcome = null;
  else if (target.area === "practice") progressNext.practiceOutcome = null;
  else if (target.area === "boss" && progressNext.bosses[target.id]) progressNext.bosses[target.id].outcome = null;
  else if (target.area === "mock" && progressNext.mocks[target.id]) progressNext.mocks[target.id]!.outcome = null;
  else if (target.area === "exam" && progressNext.exams?.[target.id]) progressNext.exams[target.id]!.outcome = null;
  else if (target.area === "unit" && progressNext.units[target.id]) progressNext.units[target.id].outcome = null;
  return progressNext;
}

export function outcomeOf(progress: Progress, target: Target): Outcome | null {
  if (target.area === "review") return progress.reviewOutcome;
  if (target.area === "practice") return progress.practiceOutcome;
  if (target.area === "boss") return progress.bosses[target.id]?.outcome ?? null;
  if (target.area === "mock") return progress.mocks[target.id]?.outcome ?? null;
  if (target.area === "exam") return progress.exams?.[target.id]?.outcome ?? null;
  return progress.units[target.id]?.outcome ?? null;
}
