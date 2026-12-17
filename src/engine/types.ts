import type { TrackId } from "../data/content";
import type { FsrsSnap } from "./fsrs";
import type { ItemSpec } from "./present";

export type ThemeChoice = "system" | "light" | "dark";

export type SessionKind = "recall" | "drill" | "mixed" | "delayed" | "review" | "boss" | "mock";

export type Session = {
  kind: SessionKind;
  specs: ItemSpec[];
  queue: string[];
  index: number;
  results: (boolean | null)[];
  cleared: string[];
  missCounts: Record<string, number>;
  phase: "answer" | "feedback";
  lastCorrect: boolean | null;
  lastId: string | null;
  seed: number;
  startedAt: string;
  durationMs?: number;
  focusIds: string[] | null;
};

export type Outcome = {
  code: string;
  passed: boolean;
  score?: number;
  detail: string;
  weakUnitIds?: string[];
};

export type UnitRecord = {
  stage: "teach" | "drill" | "mixed" | "delayed" | "mastered";
  needsReview: boolean;
  relearnIds: string[];
  cardsRead: string[];
  corrective: boolean;
  correctiveCardIds: string[];
  teachRecallDone: boolean;
  drillFails: number;
  drillFocusIds: string[] | null;
  checkOpensOn: string | null;
  correctivePending: boolean;
  correctiveItemIds: string[];
  masteredOn: string | null;
  session: Session | null;
  outcome: Outcome | null;
};

export type ItemRecord = {
  seen: boolean;
  proven: boolean;
  fsrs?: FsrsSnap;
};

export type BossRecord = {
  passed: boolean;
  session: Session | null;
  outcome: Outcome | null;
};

export type MockRecord = {
  passed: boolean;
  bestScore: number;
  session: Session | null;
  outcome: Outcome | null;
};

export type Progress = {
  version: 3;
  xp: number;
  streak: number;
  best: number;
  answered: number;
  correct: number;
  days: number;
  lastDay: string;
  theme: ThemeChoice;
  rng: number;
  seenQuestionIds: string[];
  migratedFromV2: boolean;
  units: Record<string, UnitRecord>;
  items: Record<string, ItemRecord>;
  bosses: Record<string, BossRecord>;
  mocks: Record<TrackId, MockRecord | undefined>;
  reviewSession: Session | null;
  reviewOutcome: Outcome | null;
};

export type Verdict = { correct: boolean; proven: boolean };

export type Target =
  | { area: "unit"; id: string }
  | { area: "boss"; id: string }
  | { area: "mock"; id: TrackId }
  | { area: "review" };

export type ActionResult = { progress: Progress; ok: boolean; message: string };

export type UnitStageView =
  | "locked"
  | "teach"
  | "drill"
  | "mixed"
  | "delayed"
  | "delayed-wait"
  | "mastered"
  | "needs-review";

export type UnitView = {
  unitId: string;
  stage: UnitStageView;
  reason: string;
  blockedByReview: boolean;
  dueCount: number;
  cardsRead: number;
  cardsTotal: number;
  recallDone: boolean;
  inSession: boolean;
  sessionKind: SessionKind | null;
  sessionIndex: number;
  sessionSize: number;
  drillCleared: number;
  drillTotal: number;
  checkOpensOn: string | null;
  corrective: boolean;
  correctivePending: boolean;
  correctiveItemIds: string[];
  outcome: Outcome | null;
  nextUnlock: string;
  needsReview: boolean;
};
