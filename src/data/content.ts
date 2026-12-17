import rawUnits from "./units.json";
import rawTracks from "./tracks.json";
import rawReference from "./reference.json";

export type TrackId = "c1" | "c2" | "sec" | "thm";

export type StudyLine = { text: string; fromNotes: boolean };
export type StudyCard = { id: string; title: string; lines: StudyLine[] };

type QuestionBase = { id: string; prompt: string; fromNotes: boolean; explanation: string };
export type Question =
  | (QuestionBase & { kind: "m"; options: string[] })
  | (QuestionBase & { kind: "t"; accept: string[] })
  | (QuestionBase & { kind: "o"; steps: string[] })
  | (QuestionBase & { kind: "p"; pairs: [string, string][] });

export type Unit = {
  id: string;
  track: TrackId;
  code: string;
  name: string;
  weight: string;
  ref: string;
  cards: StudyCard[];
  questions: Question[];
};

export type Flashcard = {
  id: string;
  unitId: string;
  cardId: string;
  cardIndex: number;
  lineIndex: number;
  front: string;
  back: string;
  fromNotes: boolean;
};

export type TrackInfo = { key: TrackId; short: string; title: string; info: string };

export type Domain = {
  id: string;
  track: TrackId;
  weightKey: string;
  name: string;
  examPercent: number | null;
  unitIds: string[];
  optional: boolean;
};

export type Reference = typeof rawReference;

const EXAM_NAMES: Record<string, string> = {
  "13%": "Mobile devices",
  "Networking 23%": "Networking",
  "Hardware 25%": "Hardware",
  "11%": "Virtualization and cloud",
  "Troubleshooting 28%": "Troubleshooting",
  "OS 28%": "Operating systems",
  "Security 28%": "Security",
  "23%": "Software troubleshooting",
  "Ops 21%": "Operational procedures",
  "General 12%": "General concepts",
  "Threats 22%": "Threats, vulnerabilities, and mitigations",
  "Architecture 18%": "Security architecture",
  "Operations 28%": "Security operations",
  "Program mgmt 20%": "Security program management",
  "new version": "Security+ V8 preview",
  "Your notes": "Your notes",
};

function asQuestion(raw: (typeof rawUnits)[number]["questions"][number]): Question {
  const base = {
    id: raw.id,
    prompt: raw.prompt,
    fromNotes: raw.fromNotes,
    explanation: raw.explanation,
  };
  if (raw.kind === "m") return { ...base, kind: "m", options: raw.options ?? [] };
  if (raw.kind === "t") return { ...base, kind: "t", accept: raw.accept ?? [] };
  if (raw.kind === "o") return { ...base, kind: "o", steps: raw.steps ?? [] };
  return { ...base, kind: "p", pairs: (raw.pairs ?? []) as [string, string][] };
}

export const units: Unit[] = rawUnits.map((unit) => ({
  id: unit.id,
  track: unit.track as TrackId,
  code: unit.code,
  name: unit.name,
  weight: unit.weight,
  ref: unit.ref,
  cards: unit.cards,
  questions: unit.questions.map(asQuestion),
}));

export const tracks: TrackInfo[] = rawTracks.map((track) => ({
  key: track.key as TrackId,
  short: track.short,
  title: track.title,
  info: track.info,
}));

export const reference: Reference = rawReference;

const unitMap = new Map(units.map((unit) => [unit.id, unit]));
const questionMap = new Map<string, { question: Question; unit: Unit }>();
const flashMap = new Map<string, Flashcard>();
const flashesByUnit = new Map<string, Flashcard[]>();

for (const unit of units) {
  const flashes: Flashcard[] = [];
  unit.questions.forEach((question) => questionMap.set(question.id, { question, unit }));
  unit.cards.forEach((card, cardIndex) => {
    card.lines.forEach((line, lineIndex) => {
      const split = line.text.indexOf(" — ");
      if (split <= 0 || /^(Tip|Trap):/.test(line.text)) return;
      const flash: Flashcard = {
        id: `${unit.id}#${cardIndex}.${lineIndex}`,
        unitId: unit.id,
        cardId: card.id,
        cardIndex,
        lineIndex,
        front: line.text.slice(0, split),
        back: line.text.slice(split + 3),
        fromNotes: line.fromNotes,
      };
      flashes.push(flash);
      flashMap.set(flash.id, flash);
    });
  });
  flashesByUnit.set(unit.id, flashes);
}

function examPercent(weight: string): number | null {
  if (weight === "new version" || weight === "Your notes" || weight.startsWith("Section")) return null;
  const match = weight.match(/(\d+)%/);
  return match ? Number(match[1]) : null;
}

export const domains: Domain[] = [];
for (const track of tracks) {
  const seen = new Map<string, Domain>();
  for (const unit of units.filter((item) => item.track === track.key)) {
    let domain = seen.get(unit.weight);
    if (!domain) {
      domain = {
        id: `${track.key}:${unit.weight}`,
        track: track.key,
        weightKey: unit.weight,
        name: EXAM_NAMES[unit.weight] ?? unit.name,
        examPercent: examPercent(unit.weight),
        unitIds: [],
        optional: unit.weight === "new version",
      };
      seen.set(unit.weight, domain);
      domains.push(domain);
    }
    domain.unitIds.push(unit.id);
  }
}

export function getUnit(id: string): Unit {
  const unit = unitMap.get(id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}

export function getQuestion(id: string): Question {
  const found = questionMap.get(id);
  if (!found) throw new Error(`Unknown question ${id}`);
  return found.question;
}

export function getFlash(id: string): Flashcard {
  const flash = flashMap.get(id);
  if (!flash) throw new Error(`Unknown flashcard ${id}`);
  return flash;
}

export function questionExists(id: string): boolean {
  return questionMap.has(id);
}

export function itemExists(id: string): boolean {
  return questionMap.has(id) || flashMap.has(id);
}

export function unitIdOfItem(id: string): string {
  if (id.includes("#")) return getFlash(id).unitId;
  return questionMap.get(id)?.unit.id ?? getFlash(id).unitId;
}

export function flashcardsOf(unitId: string): Flashcard[] {
  return flashesByUnit.get(unitId) ?? [];
}

export function unitsInTrack(track: TrackId): Unit[] {
  return units.filter((unit) => unit.track === track);
}

export function domainsOf(track: TrackId): Domain[] {
  return domains.filter((domain) => domain.track === track);
}

export function getDomain(id: string): Domain {
  const domain = domains.find((item) => item.id === id);
  if (!domain) throw new Error(`Unknown domain ${id}`);
  return domain;
}

export function getTrack(id: TrackId): TrackInfo {
  const track = tracks.find((item) => item.key === id);
  if (!track) throw new Error(`Unknown track ${id}`);
  return track;
}

export function isOptionalUnit(unit: Unit): boolean {
  return unit.weight === "new version";
}

export function allItemIds(unitId: string): string[] {
  const unit = getUnit(unitId);
  return unit.questions.map((question) => question.id).concat(flashcardsOf(unitId).map((flash) => flash.id));
}

export function shortAnswer(text: string): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 6 && text.trim().length <= 48;
}

export function isTypedFact(front: string, back: string): boolean {
  const term = front.trim();
  if (/^[A-Z0-9][A-Z0-9+./&-]{1,14}$/.test(term)) return true;
  if (/\b\d{2,5}\b/.test(front) || /\b\d{2,5}\b/.test(back)) return true;
  return /\b(sudo|nmap|tcpdump|ipconfig|netstat|chmod|grep|powershell|crontab|systemctl|ssh|scp|dig|whoami|git)\b/i.test(`${front} ${back}`);
}

export function contentCounts() {
  let notesQ = 0;
  let notesL = 0;
  let chars = 0;
  let flashes = 0;
  for (const unit of units) {
    chars += unit.code.length + unit.name.length + unit.weight.length + unit.ref.length;
    for (const card of unit.cards) {
      chars += card.title.length;
      for (const line of card.lines) {
        chars += line.text.length;
        if (line.fromNotes) notesL++;
      }
    }
    flashes += flashcardsOf(unit.id).length;
    for (const question of unit.questions) {
      chars += question.prompt.length + question.explanation.length;
      if (question.fromNotes) notesQ++;
      if (question.kind === "m") for (const option of question.options) chars += option.length;
      if (question.kind === "t") for (const accept of question.accept) chars += accept.length;
      if (question.kind === "o") for (const step of question.steps) chars += step.length;
      if (question.kind === "p") for (const pair of question.pairs) chars += pair[0].length + pair[1].length;
    }
  }
  return {
    units: units.length,
    cards: units.reduce((sum, unit) => sum + unit.cards.length, 0),
    flashes,
    questions: units.reduce((sum, unit) => sum + unit.questions.length, 0),
    notesQ,
    notesL,
    chars,
  };
}
