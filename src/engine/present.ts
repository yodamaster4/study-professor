import { flashcardsOf, getFlash, getQuestion, getUnit, isTypedFact, shortAnswer } from "../data/content";
import { hashSeed, shuffle } from "./rng";

export type Format =
  | "m"
  | "t"
  | "o"
  | "p"
  | "m-reword"
  | "order-typed"
  | "flash-mc"
  | "flash-typed"
  | "reversed-mc"
  | "reversed-typed";

export type ItemSpec = { id: string; format: Format };

export type Presented = {
  id: string;
  unitId: string;
  format: Format;
  typed: boolean;
  prompt: string;
  options?: string[];
  correctOption?: string;
  accept?: string[];
  steps?: string[];
  bank?: { n: number; text: string }[];
  orderKey?: number[];
  pairs?: { left: string; right: string }[];
  choices?: string[];
  explanation: string;
  fromNotes: boolean;
  answerLabel: string;
};

export type UserInput =
  | { type: "choice"; value: string }
  | { type: "text"; value: string }
  | { type: "order"; values: string[] }
  | { type: "match"; pairs: Record<string, string> }
  | { type: "self-rate" };

const TYPED = new Set<Format>(["t", "order-typed", "flash-typed", "reversed-typed"]);

export function isTypedFormat(format: Format): boolean {
  return TYPED.has(format);
}

export function normalizeAnswer(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function drillFormatFor(id: string): Format {
  if (id.includes("#")) return shortAnswer(getFlash(id).back) ? "flash-typed" : "flash-mc";
  return getQuestion(id).kind;
}

export function reviewFormatFor(id: string): Format {
  return drillFormatFor(id);
}

function reword(prompt: string, seed: number, id: string): string {
  const variant = hashSeed(seed, id) % 3;
  if (variant === 0) return `Exam check: ${prompt}`;
  if (variant === 1) {
    return prompt.endsWith("?") ? `${prompt.slice(0, -1)} — choose the best answer.` : `${prompt} Choose the best answer.`;
  }
  return `Recall this: ${prompt}`;
}

function distractors(correct: string, pool: string[], seed: number): string[] {
  const unique = [...new Set(pool.filter((item) => item !== correct && item.trim().length > 0))];
  const picked = shuffle(unique, seed).slice(0, 3);
  let spare = 1;
  while (picked.length < 3) {
    picked.push(`None of these ${spare}`);
    spare += 1;
  }
  return picked;
}

export function presentItem(spec: ItemSpec, seed: number): Presented {
  if (spec.id.includes("#")) return presentFlash(spec, seed);
  return presentQuestion(spec, seed);
}

function presentQuestion(spec: ItemSpec, seed: number): Presented {
  const question = getQuestion(spec.id);
  const unitId = unitIdOfQuestion(question.id);
  const base = {
    id: spec.id,
    unitId,
    format: spec.format,
    typed: isTypedFormat(spec.format),
    fromNotes: question.fromNotes,
    explanation: question.explanation,
  };
  if (spec.format === "m" || spec.format === "m-reword") {
    if (question.kind !== "m") throw new Error(`Question ${spec.id} is not multiple choice`);
    const correct = question.options[0];
    return {
      ...base,
      prompt: spec.format === "m-reword" ? reword(question.prompt, seed, spec.id) : question.prompt,
      options: shuffle(question.options, hashSeed(seed, spec.id)),
      correctOption: correct,
      answerLabel: correct,
    };
  }
  if (spec.format === "t") {
    if (question.kind !== "t") throw new Error(`Question ${spec.id} is not typed`);
    return { ...base, prompt: question.prompt, accept: question.accept, answerLabel: question.accept[0] ?? "" };
  }
  if (spec.format === "o") {
    if (question.kind !== "o") throw new Error(`Question ${spec.id} is not ordered`);
    return {
      ...base,
      prompt: question.prompt,
      steps: question.steps,
      bank: shuffle(question.steps, hashSeed(seed, spec.id)).map((text, index) => ({ n: index + 1, text })),
      answerLabel: question.steps.join(" → "),
    };
  }
  if (spec.format === "order-typed") {
    if (question.kind !== "o") throw new Error(`Question ${spec.id} is not ordered`);
    const indexed = question.steps.map((text, correctIndex) => ({ text, correctIndex }));
    const bank = shuffle(indexed, hashSeed(seed, spec.id));
    const orderKey = question.steps.map((_, correctIndex) => bank.findIndex((item) => item.correctIndex === correctIndex) + 1);
    const shown = bank.map((item, index) => `${index + 1}. ${item.text}`).join("\n");
    return {
      ...base,
      prompt: `Type the step numbers in the correct order, separated by commas.\n\n${shown}`,
      bank: bank.map((item, index) => ({ n: index + 1, text: item.text })),
      orderKey,
      steps: question.steps,
      answerLabel: orderKey.join(", "),
      explanation: `${question.explanation}\n\nOrder: ${question.steps.join(" → ")}`,
    };
  }
  if (question.kind !== "p") throw new Error(`Question ${spec.id} is not a matching item`);
  const rights = shuffle(question.pairs.map((pair) => pair[1]), hashSeed(seed, spec.id));
  return {
    ...base,
    prompt: question.prompt,
    pairs: question.pairs.map(([left, right]) => ({ left, right })),
    choices: rights,
    answerLabel: question.pairs.map((pair) => `${pair[0]} → ${pair[1]}`).join(" · "),
  };
}

function presentFlash(spec: ItemSpec, seed: number): Presented {
  const flash = getFlash(spec.id);
  const siblings = flashcardsOf(flash.unitId);
  const explanation = `${flash.front} — ${flash.back}`;
  const base = {
    id: spec.id,
    unitId: flash.unitId,
    format: spec.format,
    typed: isTypedFormat(spec.format),
    fromNotes: flash.fromNotes,
    explanation,
  };
  if (spec.format === "flash-typed") {
    return { ...base, prompt: flash.front, accept: [flash.back], answerLabel: flash.back };
  }
  if (spec.format === "reversed-typed") {
    return {
      ...base,
      prompt: `Type the term for this definition.\n\n${flash.back}`,
      accept: [flash.front],
      answerLabel: flash.front,
    };
  }
  if (spec.format === "reversed-mc") {
    const options = shuffle(
      [flash.front, ...distractors(flash.front, siblings.map((item) => item.front), hashSeed(seed, spec.id))],
      hashSeed(seed, `${spec.id}:opt`),
    );
    return { ...base, prompt: flash.back, options, correctOption: flash.front, answerLabel: flash.front };
  }
  const options = shuffle(
    [flash.back, ...distractors(flash.back, siblings.map((item) => item.back), hashSeed(seed, spec.id))],
    hashSeed(seed, `${spec.id}:opt`),
  );
  return { ...base, prompt: flash.front, options, correctOption: flash.back, answerLabel: flash.back };
}

function unitIdOfQuestion(id: string): string {
  const unitId = id.slice(0, id.lastIndexOf("-"));
  getUnit(unitId);
  return unitId;
}

export function gradeItem(item: Presented, input: UserInput): { correct: boolean; proven: boolean } {
  if (input.type === "self-rate") return { correct: false, proven: false };
  if (item.format === "m" || item.format === "m-reword" || item.format === "flash-mc" || item.format === "reversed-mc") {
    return { correct: input.type === "choice" && input.value === item.correctOption, proven: true };
  }
  if (item.format === "t" || item.format === "flash-typed" || item.format === "reversed-typed") {
    if (input.type !== "text") return { correct: false, proven: true };
    const typed = normalizeAnswer(input.value);
    const correct = typed.length > 0 && (item.accept ?? []).some((accept) => normalizeAnswer(accept) === typed);
    return { correct, proven: true };
  }
  if (item.format === "o") {
    const correct =
      input.type === "order" &&
      !!item.steps &&
      input.values.length === item.steps.length &&
      input.values.every((value, index) => value === item.steps?.[index]);
    return { correct, proven: true };
  }
  if (item.format === "order-typed") {
    if (input.type !== "text" || !item.orderKey) return { correct: false, proven: true };
    const numbers = input.value.split(/[^0-9]+/).filter(Boolean).map(Number);
    const correct = numbers.length === item.orderKey.length && numbers.every((number, index) => number === item.orderKey?.[index]);
    return { correct, proven: true };
  }
  const correct =
    input.type === "match" && !!item.pairs && item.pairs.length > 0 && item.pairs.every((pair) => input.pairs[pair.left] === pair.right);
  return { correct, proven: true };
}

export function buildMixedSpecs(unitId: string, earlierUnitIds: string[], seed: number): ItemSpec[] {
  const current = getUnit(unitId).questions.map((question) => question.id);
  const earlier = earlierUnitIds.flatMap((id) => getUnit(id).questions.map((question) => question.id));
  if (earlier.length === 0) return shuffle(current.map((id) => ({ id, format: drillFormatFor(id) })), seed);
  const earlierCount = Math.min(earlier.length, Math.max(1, Math.round(current.length / 2)));
  const picked = shuffle(earlier, seed).slice(0, earlierCount);
  return shuffle([...current, ...picked].map((id) => ({ id, format: drillFormatFor(id) })), seed + 1);
}

export function buildDelayedSpecs(unitId: string, seed: number): ItemSpec[] {
  const unit = getUnit(unitId);
  const specs: ItemSpec[] = [];
  const used = new Set<string>();
  for (const question of unit.questions) {
    if (question.kind === "t") specs.push({ id: question.id, format: "t" });
    else if (question.kind === "o") specs.push({ id: question.id, format: "order-typed" });
    else continue;
    used.add(question.id);
  }
  const flashes = flashcardsOf(unitId);
  let factsAdded = 0;
  for (const flash of shuffle(flashes.filter((item) => isTypedFact(item.front, item.back)), seed)) {
    if (factsAdded >= 4) break;
    const format: Format = shortAnswer(flash.front) ? "reversed-typed" : shortAnswer(flash.back) ? "flash-typed" : "reversed-mc";
    if (format === "reversed-mc") continue;
    specs.push({ id: flash.id, format });
    used.add(flash.id);
    factsAdded += 1;
  }
  for (const flash of shuffle(flashes.filter((item) => !used.has(item.id)), seed + 1)) {
    if (specs.length >= 10) break;
    specs.push({ id: flash.id, format: shortAnswer(flash.front) ? "reversed-typed" : "reversed-mc" });
    used.add(flash.id);
  }
  for (const question of shuffle(unit.questions.filter((item) => item.kind === "m" && !used.has(item.id)), seed + 2)) {
    if (specs.length >= 14) break;
    specs.push({ id: question.id, format: "m-reword" });
    used.add(question.id);
  }
  const pair = unit.questions.find((item) => item.kind === "p" && !used.has(item.id));
  if (pair && specs.length < 16) specs.push({ id: pair.id, format: "p" });
  return shuffle(specs, seed + 4);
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

export function buildBossSpecs(unitIds: string[], seed: number): ItemSpec[] {
  const groups = unitIds.map((id) => getUnit(id).questions);
  const total = groups.reduce((sum, questions) => sum + questions.length, 0);
  const questionTarget = Math.min(18, total);
  let counts = allocate(groups.map((questions) => questions.length), questionTarget);
  counts = counts.map((count, index) => Math.min(count, groups[index].length));
  const specs: ItemSpec[] = [];
  groups.forEach((questions, index) => {
    for (const question of shuffle(questions, seed + index + 1).slice(0, counts[index] ?? 0)) {
      specs.push({ id: question.id, format: question.kind });
    }
  });
  if (specs.length < 15) {
    const used = new Set(specs.map((spec) => spec.id));
    const flashes = shuffle(unitIds.flatMap((id) => flashcardsOf(id)), seed + 11);
    for (const flash of flashes) {
      if (specs.length >= 16) break;
      if (used.has(flash.id)) continue;
      specs.push({ id: flash.id, format: shortAnswer(flash.back) ? "flash-typed" : "flash-mc" });
      used.add(flash.id);
    }
  }
  return shuffle(specs, seed + 13);
}

export function buildMockSpecs(domains: { id: string; examPercent: number | null; unitIds: string[] }[], seed: number): ItemSpec[] {
  const pools = domains.map((domain) =>
    shuffle(
      domain.unitIds.flatMap((id) => getUnit(id).questions),
      seed + domain.id.length,
    ),
  );
  const weights = domains.map((domain, index) => domain.examPercent ?? pools[index].length);
  let counts = allocate(weights, 30);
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
  const specs: ItemSpec[] = [];
  pools.forEach((pool, index) => {
    for (const question of pool.slice(0, counts[index])) specs.push({ id: question.id, format: question.kind });
  });
  return shuffle(specs, seed + 5);
}
