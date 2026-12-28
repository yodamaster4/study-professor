import type { Question } from "../data/content";

export type ShellFamily = "windows" | "powershell" | "unix" | "filter" | "any";

const WINDOWS_HEADS = new Set([
  "cd",
  "chdir",
  "dir",
  "md",
  "mkdir",
  "rd",
  "rmdir",
  "copy",
  "xcopy",
  "robocopy",
  "move",
  "del",
  "erase",
  "ren",
  "rename",
  "type",
  "more",
  "cls",
  "help",
  "tree",
  "format",
  "chkdsk",
  "sfc",
  "dism",
  "diskpart",
  "gpupdate",
  "gpresult",
  "shutdown",
  "ipconfig",
  "ping",
  "tracert",
  "pathping",
  "nslookup",
  "netstat",
  "net",
  "netsh",
  "hostname",
  "whoami",
  "winver",
  "tasklist",
  "taskkill",
  "driverquery",
  "systeminfo",
  "bootrec",
  "cipher",
  "compact",
  "attrib",
  "find",
  "findstr",
  "where",
  "echo",
  "set",
  "ver",
  "vol",
  "label",
  "wmic",
  "mmc",
  "start",
  "msinfo32",
  "resmon",
  "msconfig",
  "regedit",
  "cleanmgr",
  "dfrgui",
  "eventvwr",
  "diskmgmt",
  "taskschd",
  "devmgmt",
  "certmgr",
  "lusrmgr",
  "perfmon",
  "gpedit",
  "services",
  "icacls",
  "cacls",
]);

const UNIX_HEADS = new Set([
  "ls",
  "pwd",
  "cd",
  "cat",
  "less",
  "more",
  "man",
  "grep",
  "egrep",
  "fgrep",
  "find",
  "chmod",
  "chown",
  "chgrp",
  "mv",
  "cp",
  "rm",
  "mkdir",
  "rmdir",
  "touch",
  "nano",
  "vim",
  "vi",
  "head",
  "tail",
  "wc",
  "sort",
  "uniq",
  "cut",
  "awk",
  "sed",
  "ps",
  "top",
  "kill",
  "df",
  "du",
  "free",
  "uname",
  "id",
  "passwd",
  "useradd",
  "usermod",
  "groupadd",
  "umask",
  "ln",
  "tar",
  "gzip",
  "gunzip",
  "zip",
  "unzip",
  "wget",
  "curl",
  "ssh",
  "scp",
  "sftp",
  "ping",
  "traceroute",
  "tracepath",
  "dig",
  "nslookup",
  "host",
  "ifconfig",
  "ip",
  "ss",
  "netstat",
  "route",
  "arp",
  "hostname",
  "whoami",
  "sudo",
  "su",
  "apt",
  "apt-get",
  "dnf",
  "yum",
  "systemctl",
  "service",
  "journalctl",
  "crontab",
  "mount",
  "umount",
  "echo",
  "export",
  "alias",
  "history",
  "which",
  "whereis",
  "file",
  "stat",
  "chsh",
  "python",
  "python3",
  "bash",
  "sh",
  "zsh",
  "nc",
  "ncat",
  "netcat",
  "ufw",
  "iptables",
  "nmap",
  "tcpdump",
  "hydra",
  "gobuster",
  "sqlmap",
  "john",
  "hashcat",
  "msfconsole",
  "msfvenom",
  "unshadow",
  "zip2john",
  "rar2john",
  "ssh2john",
  "sha256sum",
  "md5sum",
  "gpg",
  "ssh-keygen",
  "clear",
  "cls",
  "dirb",
  "hashid",
  "hash-identifier",
  "capa",
  "exiftool",
  "rlwrap",
  "socat",
  "stty",
  "fg",
  "bg",
]);

const WINDOWS_UNITS = new Set(["c2b", "c2c", "c2d", "c2i", "c2l", "t3", "t4"]);
const UNIX_UNITS = new Set(["c2e", "t2", "t5", "t6", "t9", "t10", "tn3"]);

const ALIAS_GROUPS = [
  ["cls", "clear"],
  ["md", "mkdir"],
  ["rd", "rmdir"],
  ["del", "erase"],
  ["ren", "rename"],
  ["cd", "chdir"],
  ["nc", "ncat", "netcat"],
  ["traceroute", "tracert"],
  ["more", "less"],
  ["python", "python3"],
];

const POWERSHELL_ALIASES: Record<string, string[]> = {
  "get-childitem": ["gci", "ls", "dir"],
  "set-location": ["sl", "cd", "chdir"],
  "get-content": ["gc", "cat", "type"],
  "copy-item": ["copy", "cp", "cpi"],
  "move-item": ["move", "mv", "mi"],
  "remove-item": ["del", "erase", "rd", "rmdir", "rm", "ri"],
  "new-item": ["ni"],
  "get-process": ["gps", "ps"],
  "get-service": ["gsv"],
  "get-help": ["help", "man"],
  "get-command": ["gcm"],
  "write-output": ["echo", "write"],
  "select-object": ["select"],
  "where-object": ["where", "?"],
  "foreach-object": ["foreach", "%"],
  "get-filehash": ["gfh"],
};

const FLAG_ALIASES: Record<string, Record<string, string>> = {
  ls: { "-h": "--help", "--help": "--help", "-r": "-r", "-R": "-r", "--recursive": "-r" },
  grep: { "-r": "-r", "-R": "-r", "--recursive": "-r", "-i": "-i", "--ignore-case": "-i", "-h": "--help", "--help": "--help" },
  nmap: {},
  ping: { "-h": "--help", "--help": "--help" },
  df: { "-h": "-h", "--human-readable": "-h" },
  chown: { "-r": "-r", "--recursive": "-r" },
  chmod: { "-r": "-r", "--recursive": "-r" },
  dig: {},
  nslookup: {},
  host: { "-t": "-t" },
};

const VALUE_FLAGS: Record<string, Set<string>> = {
  nc: new Set(["-p", "-lport"]),
  ncat: new Set(["-p"]),
  netcat: new Set(["-p"]),
  ping: new Set(["-n", "-c", "-w", "-i", "-t"]),
  nmap: new Set(["-p", "-o", "-oN", "-oX", "-oG", "-iL", "-T"]),
  grep: new Set(["-e", "-f", "-m", "-A", "-B", "-C"]),
  find: new Set(["-name", "-iname", "-type", "-size", "-user", "-mtime"]),
  chmod: new Set([]),
  crontab: new Set(["-u"]),
  ufw: new Set([]),
  hydra: new Set(["-l", "-L", "-p", "-P", "-t", "-s"]),
  gobuster: new Set(["-u", "-w", "-x", "-d", "-t", "-o"]),
  sqlmap: new Set(["-u", "-r", "-D", "-T", "--level", "--risk"]),
  tcpdump: new Set(["-i", "-w", "-r", "-c"]),
  john: new Set(["--wordlist", "--format", "--rules"]),
  hashcat: new Set(["-m", "-a", "-o"]),
  msfvenom: new Set(["-p", "-f", "-o", "-e"]),
  taskkill: new Set(["/pid", "/im", "-pid", "-im"]),
  "stop-process": new Set(["-id", "-name"]),
  tasklist: new Set(["/fi", "-fi"]),
  gpupdate: new Set(["/target", "-target"]),
  nslookup: new Set(["-type", "-query", "-q"]),
  host: new Set(["-t"]),
  dig: new Set([]),
  capa: new Set([]),
  chkdsk: new Set([]),
  ipconfig: new Set([]),
  netstat: new Set([]),
  shutdown: new Set(["/t", "-t", "/m", "-m"]),
  format: new Set(["/fs", "-fs"]),
  scp: new Set(["-P", "-i", "-p"]),
  ssh: new Set(["-p", "-i", "-l"]),
  curl: new Set(["-X", "-d", "-H", "-A", "-o", "-u", "-b", "-c"]),
  wget: new Set(["-O", "-o", "-P"]),
  python3: new Set(["-m", "-c"]),
  python: new Set(["-m", "-c"]),
};

const CLUSTERABLE = new Set(["ls", "nc", "ncat", "netcat", "netstat", "ss", "ps", "tar", "grep", "df"]);

const ATOMIC_FLAGS = new Set([
  "-sn",
  "-ss",
  "-st",
  "-su",
  "-sv",
  "-sc",
  "-sa",
  "-o",
  "-ox",
  "-on",
  "-og",
  "-p-",
  "-t4",
  "-t5",
  "--help",
  "--version",
  "--force",
  "--wordlist",
  "--format",
  "--batch",
  "--dbs",
  "--dump",
  "--wizard",
  "--level",
  "--risk",
  "--tables",
  "--columns",
]);

const POWERSHELL_VERBS = new Set([
  "add",
  "clear",
  "compare",
  "connect",
  "convertfrom",
  "convertto",
  "copy",
  "disable",
  "disconnect",
  "enable",
  "enter",
  "exit",
  "export",
  "find",
  "foreach",
  "get",
  "group",
  "import",
  "install",
  "invoke",
  "measure",
  "move",
  "new",
  "out",
  "read",
  "receive",
  "register",
  "remove",
  "rename",
  "resolve",
  "restart",
  "restore",
  "resume",
  "save",
  "select",
  "send",
  "set",
  "sort",
  "split",
  "start",
  "stop",
  "suspend",
  "test",
  "uninstall",
  "unregister",
  "update",
  "where",
  "write",
]);

const AMBIGUOUS_BARE_HEADS = new Set(["format", "services", "tree"]);

/** Shell and tool names that are not a command line until they have arguments. */
const BARE_TOOL_OR_SHELL = new Set([
  "bash",
  "zsh",
  "sh",
  "fish",
  "nmap",
  "hashcat",
  "hydra",
  "gobuster",
  "sqlmap",
  "john",
  "msfconsole",
  "msfvenom",
  "capa",
  "wireshark",
  "tcpdump",
  "burp",
  "nikto",
  "dirb",
]);

const COMMAND_SUBCOMMANDS: Record<string, Set<string>> = {
  apt: new Set(["update", "install", "upgrade", "remove", "search", "list"]),
  "apt-get": new Set(["update", "install", "upgrade", "remove", "search"]),
  dnf: new Set(["install", "upgrade", "remove", "search"]),
  gobuster: new Set(["dir", "dns", "vhost"]),
  host: new Set(["-t"]),
  ip: new Set(["addr", "address", "link", "route", "a", "r"]),
  net: new Set(["use", "user", "start", "stop", "view", "share", "localgroup"]),
  ps: new Set(["aux", "ef", "ax"]),
  service: new Set(["--status-all"]),
  systemctl: new Set(["start", "stop", "enable", "disable", "status", "restart"]),
  ufw: new Set(["allow", "deny", "enable", "disable", "status", "delete", "reject"]),
  yum: new Set(["install", "upgrade", "remove", "search"]),
};

const COMMAND_BARE_ARGS: Record<string, Set<string>> = {
  dig: new Set(["a", "aaaa", "mx", "ns", "txt", "cname", "soa", "ptr", "any"]),
  host: new Set(["a", "aaaa", "mx", "ns", "txt", "cname", "soa", "ptr"]),
  nslookup: new Set(["a", "aaaa", "mx", "ns", "txt", "cname", "soa", "ptr"]),
  ps: new Set(["aux", "ef"]),
};

const DNS_RECORD_TYPES = new Set(["a", "aaaa", "mx", "ns", "txt", "cname", "soa", "ptr", "any"]);

const NUMERIC_ARG_HEADS = new Set([
  "chmod",
  "hashcat",
  "hydra",
  "kill",
  "nc",
  "ncat",
  "netcat",
  "nmap",
  "ping",
  "shutdown",
  "taskkill",
  "ufw",
]);

export function isAcronymToken(text: string): boolean {
  return /^[A-Z0-9][A-Z0-9+./&-]{1,14}$/.test(text.trim());
}

export function splitCommandList(text: string): string[] {
  return text
    .split(/\s+\/\s+|,\s+|\s+and\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function headOf(token: string): string {
  return token.replace(/\.exe$/i, "").replace(/\.msc$/i, "").toLowerCase();
}

function isCmdlet(token: string): boolean {
  const match = token.match(/^([A-Z][a-z]+)-([A-Z][A-Za-z0-9]*)$/);
  if (!match) return false;
  if (!POWERSHELL_VERBS.has(match[1].toLowerCase())) return false;
  return /[a-z]/.test(match[2]);
}

function tokenizeCommand(text: string): string[] {
  const tokens: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) tokens.push(match[1] ?? match[2] ?? match[3] ?? "");
  return tokens.filter(Boolean);
}

function isShebangCommand(text: string): boolean {
  return /^#!\s*\/\S+$/.test(text.trim());
}

function isWiresharkFilter(text: string): boolean {
  return /^[A-Za-z][\w-]*(?:\.[\w-]+)+\s*(?:==|!=|>=|<=|>|<|\beq\b|\bne\b|\bcontains\b|\bmatches\b)\s*\S+$/i.test(text.trim());
}

function isKnownCommandHead(head: string): boolean {
  return WINDOWS_HEADS.has(head) || UNIX_HEADS.has(head) || head === "sudo";
}

function isCliToken(token: string, head: string): boolean {
  if (!token || token === "/") return token === "/";
  if (token.startsWith("-") || (token.startsWith("/") && token.length > 1)) return true;
  if (/^["'].*["']$/.test(token)) return true;
  if (/[\\/@:=+.~]/.test(token)) return true;
  if (/^\d+(?:\.\d+)?(?:\/[A-Za-z]+)?$/.test(token)) return NUMERIC_ARG_HEADS.has(head) || token.includes("/");
  if (/^[A-Za-z]:$/.test(token)) return true;
  if (/^[0-7]{3,4}$/.test(token) && (head === "chmod" || head === "chown")) return true;
  if (COMMAND_SUBCOMMANDS[head]?.has(token.toLowerCase())) return true;
  if (COMMAND_BARE_ARGS[head]?.has(token.toLowerCase())) return true;
  if (DNS_RECORD_TYPES.has(token.toLowerCase()) && (head === "dig" || head === "host" || head === "nslookup")) return true;
  if (/^[0-7]{3,4}$/.test(token)) return true;
  if (/^[ugoa]*[+\-=][rwx]+(?:,[ugoa]*[+\-=][rwx]+)*$/.test(token)) return true;
  return false;
}

function looksLikeSingleCommand(text: string): boolean {
  const trimmed = text.trim().replace(/^\$\s+/, "");
  if (!trimmed || trimmed.length > 120) return false;
  if (isShebangCommand(trimmed)) return true;
  if (isWiresharkFilter(trimmed)) return true;
  if (isAcronymToken(trimmed)) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  const tokens = tokenizeCommand(trimmed);
  if (tokens.length === 0) return false;
  let index = 0;
  if (tokens[0].toLowerCase() === "sudo") {
    if (tokens.length === 1) return true;
    index = 1;
  }
  const first = tokens[index] ?? "";
  if (/\.(msc|exe)$/i.test(first) && tokens.length === index + 1) return true;
  if (isCmdlet(first)) {
    return tokens.slice(index + 1).every((token) => isCliToken(token, headOf(first)) || isCmdlet(token));
  }
  const head = headOf(first);
  if (!isKnownCommandHead(head) && !/\.(msc|exe)$/i.test(first)) return false;
  const rest = tokens.slice(index + 1);
  if (rest.length === 0) return !AMBIGUOUS_BARE_HEADS.has(head) && !BARE_TOOL_OR_SHELL.has(head);
  if (/\.(msc|exe)$/i.test(first)) return rest.every((token) => isCliToken(token, head));
  return rest.every((token) => isCliToken(token, head));
}

function isCommandList(text: string, splitter: RegExp): boolean {
  const parts = text
    .split(splitter)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 1 && parts.every((part) => looksLikeSingleCommand(part));
}

export function isBareToolOrShell(text: string): boolean {
  return BARE_TOOL_OR_SHELL.has(text.trim().toLowerCase());
}

export function isCommandAnswer(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (isBareToolOrShell(trimmed)) return false;
  if (looksLikeSingleCommand(trimmed)) return true;
  if (isCommandList(trimmed, /\s+\/\s+|,\s+/)) return true;
  return isCommandList(trimmed, /\s+and\s+/i);
}

export function isCommandQuestion(question: Question): boolean {
  if (question.kind !== "t") return false;
  return question.accept.some((accept) => isCommandAnswer(accept));
}

export function inferShell(prompt: string, answers: string[], unitId = ""): ShellFamily {
  if (answers.some((answer) => /^[a-z][\w.]*\s*(==|eq)\s*\S+/i.test(answer.trim()))) return "filter";
  if (/\bpowershell\b|\bcmdlet\b/.test(prompt.toLowerCase())) return "powershell";
  if (/\bwindows\b|\bcommand prompt\b|\bcmd\b|\brun box\b/.test(prompt.toLowerCase()) || WINDOWS_UNITS.has(unitId)) return "windows";
  if (/\blinux\b|\bmacos\b|\bbash\b|\bterminal\b|\bunix\b/.test(prompt.toLowerCase()) || UNIX_UNITS.has(unitId)) return "unix";
  if (answers.some((answer) => isCmdlet(answer.trim().split(/\s+/)[0] ?? ""))) return "powershell";
  const heads = answers.flatMap((answer) => splitCommandList(answer).map((part) => headOf(part.split(/\s+/)[0] ?? "")));
  if (heads.some((head) => WINDOWS_HEADS.has(head) && !UNIX_HEADS.has(head))) return "windows";
  if (heads.some((head) => UNIX_HEADS.has(head) && !WINDOWS_HEADS.has(head))) return "unix";
  return "any";
}

export function shellLabel(shell: ShellFamily): string {
  if (shell === "windows") return "Windows Command Prompt";
  if (shell === "powershell") return "PowerShell";
  if (shell === "unix") return "Linux/macOS terminal";
  if (shell === "filter") return "Wireshark display filter";
  return "Command line";
}

export function commandPrompt(prompt: string, _shell: ShellFamily): string {
  return prompt;
}

function stripPromptPrefix(value: string): string {
  return value
    .trim()
    .replace(/^(?:[A-Za-z]:\\[^>]*>|PS\s+[^>]*>|\$|#|>)\s*/, "")
    .replace(/^["']|["']$/g, "")
    .trim();
}

function collapseSpace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function insertFlagSpace(value: string): string {
  return value.replace(/^([A-Za-z0-9_.-]+)(\/[A-Za-z?])/i, "$1 $2").replace(/^(cd)\.\.$/i, "cd ..");
}

function tokenize(value: string): string[] {
  const tokens: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) tokens.push(match[1] ?? match[2] ?? match[3] ?? "");
  return tokens.filter(Boolean);
}

function canonicalHead(head: string, shell: ShellFamily): string {
  const clean = headOf(head);
  for (const group of ALIAS_GROUPS) {
    if (!group.includes(clean)) continue;
    if (group.includes("tracert")) {
      if (shell === "windows") return "tracert";
      if (shell === "unix") return "traceroute";
    }
    if (group.includes("cls")) {
      if (shell === "windows") return "cls";
      if (shell === "unix") return "clear";
    }
    return group[0];
  }
  if (shell === "powershell" || shell === "any") {
    for (const [cmdlet, aliases] of Object.entries(POWERSHELL_ALIASES)) {
      if (clean === cmdlet || aliases.includes(clean)) return cmdlet;
    }
  }
  return clean;
}

function normalizeFlagName(head: string, flag: string, shell: ShellFamily): string {
  let name = flag;
  if (shell === "windows" || shell === "powershell" || shell === "any") {
    if (name.startsWith("/") && name.length > 1) name = `-${name.slice(1)}`;
  }
  const lower = name.toLowerCase();
  const mapped = FLAG_ALIASES[head]?.[lower] ?? FLAG_ALIASES[head]?.[name];
  if (mapped) return mapped;
  if (lower === "-h" && (head === "ls" || head === "grep" || head === "curl")) return "--help";
  return lower;
}

function expandCluster(head: string, flag: string): string[] {
  if (!CLUSTERABLE.has(head)) return [flag];
  if (!/^-[A-Za-z]{2,}$/.test(flag)) return [flag];
  if (ATOMIC_FLAGS.has(flag.toLowerCase())) return [flag];
  return flag
    .slice(1)
    .split("")
    .map((letter) => `-${letter.toLowerCase()}`);
}

type ParsedCommand = { head: string; flags: string[]; args: string[]; raw: string };

function parseCommand(value: string, shell: ShellFamily): ParsedCommand | null {
  const cleaned = collapseSpace(insertFlagSpace(stripPromptPrefix(value)));
  if (!cleaned) return null;
  if (cleaned.startsWith("#!")) {
    const interpreter = cleaned.replace(/^#!\s*/, "").toLowerCase();
    return { head: "#!", flags: [], args: [interpreter], raw: cleaned };
  }
  if (shell === "filter" || /^[a-z][\w.]*\s*(==|eq)\s*\S+/i.test(cleaned)) {
    const filter = cleaned.toLowerCase().replace(/\s+/g, "").replace(/eq/g, "==");
    return { head: "filter", flags: [], args: [filter], raw: cleaned };
  }
  const tokens = tokenize(cleaned);
  if (tokens.length === 0) return null;
  let start = 0;
  if (tokens[0].toLowerCase() === "sudo") start = 1;
  if (start >= tokens.length) return null;
  const head = canonicalHead(tokens[start], shell);
  const flags: string[] = [];
  const args: string[] = [];
  const valueFlags = VALUE_FLAGS[head] ?? new Set<string>();
  for (let index = start + 1; index < tokens.length; index++) {
    const token = tokens[index];
    const looksFlag =
      token.startsWith("-") ||
      (head === "dig" && token.startsWith("+") && token.length > 1) ||
      ((shell === "windows" || shell === "any" || shell === "powershell") && token.startsWith("/") && token.length > 1);
    if (!looksFlag) {
      args.push(shell === "unix" ? token : token.toLowerCase());
      continue;
    }
    const normalized = normalizeFlagName(head, token, shell);
    const expanded = expandCluster(head, normalized);
    for (const flag of expanded) {
      const takesValue = valueFlags.has(flag) || valueFlags.has(flag.toLowerCase());
      if (takesValue && tokens[index + 1] && !tokens[index + 1].startsWith("-") && !tokens[index + 1].startsWith("/")) {
        flags.push(`${flag}=${shell === "unix" ? tokens[index + 1] : tokens[index + 1].toLowerCase()}`);
        index += 1;
      } else {
        flags.push(flag);
      }
    }
  }
  flags.sort();
  return { head, flags, args, raw: cleaned };
}

function parsedKey(parsed: ParsedCommand): string {
  return `${parsed.head}|${parsed.flags.join(",")}|${parsed.args.join(" ")}`;
}

function pingFamily(parsed: ParsedCommand, shell: ShellFamily): ParsedCommand {
  if (parsed.head !== "ping") return parsed;
  const flags = parsed.flags.map((flag) => {
    if (shell === "any" && (flag.startsWith("-n=") || flag.startsWith("-c="))) return flag.replace(/^-[nc]=/, "-count=");
    return flag;
  });
  flags.sort();
  return { ...parsed, flags };
}

function chkdskFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "chkdsk") return parsed;
  const flags = new Set(parsed.flags);
  if (flags.has("-r")) flags.add("-f");
  return { ...parsed, flags: [...flags].sort() };
}

function chmodBits(token: string): string | null {
  if (/^[0-7]{3,4}$/.test(token)) {
    const oct = token.slice(-3);
    return oct
      .split("")
      .map((digit) => {
        const value = Number(digit);
        return `${value & 4 ? "r" : "-"}${value & 2 ? "w" : "-"}${value & 1 ? "x" : "-"}`;
      })
      .join("");
  }
  return symbolicChmod(token);
}

function symbolicChmod(token: string): string | null {
  if (!/^[ugoa]*[+\-=][rwx]+(?:,[ugoa]*[+\-=][rwx]+)*$/.test(token)) return null;
  const bits = ["-", "-", "-", "-", "-", "-", "-", "-", "-"];
  const apply = (who: string, op: string, perm: string) => {
    const targets = who === "a" || who === "" ? [0, 1, 2] : [...who].map((letter) => (letter === "u" ? 0 : letter === "g" ? 1 : 2));
    for (const target of targets) {
      for (const [offset, letter] of [
        [0, "r"],
        [1, "w"],
        [2, "x"],
      ] as const) {
        const index = target * 3 + offset;
        if (op === "=") bits[index] = perm.includes(letter) ? letter : "-";
        else if (op === "+") {
          if (perm.includes(letter)) bits[index] = letter;
        } else if (perm.includes(letter)) bits[index] = "-";
      }
    }
  };
  for (const clause of token.split(",")) {
    const match = clause.match(/^([ugoa]*)([+\-=])([rwx]+)$/);
    if (!match) return null;
    apply(match[1] || "a", match[2], match[3]);
  }
  return bits.join("");
}

function chmodFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "chmod" || parsed.args.length === 0) return parsed;
  const mode = chmodBits(parsed.args[0]);
  if (!mode) return parsed;
  return { ...parsed, args: [mode, ...parsed.args.slice(1)] };
}

function digFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "dig") return parsed;
  const flags = parsed.flags.filter((flag) => flag !== "+short" && flag !== "+noall" && flag !== "+answer");
  return { ...parsed, flags: [...new Set(flags)].sort() };
}

function capaFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "capa") return parsed;
  const flags = parsed.flags.filter((flag) => flag !== "-v" && flag !== "-vv" && flag !== "-vvv");
  const args = parsed.args.filter((arg) => arg !== "-v" && arg !== "-vv" && arg !== "-vvv");
  return { ...parsed, flags: [...new Set(flags)].sort(), args };
}

function ufwFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "ufw") return parsed;
  const args = parsed.args.map((arg) => arg.replace(/^ssh$/i, "22/tcp").replace(/^openssh$/i, "22/tcp"));
  return { ...parsed, args };
}

function ncFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "nc" && parsed.head !== "ncat" && parsed.head !== "netcat") return parsed;
  const flags = new Set(parsed.flags.filter((flag) => !flag.startsWith("-p=")));
  const portFlag = parsed.flags.find((flag) => flag.startsWith("-p="));
  const args = parsed.args.slice();
  if (portFlag) args.unshift(portFlag.slice(3));
  return { ...parsed, head: "nc", flags: [...flags].sort(), args };
}

function dirHiddenFamily(parsed: ParsedCommand): ParsedCommand {
  if (parsed.head !== "dir" && parsed.head !== "get-childitem" && parsed.head !== "ls") return parsed;
  const flags = parsed.flags.map((flag) => (flag === "-ah" || flag === "-a" ? "-a" : flag === "-force" ? "-a" : flag));
  const head = parsed.head === "dir" ? "dir" : parsed.head;
  return { ...parsed, head, flags: [...new Set(flags)].sort() };
}

function variantsOf(parsed: ParsedCommand, shell: ShellFamily): string[] {
  const families = [
    parsed,
    pingFamily(parsed, shell),
    chkdskFamily(parsed),
    chmodFamily(parsed),
    digFamily(parsed),
    capaFamily(parsed),
    ufwFamily(parsed),
    ncFamily(parsed),
    dirHiddenFamily(parsed),
  ];
  return [...new Set(families.map(parsedKey))];
}

export function commandsMatch(input: string, accept: string, shell: ShellFamily): boolean {
  const left = parseCommand(input, shell);
  const right = parseCommand(accept, shell);
  if (!left || !right) return false;
  const leftKeys = new Set(variantsOf(left, shell));
  return variantsOf(right, shell).some((key) => leftKeys.has(key));
}

function extraAccepts(accept: string, prompt: string, shell: ShellFamily): string[] {
  const extras = [accept];
  const lower = accept.toLowerCase();
  if (lower === "dir /a" || lower === "dir/a") {
    extras.push("dir /a", "dir -a", "dir /A", "dir/a", "dir /ah");
    if (shell !== "windows") extras.push("ls -a", "ls -la", "Get-ChildItem -Force");
    else extras.push("Get-ChildItem -Force", "gci -Force", "ls -Force", "dir -Force");
  }
  if (lower === "whoami") extras.push("whoami.exe");
  if (lower.startsWith("msinfo32")) extras.push("msinfo32", "msinfo32.exe", "start msinfo32");
  if (lower.startsWith("crontab")) extras.push("crontab -e", "sudo crontab -e");
  if (lower.startsWith("#!")) extras.push("#!/bin/bash", "#! /bin/bash", "#!/usr/bin/bash", "#!/usr/bin/env bash");
  if (lower.includes("tcp.port")) extras.push("tcp.port == 80", "tcp.port==80", "tcp.port eq 80");
  if (lower.startsWith("nc ") || lower.startsWith("ncat ") || lower.startsWith("netcat ")) {
    extras.push("nc -lvnp 4444", "nc -nlvp 4444", "nc -l -v -n -p 4444", "ncat -lvnp 4444", "netcat -lvnp 4444", "nc -lvnp 4444");
  }
  if (lower.startsWith("ufw ")) {
    extras.push("ufw allow 22/tcp", "sudo ufw allow 22/tcp", "ufw allow ssh/tcp", "sudo ufw allow ssh/tcp");
    if (!/\btcp\b/i.test(prompt)) extras.push("ufw allow 22", "ufw allow ssh", "sudo ufw allow ssh");
  }
  if (/\bchkdsk\b/.test(lower)) {
    extras.push("chkdsk C: /f", "chkdsk C: /r", "chkdsk C: /f /r", "chkdsk C: /r /f", "chkdsk /f C:", "chkdsk /r C:", "chkdsk /f /r C:", "chkdsk.exe C: /f /r");
  }
  if (/\bsfc\b/.test(lower) && /scannow/.test(lower)) extras.push("sfc /scannow", "sfc -scannow", "sfc.exe /scannow", "sfc/scannow");
  if (/\bipconfig\b/.test(lower) && /\/all\b|-all\b/.test(lower)) extras.push("ipconfig /all", "ipconfig -all", "ipconfig.exe /all", "ipconfig/all");
  if (/\bipconfig\b/.test(lower) && /flushdns/.test(lower)) {
    extras.push("ipconfig /flushdns", "ipconfig -flushdns", "ipconfig.exe /flushdns", "ipconfig/flushdns", "Clear-DnsClientCache");
  }
  if (/\bgpupdate\b/.test(lower) && /force/.test(lower)) extras.push("gpupdate /force", "gpupdate -force", "gpupdate.exe /force", "gpupdate/force");
  if (/\bdism\b/.test(lower) && /restorehealth/.test(lower)) {
    extras.push("DISM /Online /Cleanup-Image /RestoreHealth", "dism.exe /Online /Cleanup-Image /RestoreHealth");
  }
  if (/\bchmod\b/.test(lower) && (/\b755\b/.test(lower) || /rwxr-xr-x/.test(prompt))) {
    extras.push(
      "chmod 755 script.sh",
      "chmod 0755 script.sh",
      "sudo chmod 755 script.sh",
      "chmod u=rwx,go=rx script.sh",
      "chmod a=rx,u+w script.sh",
      "chmod a+rx,u+w script.sh",
      "chmod ugo=rx,u+w script.sh",
    );
  }
  if (/\bdig\b/.test(lower)) {
    extras.push("dig +short example.com MX", "dig example.com MX +short", "dig +short MX example.com", "dig MX example.com +short");
  }
  if (/\bcapa\b/.test(lower) || /\bcapa\b/.test(prompt.toLowerCase())) {
    extras.push("capa -v", "capa -vv", "capa -v sample.exe", "capa -vv sample.exe");
  }
  if (/\bdf\b/.test(lower)) extras.push("df -h", "df --human-readable");
  if (/\bmsconfig\b/.test(lower)) extras.push("msconfig", "msconfig.exe");
  if (/\bping\b/i.test(prompt) && /windows/i.test(prompt)) extras.push(accept.replace(/-c\s+/i, "-n "));
  if (/\bping\b/i.test(prompt) && /linux|macos/i.test(prompt)) extras.push(accept.replace(/-n\s+/i, "-c "));
  for (const part of splitCommandList(accept)) extras.push(part);
  return [...new Set(extras.map((item) => collapseSpace(item)).filter(Boolean))];
}

export function expandCommandAccepts(accepts: string[], prompt: string, unitId = ""): string[] {
  const shell = inferShell(prompt, accepts, unitId);
  const expanded = accepts.flatMap((accept) => extraAccepts(accept, prompt, shell));
  return [...new Set(expanded)];
}

export function gradeCommandAnswer(input: string, accepts: string[], prompt: string, unitId = ""): boolean {
  const typed = collapseSpace(stripPromptPrefix(input)).replace(/[!?,;]+$/g, "").replace(/(?<!\.)\.$/, "");
  if (!typed) return false;
  const shell = inferShell(prompt, accepts, unitId);
  const expanded = expandCommandAccepts(accepts, prompt, unitId);
  if (expanded.some((accept) => commandsMatch(typed, accept, shell))) return true;
  if (shell === "windows" || shell === "any" || shell === "powershell") {
    if (expanded.some((accept) => commandsMatch(typed, accept, "powershell"))) return true;
  }
  return false;
}

export function acceptedCommandForms(accepts: string[], prompt: string, unitId = ""): string[] {
  const expanded = expandCommandAccepts(accepts, prompt, unitId);
  const preferred = [...accepts, ...expanded];
  const unique: string[] = [];
  for (const form of preferred) {
    if (!unique.some((item) => item.toLowerCase() === form.toLowerCase())) unique.push(form);
    if (unique.length >= 8) break;
  }
  return unique;
}
