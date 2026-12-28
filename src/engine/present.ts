import { flashcardsOf, getFlash, getQuestion, getUnit, reference, units, type Question } from "../data/content";
import {
  acceptedCommandForms,
  commandPrompt,
  gradeCommandAnswer,
  inferShell,
  isCommandAnswer,
  isCommandQuestion,
  shellLabel,
} from "./command";
import { hashSeed, shuffle } from "./rng";

export type Format =
  | "m"
  | "t"
  | "o"
  | "p"
  | "r"
  | "c"
  | "s"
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
  correctOptions?: string[];
  accept?: string[];
  steps?: string[];
  bank?: { n: number; text: string }[];
  orderKey?: number[];
  pairs?: { left: string; right: string }[];
  choices?: string[];
  unused?: string[];
  choose?: number;
  fields?: { id: string; label: string; options: string[]; answer: string }[];
  categories?: string[];
  sortItems?: { text: string; category: string }[];
  exhibit?: { kind: "text" | "svg"; title?: string; body: string };
  objective?: string;
  explanation: string;
  fromNotes: boolean;
  answerLabel: string;
  commandHint?: string;
  acceptedForms?: string[];
};

export type UserInput =
  | { type: "choice"; value: string }
  | { type: "choices"; values: string[] }
  | { type: "text"; value: string }
  | { type: "order"; values: string[] }
  | { type: "match"; pairs: Record<string, string> }
  | { type: "config"; values: Record<string, string> }
  | { type: "sort"; values: Record<string, string> }
  | { type: "self-rate" };

const TYPED = new Set<Format>(["t", "flash-typed", "reversed-typed"]);

export function isTypedFormat(format: Format): boolean {
  return TYPED.has(format);
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function compactAnswer(value: string): string {
  return normalizeAnswer(value).replace(/\s+/g, "");
}

export function keywordTokens(value: string): string[] {
  return normalizeAnswer(value).split(" ").filter(Boolean);
}

export function keywordAnswersMatch(input: string, accepts: string[]): boolean {
  const typed = compactAnswer(input);
  if (!typed) return false;
  const inputTokens = new Set(keywordTokens(input));
  return accepts.some((accept) => {
    if (compactAnswer(accept) === typed) return true;
    const needed = keywordTokens(accept);
    return needed.length > 0 && needed.every((token) => inputTokens.has(token));
  });
}

export function flashDrillFormat(_front: string, back: string): Format {
  return isCommandAnswer(back) ? "flash-typed" : "flash-mc";
}

export function flashDelayedFormat(front: string, back: string): Format {
  if (isCommandAnswer(front)) return "reversed-typed";
  if (isCommandAnswer(back)) return "flash-typed";
  return "reversed-mc";
}

export function questionDrillFormat(question: Question): Format {
  if (question.kind === "t") return isCommandQuestion(question) ? "t" : "m";
  return question.kind;
}

export function isPbqQuestion(question: Question): boolean {
  if (question.pbq) return true;
  return question.kind === "o" || question.kind === "p" || question.kind === "c" || question.kind === "s" || question.kind === "r" || (question.kind === "t" && isCommandQuestion(question)) || !!question.exhibit;
}

export function drillFormatFor(id: string): Format {
  if (id.includes("#")) {
    const flash = getFlash(id);
    return flashDrillFormat(flash.front, flash.back);
  }
  return questionDrillFormat(getQuestion(id));
}

export function reviewFormatFor(id: string): Format {
  return drillFormatFor(id);
}

export function resolveFormat(spec: ItemSpec): Format {
  if (spec.id.includes("#")) {
    const flash = getFlash(spec.id);
    if (spec.format === "flash-typed" || spec.format === "flash-mc") return flashDrillFormat(flash.front, flash.back);
    if (spec.format === "reversed-typed" || spec.format === "reversed-mc") {
      return isCommandAnswer(flash.front) ? "reversed-typed" : "reversed-mc";
    }
    return spec.format;
  }
  const question = getQuestion(spec.id);
  if (question.kind === "t") {
    if (isCommandQuestion(question)) return "t";
    return spec.format === "m-reword" ? "m-reword" : "m";
  }
  if (question.kind === "o") return "o";
  return spec.format === "order-typed" ? question.kind : spec.format;
}

function reword(prompt: string, seed: number, id: string): string {
  const variant = hashSeed(seed, id) % 3;
  if (variant === 0) return `Exam check: ${prompt}`;
  if (variant === 1) {
    return prompt.endsWith("?") ? `${prompt.slice(0, -1)} — choose the best answer.` : `${prompt} Choose the best answer.`;
  }
  return `Recall this: ${prompt}`;
}

export function choicePrompt(prompt: string): string {
  return prompt
    .replace(/^Type the /i, "Choose the ")
    .replace(/\bType the /g, "Choose the ")
    .replace(/\btype the /g, "choose the ");
}

function displayAccept(accept: string): string {
  if (/^ctrl\+/i.test(accept)) {
    return accept
      .split("+")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join("+");
  }
  if (/^(tcp|udp)$/i.test(accept)) return accept.toUpperCase();
  return accept;
}

function preferredAccept(accepts: string[]): string {
  const cidr = accepts.find((accept) => /^\/\d{1,3}$/.test(accept));
  if (cidr) return cidr;
  return displayAccept(accepts[0] ?? "");
}

function sameChoice(left: string, right: string): boolean {
  return compactAnswer(left) === compactAnswer(right);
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

function answerShape(text: string): "number" | "short" | "phrase" {
  const trimmed = text.trim();
  if (/^\$?\d[\d,]*(?:\.\d+)?(?:\s*[A-Za-z%]+)?$/.test(trimmed) || /^\/\d{1,3}$/.test(trimmed)) return "number";
  if (trimmed.length <= 18 && !/\s{2,}/.test(trimmed) && trimmed.split(/\s+/).length <= 3) return "short";
  return "phrase";
}

function curatedDistractors(question: Question, correct: string): string[] {
  const prompt = `${question.prompt} ${correct}`.toLowerCase();
  if (/\bport\b/.test(prompt)) {
    const ports = ["20", "21", "22", "23", "25", "53", "67", "68", "80", "110", "123", "143", "161", "389", "443", "445", "3389"];
    for (const row of reference.ports) ports.push(...row.port.split(/[^\d]+/).filter(Boolean));
    return ports;
  }
  if (/\bsle\b|\bale\b|dollars/.test(prompt)) {
    const amount = Number(correct.replace(/[$,]/g, ""));
    if (Number.isFinite(amount) && amount > 0) return [String(amount / 2), String(amount * 2), String(Math.round(amount * 0.4)), "10000", "2000", "8000"];
  }
  if (/pin count|dimm/.test(prompt)) return ["200", "204", "240", "260", "262", "288"];
  if (/chmod/.test(prompt)) return ["600", "644", "700", "755", "777"];
  if (/raid|capacity|usable/.test(prompt)) return ["2", "4", "6", "8", "12"];
  if (/fat32|file size/.test(prompt)) return ["2", "4", "8", "16", "32"];
  if (/shortcut/.test(prompt)) return ["Ctrl+Shift+Esc", "Ctrl+Alt+Del", "Ctrl+Alt+Esc", "Win+X", "Ctrl+Shift+Tab"];
  if (/passing score/.test(prompt)) return ["700", "720", "750", "900"];
  if (/ascii/.test(prompt)) return ["A", "B", "C", "D", "a"];
  if (/cidr|subnet mask/.test(prompt)) return ["/8", "/16", "/24", "/32"];
  if (/tcp or udp|transport protocol/.test(prompt)) return ["TCP", "UDP", "ICMP", "TCP and UDP"];
  if (/cloud deployment|community/.test(prompt)) return ["public", "private", "hybrid", "community"];
  if (/cmos|coin-cell|cr2032/.test(prompt)) return ["CR2032", "CR2025", "CR2016", "CR2450"];
  if (/sata|drive interface|6 gbps/.test(prompt)) return ["SATA", "NVMe", "PATA", "SCSI", "SAS"];
  if (/search operator|site:/.test(prompt)) return ["site:", "filetype:", "intitle:", "inurl:", "cache:"];
  if (/tether/.test(prompt)) return ["tethering", "hotspot", "NFC", "airplane mode"];
  if (/step number/.test(prompt)) return ["1", "3", "5", "6", "7"];
  if (/acronym/.test(prompt)) return ["SDN", "WISP", "CRL", "VLAN", "SSID", "NAT", "DNS", "AES"];
  if (/extension/.test(prompt)) return [".ps1", ".bat", ".sh", ".vbs", ".py", ".js"];
  return [];
}

function typedChoicePool(question: Question, unitId: string): string[] {
  const correct = question.kind === "t" ? preferredAccept(question.accept) : "";
  const shape = answerShape(correct);
  const curated = curatedDistractors(question, correct).filter((item) => item !== correct);
  if (curated.length >= 3) return curated;
  const raw: string[] = [...curated];
  const unit = getUnit(unitId);
  for (const item of unit.questions) {
    if (item.kind === "m") raw.push(...item.options);
    if (item.kind === "t" && !isCommandQuestion(item)) raw.push(displayAccept(item.accept[0] ?? ""));
  }
  for (const flash of flashcardsOf(unitId)) {
    raw.push(flash.front);
    if (flash.back.length <= 32) raw.push(flash.back);
  }
  const shaped = raw.filter((item) => item !== correct && (shape === "phrase" || answerShape(item) === shape) && item.length <= Math.max(28, correct.length + 16));
  if (shaped.length >= 3) return shaped;
  for (const other of units) {
    for (const flash of flashcardsOf(other.id)) {
      if (flash.front.length <= 24) raw.push(flash.front);
    }
  }
  return raw.filter((item) => item !== correct && item.length <= 40);
}

export function presentItem(spec: ItemSpec, seed: number): Presented {
  const format = resolveFormat(spec);
  if (spec.id.includes("#")) return presentFlash({ ...spec, format }, seed);
  return presentQuestion({ ...spec, format }, seed);
}

function presentConvertedTyped(question: Extract<Question, { kind: "t" }>, spec: ItemSpec, seed: number, unitId: string): Presented {
  const correct = preferredAccept(question.accept);
  const prompt = spec.format === "m-reword" ? reword(choicePrompt(question.prompt), seed, spec.id) : choicePrompt(question.prompt);
  const pool = typedChoicePool(question, unitId).filter((item) => !question.accept.some((accept) => sameChoice(item, accept)) && !sameChoice(item, correct));
  const options = shuffle([correct, ...distractors(correct, pool, hashSeed(seed, spec.id))], hashSeed(seed, `${spec.id}:opt`));
  return {
    id: spec.id,
    unitId,
    format: spec.format === "m-reword" ? "m-reword" : "m",
    typed: false,
    prompt,
    options,
    correctOption: correct,
    explanation: question.explanation,
    fromNotes: question.fromNotes,
    answerLabel: correct,
    exhibit: question.exhibit,
    objective: question.objective,
  };
}

function presentCommandQuestion(question: Extract<Question, { kind: "t" }>, spec: ItemSpec, unitId: string): Presented {
  const shell = inferShell(question.prompt, question.accept, unitId);
  const forms = acceptedCommandForms(question.accept, question.prompt, unitId);
  return {
    id: spec.id,
    unitId,
    format: "t",
    typed: true,
    prompt: commandPrompt(question.prompt, shell),
    accept: question.accept,
    explanation: question.explanation,
    fromNotes: question.fromNotes,
    answerLabel: forms[0] ?? question.accept[0] ?? "",
    commandHint: `${shellLabel(shell)}. Equivalent flags, aliases, and spacing are accepted.`,
    acceptedForms: forms,
    exhibit: question.exhibit,
    objective: question.objective,
  };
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
    exhibit: question.exhibit,
    objective: question.objective,
  };
  if (question.kind === "t" && !isCommandQuestion(question)) {
    return presentConvertedTyped(question, spec, seed, unitId);
  }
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
    return presentCommandQuestion(question, spec, unitId);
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
  if (spec.format === "r") {
    if (question.kind !== "r") throw new Error(`Question ${spec.id} is not multiple response`);
    return {
      ...base,
      prompt: question.prompt,
      options: shuffle(question.options, hashSeed(seed, spec.id)),
      choose: question.choose,
      correctOptions: question.options.slice(0, question.choose),
      answerLabel: question.options.slice(0, question.choose).join(" · "),
    };
  }
  if (spec.format === "c") {
    if (question.kind !== "c") throw new Error(`Question ${spec.id} is not a configuration item`);
    return {
      ...base,
      prompt: question.prompt,
      fields: question.fields.map((field) => ({ ...field, options: shuffle(field.options, hashSeed(seed, `${spec.id}:${field.id}`)) })),
      answerLabel: question.fields.map((field) => `${field.label}: ${field.answer}`).join(" · "),
    };
  }
  if (spec.format === "s") {
    if (question.kind !== "s") throw new Error(`Question ${spec.id} is not a sorting item`);
    const extras = question.unused ?? [];
    return {
      ...base,
      prompt: question.prompt,
      categories: question.categories,
      sortItems: shuffle(
        question.items.concat(extras.map((text) => ({ text, category: "" }))),
        hashSeed(seed, spec.id),
      ),
      unused: extras,
      answerLabel: question.items.map((item) => `${item.text} → ${item.category}`).join(" · "),
    };
  }
  if (question.kind !== "p") throw new Error(`Question ${spec.id} is not a matching item`);
  const rights = shuffle(question.pairs.map((pair) => pair[1]).concat(question.unused ?? []), hashSeed(seed, spec.id));
  return {
    ...base,
    prompt: question.prompt,
    pairs: question.pairs.map(([left, right]) => ({ left, right })),
    choices: rights,
    unused: question.unused,
    answerLabel: question.pairs.map((pair) => `${pair[0]} → ${pair[1]}`).join(" · "),
  };
}

function presentCommandFlash(spec: ItemSpec, flash: ReturnType<typeof getFlash>, reverse: boolean): Presented {
  const answers = reverse ? splitFlashCommands(flash.front) : splitFlashCommands(flash.back);
  const promptCore = reverse ? flash.back : flash.front;
  const shell = inferShell(promptCore, answers, flash.unitId);
  const forms = acceptedCommandForms(answers, promptCore, flash.unitId);
  const prompt = reverse
    ? commandPrompt(`Type the command for this.\n\n${flash.back}`, shell)
    : commandPrompt(flash.front, shell);
  return {
    id: spec.id,
    unitId: flash.unitId,
    format: reverse ? "reversed-typed" : "flash-typed",
    typed: true,
    prompt,
    accept: answers,
    explanation: `${flash.front} — ${flash.back}`,
    fromNotes: flash.fromNotes,
    answerLabel: forms[0] ?? answers[0] ?? "",
    commandHint: `${shellLabel(shell)}. Equivalent flags, aliases, and spacing are accepted.`,
    acceptedForms: forms,
  };
}

function splitFlashCommands(text: string): string[] {
  if (/^capa\b/i.test(text.trim())) return ["capa -v", "capa -vv", "capa -vvv"];
  if (isCommandAnswer(text)) {
    const parts = text.split(/\s+\/\s+|,\s+/).map((part) => part.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every((part) => isCommandAnswer(part) || /^-[A-Za-z0-9-]+$/.test(part))) {
      const head = parts[0].split(/\s+/)[0];
      return parts.map((part) => (part.startsWith("-") ? `${head} ${part}` : part));
    }
    return parts.length > 1 && parts.every((part) => isCommandAnswer(part)) ? parts : [text];
  }
  return [text];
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
    if (!isCommandAnswer(flash.back)) {
      return presentFlash({ ...spec, format: "flash-mc" }, seed);
    }
    return presentCommandFlash(spec, flash, false);
  }
  if (spec.format === "reversed-typed") {
    if (!isCommandAnswer(flash.front)) {
      return presentFlash({ ...spec, format: "reversed-mc" }, seed);
    }
    return presentCommandFlash(spec, flash, true);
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
  if (item.format === "r") {
    if (input.type !== "choices" || !item.options || !item.choose) return { correct: false, proven: true };
    const expected = new Set(item.correctOptions ?? []);
    const chosen = new Set(input.values);
    const correct = chosen.size === item.choose && expected.size === item.choose && [...chosen].every((value) => expected.has(value));
    return { correct, proven: true };
  }
  if (item.format === "c") {
    const correct = input.type === "config" && !!item.fields && item.fields.every((field) => input.values[field.id] === field.answer);
    return { correct, proven: true };
  }
  if (item.format === "s") {
    if (input.type !== "sort" || !item.sortItems) return { correct: false, proven: true };
    const needed = item.sortItems.filter((row) => row.category);
    const unused = new Set(item.unused ?? []);
    const correct =
      needed.every((row) => input.values[row.text] === row.category) &&
      [...unused].every((text) => !input.values[text] || input.values[text] === "Unused");
    return { correct, proven: true };
  }
  if (item.format === "t" || item.format === "flash-typed" || item.format === "reversed-typed") {
    if (input.type !== "text") return { correct: false, proven: true };
    const accepts = item.accept ?? [];
    const commandItem = accepts.some((accept) => isCommandAnswer(accept));
    const correct = commandItem
      ? gradeCommandAnswer(input.value, accepts, item.prompt, item.unitId)
      : keywordAnswersMatch(input.value, accepts);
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
    if (question.kind === "t" && isCommandQuestion(question)) specs.push({ id: question.id, format: "t" });
    else if (question.kind === "o") specs.push({ id: question.id, format: "o" });
    else continue;
    used.add(question.id);
  }
  const flashes = flashcardsOf(unitId);
  let factsAdded = 0;
  for (const flash of shuffle(flashes.filter((item) => isCommandAnswer(item.front) || isCommandAnswer(item.back)), seed)) {
    if (factsAdded >= 4) break;
    specs.push({ id: flash.id, format: flashDelayedFormat(flash.front, flash.back) });
    used.add(flash.id);
    factsAdded += 1;
  }
  for (const flash of shuffle(flashes.filter((item) => !used.has(item.id)), seed + 1)) {
    if (specs.length >= 10) break;
    specs.push({ id: flash.id, format: isCommandAnswer(flash.front) ? "reversed-typed" : "reversed-mc" });
    used.add(flash.id);
  }
  for (const question of shuffle(unit.questions.filter((item) => (item.kind === "m" || item.kind === "r" || (item.kind === "t" && !isCommandQuestion(item))) && !used.has(item.id)), seed + 2)) {
    if (specs.length >= 14) break;
    specs.push({ id: question.id, format: question.kind === "r" ? "r" : "m-reword" });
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
      specs.push({ id: question.id, format: questionDrillFormat(question) });
    }
  });
  if (specs.length < 15) {
    const used = new Set(specs.map((spec) => spec.id));
    const flashes = shuffle(unitIds.flatMap((id) => flashcardsOf(id)), seed + 11);
    for (const flash of flashes) {
      if (specs.length >= 16) break;
      if (used.has(flash.id)) continue;
      specs.push({ id: flash.id, format: flashDrillFormat(flash.front, flash.back) });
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
    for (const question of pool.slice(0, counts[index])) specs.push({ id: question.id, format: questionDrillFormat(question) });
  });
  return shuffle(specs, seed + 5);
}
