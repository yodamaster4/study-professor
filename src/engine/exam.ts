import {
  domainsOf,
  getQuestion,
  getUnit,
  questionExists,
  type TrackId,
} from "../data/content";
import { isCommandQuestion } from "./command";
import { drillFormatFor, isPbqQuestion, presentItem, gradeItem, type ItemSpec, type UserInput } from "./present";
import { shuffle } from "./rng";
import type { DomainScore, ExamAttempt, ExamSession, ObjectiveScore, SecurityVersion, StoredAnswer } from "./types";

export const EXAM_MS = 90 * 60 * 1000;
export const EXAM_SIZE = 90;

export const PASS_MARK: Record<Exclude<TrackId, "thm">, number> = {
  c1: 675,
  c2: 700,
  sec: 750,
};

export const OFFICIAL_WEIGHTS: Record<string, number[]> = {
  c1: [13, 23, 25, 11, 28],
  c2: [28, 28, 23, 21],
  "sec-701": [12, 22, 18, 28, 20],
  "sec-801": [16, 24, 19, 27, 14],
};

export function examPassMark(track: TrackId): number {
  if (track === "thm") return 675;
  return PASS_MARK[track];
}

export function scaledScore(correct: number, total: number): number {
  if (total <= 0) return 100;
  return Math.max(100, Math.min(900, Math.round(100 + (correct / total) * 800)));
}

export function officialWeights(track: TrackId, version: SecurityVersion): number[] {
  if (track === "sec") return version === "801" ? OFFICIAL_WEIGHTS["sec-801"] : OFFICIAL_WEIGHTS["sec-701"];
  return OFFICIAL_WEIGHTS[track] ?? [];
}

export function examDomains(track: TrackId, version: SecurityVersion) {
  const domains = domainsOf(track).filter((domain) => !domain.optional);
  const weights = officialWeights(track, version);
  return domains.map((domain, index) => ({
    ...domain,
    examPercent: weights[index] ?? domain.examPercent,
    unitIds: domain.unitIds.slice(),
  }));
}

function questionsForDomain(track: TrackId, version: SecurityVersion, domainIndex: number, unitIds: string[]) {
  const own = unitIds.flatMap((id) => getUnit(id).questions);
  if (track !== "sec" || version !== "801") return own;
  const extra = getUnit("s8").questions.filter((question) => {
    const objective = question.objective ?? "";
    if (domainIndex === 1) return objective.startsWith("2.");
    if (domainIndex === 3) return objective.startsWith("4.");
    if (domainIndex === 0) return objective.startsWith("1.");
    if (domainIndex === 2) return objective.startsWith("3.");
    if (domainIndex === 4) return objective.startsWith("5.");
    return false;
  });
  return own.concat(extra);
}

function allocate(weights: number[], total: number): number[] {
  const sum = weights.reduce((totalWeight, weight) => totalWeight + weight, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (total * weight) / sum);
  const counts = exact.map((value) => Math.floor(value));
  let left = total - counts.reduce((totalCount, count) => totalCount + count, 0);
  const order = exact
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const row of order) {
    if (left <= 0) break;
    counts[row.index] += 1;
    left -= 1;
  }
  return counts;
}

export function buildExamSpecs(track: TrackId, version: SecurityVersion, seed: number, size = EXAM_SIZE): ItemSpec[] {
  const domains = examDomains(track, version);
  const pools = domains.map((domain, index) => shuffle(questionsForDomain(track, version, index, domain.unitIds), seed + domain.id.length));
  const weights = domains.map((domain, index) => domain.examPercent ?? pools[index].length);
  let counts = allocate(weights, Math.min(size, pools.reduce((sum, pool) => sum + pool.length, 0)));
  let leftover = 0;
  counts = counts.map((count, index) => {
    if (count > pools[index].length) {
      leftover += count - pools[index].length;
      return pools[index].length;
    }
    return count;
  });
  for (let index = 0; index < counts.length && leftover > 0; index++) {
    const room = pools[index].length - counts[index];
    const take = Math.min(room, leftover);
    counts[index] += take;
    leftover -= take;
  }
  const picked: ItemSpec[] = [];
  pools.forEach((pool, index) => {
    const pbqs = pool.filter((question) => isPbqQuestion(question));
    const rest = pool.filter((question) => !isPbqQuestion(question));
    const ordered = pbqs.concat(rest);
    for (const question of ordered.slice(0, counts[index])) picked.push({ id: question.id, format: drillFormatFor(question.id) });
  });
  const pbq = picked.filter((spec) => questionExists(spec.id) && isPbqQuestion(getQuestion(spec.id)));
  const other = picked.filter((spec) => !pbq.includes(spec));
  return pbq.concat(shuffle(other, seed + 9));
}

export function examDomainShare(specs: ItemSpec[], track: TrackId, version: SecurityVersion): { name: string; weight: number; share: number }[] {
  const domains = examDomains(track, version);
  return domains.map((domain, index) => {
    const poolIds = new Set(questionsForDomain(track, version, index, domain.unitIds).map((question) => question.id));
    const count = specs.filter((spec) => poolIds.has(spec.id)).length;
    return { name: domain.name, weight: domain.examPercent ?? 0, share: specs.length ? (count / specs.length) * 100 : 0 };
  });
}

function unitIdOfQuestion(id: string): string {
  return id.slice(0, id.lastIndexOf("-"));
}

export function gradeStored(spec: ItemSpec, answer: StoredAnswer | null, seed: number): boolean {
  if (!answer) return false;
  const item = presentItem(spec, seed);
  return gradeItem(item, answer as UserInput).correct;
}

export function scoreExam(session: ExamSession): {
  correct: number;
  total: number;
  scaled: number;
  domains: DomainScore[];
  objectives: ObjectiveScore[];
  missed: string[];
} {
  const domains = examDomains(session.track, session.version);
  const domainTally = domains.map((domain) => ({ id: domain.id, name: domain.name, weight: domain.examPercent ?? 0, correct: 0, total: 0 }));
  const objectiveTally = new Map<string, { correct: number; total: number }>();
  let correct = 0;
  const missed: string[] = [];
  session.specs.forEach((spec, index) => {
    const ok = gradeStored(spec, session.answers[index], session.seed);
    if (ok) correct += 1;
    else missed.push(spec.id);
    const unitId = unitIdOfQuestion(spec.id);
    const domain = domainTally.find((row) => domains.find((item) => item.id === row.id)?.unitIds.includes(unitId));
    if (domain) {
      domain.total += 1;
      if (ok) domain.correct += 1;
    }
    const objective = questionExists(spec.id) ? getQuestion(spec.id).objective ?? unitId : unitId;
    const row = objectiveTally.get(objective) ?? { correct: 0, total: 0 };
    row.total += 1;
    if (ok) row.correct += 1;
    objectiveTally.set(objective, row);
  });
  return {
    correct,
    total: session.specs.length,
    scaled: scaledScore(correct, session.specs.length),
    domains: domainTally.map((row) => ({ ...row, percent: row.total ? Math.round((row.correct / row.total) * 100) : 0 })),
    objectives: [...objectiveTally.entries()].map(([objective, row]) => ({ objective, ...row })),
    missed,
  };
}

export function weakObjectives(objectives: ObjectiveScore[]): string[] {
  return objectives
    .filter((row) => row.total > 0 && row.correct / row.total < 0.8)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)
    .map((row) => row.objective);
}

export function breakdownFromResults(
  specs: ItemSpec[],
  results: (boolean | null)[],
  track: TrackId,
  version: SecurityVersion,
): { domains: DomainScore[]; objectives: ObjectiveScore[]; missed: string[] } {
  const fake: ExamSession = {
    specs,
    index: 0,
    answers: results.map((result) => (result === true ? { type: "choice", value: "__graded__" } : null)),
    flags: specs.map(() => false),
    seed: 1,
    startedAt: new Date(0).toISOString(),
    durationMs: 0,
    phase: "review",
    track,
    version,
  };
  void fake;
  const domains = examDomains(track, version);
  const domainTally = domains.map((domain) => ({ id: domain.id, name: domain.name, weight: domain.examPercent ?? 0, correct: 0, total: 0 }));
  const objectiveTally = new Map<string, { correct: number; total: number }>();
  const missed: string[] = [];
  specs.forEach((spec, index) => {
    const ok = results[index] === true;
    if (!ok) missed.push(spec.id);
    if (!questionExists(spec.id)) return;
    const unitId = unitIdOfQuestion(spec.id);
    const domain = domainTally.find((row) => domains.find((item) => item.id === row.id)?.unitIds.includes(unitId));
    if (domain) {
      domain.total += 1;
      if (ok) domain.correct += 1;
    }
    const objective = getQuestion(spec.id).objective ?? unitId;
    const row = objectiveTally.get(objective) ?? { correct: 0, total: 0 };
    row.total += 1;
    if (ok) row.correct += 1;
    objectiveTally.set(objective, row);
  });
  return {
    domains: domainTally.map((row) => ({ ...row, percent: row.total ? Math.round((row.correct / row.total) * 100) : 0 })),
    objectives: [...objectiveTally.entries()].map(([objective, row]) => ({ objective, ...row })),
    missed,
  };
}

export function remediateIds(track: TrackId, version: SecurityVersion, objectives: string[], seed: number, limit = 18): string[] {
  const wanted = new Set(objectives);
  const pool = examDomains(track, version)
    .flatMap((domain) => domain.unitIds)
    .flatMap((id) => getUnit(id).questions)
    .filter((question) => wanted.has(question.objective ?? "") || wanted.has(question.id.slice(0, question.id.lastIndexOf("-"))));
  const fallback = examDomains(track, version).flatMap((domain) => domain.unitIds.flatMap((id) => getUnit(id).questions));
  const source = pool.length >= 6 ? pool : fallback;
  return shuffle(source, seed)
    .slice(0, Math.min(limit, source.length))
    .map((question) => question.id);
}

export function predictedScaled(attempts: ExamAttempt[], masteryRatio: number): number {
  if (attempts.length === 0) return scaledScore(Math.round(masteryRatio * 90), 90);
  const recent = attempts.slice(-3);
  const avg = recent.reduce((sum, attempt) => sum + attempt.scaled, 0) / recent.length;
  const blended = avg * 0.7 + scaledScore(Math.round(masteryRatio * 90), 90) * 0.3;
  return Math.round(blended);
}

export function newExamSession(track: TrackId, version: SecurityVersion, seed: number, now: Date): ExamSession {
  const specs = buildExamSpecs(track, version, seed);
  return {
    specs,
    index: 0,
    answers: specs.map(() => null),
    flags: specs.map(() => false),
    seed,
    startedAt: now.toISOString(),
    durationMs: EXAM_MS,
    phase: "answer",
    track,
    version,
  };
}

export function isCliSpec(spec: ItemSpec): boolean {
  return questionExists(spec.id) && getQuestion(spec.id).kind === "t" && isCommandQuestion(getQuestion(spec.id));
}
