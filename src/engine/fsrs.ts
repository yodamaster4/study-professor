import { fsrs, generatorParameters, Rating, State, type Card } from "ts-fsrs";

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    request_retention: 0.9,
  }),
);

export type FsrsSnap = {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
};

export function initialMasteredCard(now: Date): FsrsSnap {
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return {
    due: due.toISOString(),
    stability: 1,
    difficulty: 5,
    elapsed_days: 0,
    scheduled_days: 1,
    learning_steps: 0,
    reps: 1,
    lapses: 0,
    state: State.Review,
    last_review: now.toISOString(),
  };
}

export function reviewCard(snap: FsrsSnap, now: Date, rating: "again" | "good"): FsrsSnap {
  const next = scheduler.next(toCard(snap), now, rating === "again" ? Rating.Again : Rating.Good);
  return fromCard(next.card);
}

export function retrievability(snap: FsrsSnap, now: Date): number {
  const value = scheduler.get_retrievability(toCard(snap), now, false);
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function isDue(snap: FsrsSnap, now: Date): boolean {
  return new Date(snap.due).getTime() <= now.getTime();
}

export function isRelearning(snap: FsrsSnap): boolean {
  return snap.state === State.Relearning || snap.state === State.Learning;
}

function toCard(snap: FsrsSnap): Card {
  return {
    due: new Date(snap.due),
    stability: snap.stability,
    difficulty: snap.difficulty,
    elapsed_days: snap.elapsed_days,
    scheduled_days: snap.scheduled_days,
    learning_steps: snap.learning_steps,
    reps: snap.reps,
    lapses: snap.lapses,
    state: snap.state as State,
    last_review: snap.last_review ? new Date(snap.last_review) : undefined,
  };
}

function fromCard(card: Card): FsrsSnap {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : undefined,
  };
}

export { State as FsrsState };
