import { describe, expect, it } from "vitest";
import { flashcardsOf, getQuestion, units } from "../data/content";
import {
  gradeCommandAnswer,
  isCommandAnswer,
  isCommandQuestion,
} from "./command";
import {
  buildBossSpecs,
  buildDelayedSpecs,
  buildMixedSpecs,
  buildMockSpecs,
  drillFormatFor,
  keywordAnswersMatch,
  normalizeAnswer,
  presentItem,
} from "./present";
import { domainsOf } from "../data/content";

describe("command detection", () => {
  it("treats command answers as commands and prose facts as non-commands", () => {
    expect(isCommandAnswer("dir /a")).toBe(true);
    expect(isCommandAnswer("whoami")).toBe(true);
    expect(isCommandAnswer("msinfo32")).toBe(true);
    expect(isCommandAnswer("crontab -e")).toBe(true);
    expect(isCommandAnswer("#!/bin/bash")).toBe(true);
    expect(isCommandAnswer("tcp.port == 80")).toBe(true);
    expect(isCommandAnswer("nc -lvnp 4444")).toBe(true);
    expect(isCommandAnswer("ufw allow 22/tcp")).toBe(true);
    expect(isCommandAnswer("md / mkdir")).toBe(true);
    expect(isCommandAnswer("Get-Content")).toBe(true);
    expect(isCommandAnswer("eventvwr.msc")).toBe(true);
    expect(isCommandAnswer("Hidden partition to restore factory image.")).toBe(false);
    expect(isCommandAnswer("443")).toBe(false);
    expect(isCommandAnswer("SDN")).toBe(false);
    expect(isCommandAnswer("SSH")).toBe(false);
    expect(isCommandAnswer("site:")).toBe(false);
    expect(isCommandAnswer("ctrl+shift+esc")).toBe(false);
    expect(isCommandAnswer(".ps1")).toBe(false);
    expect(isCommandAnswer("tethering")).toBe(false);
    expect(isCommandAnswer("Bash")).toBe(false);
    expect(isCommandAnswer("Zsh")).toBe(false);
    expect(isCommandAnswer("Hydra")).toBe(false);
    expect(isCommandAnswer("Gobuster")).toBe(false);
    expect(isCommandAnswer("SQLMap")).toBe(false);
    expect(isCommandAnswer("Hashcat")).toBe(false);
    expect(isCommandAnswer("Nmap")).toBe(false);
    expect(isCommandAnswer("nmap -sS 10.0.0.1")).toBe(true);
  });

  it("never treats hyphenated hardware, acronyms, or IT terms as commands", () => {
    const terms = [
      "Micro-USB",
      "mini-USB",
      "Micro-USB / mini-USB",
      "USB-C",
      "Wi-Fi",
      "Wi-Fi analyzer",
      "Peer-to-peer",
      "Man-in-the-middle",
      "Zero-trust",
      "Read-only",
      "Plug-and-play",
      "Hot-swappable",
      "Link-local",
      "Mini-LED",
      "Micro-ATX",
      "Mini-ITX",
      "Zero-day",
      "On-premises",
      "Fail-open",
      "Fail-closed",
      "Diffie-Hellman",
      "Cat 5e",
      "Cat 6",
      "Cat 8",
      "Type 1 hypervisor",
      "Touch screen / digitizer",
      "Frequent shutdowns",
      "Requirements",
    ];
    for (const term of terms) expect(isCommandAnswer(term)).toBe(false);
  });
});

describe("keyword punctuation matching", () => {
  it("treats hyphens, dashes, punctuation, and spacing as optional", () => {
    expect(normalizeAnswer("Micro-USB")).toBe(normalizeAnswer("Micro USB"));
    expect(normalizeAnswer("Wi-Fi")).toBe(normalizeAnswer("Wi Fi"));
    expect(normalizeAnswer("USB-C")).toBe(normalizeAnswer("USB C"));
    expect(keywordAnswersMatch("Micro USB", ["Micro-USB", "mini-USB"])).toBe(true);
    expect(keywordAnswersMatch("Micro-USB", ["Micro-USB"])).toBe(true);
    expect(keywordAnswersMatch("Micro USB B", ["Micro-USB"])).toBe(true);
    expect(keywordAnswersMatch("mini USB", ["Micro-USB", "mini-USB"])).toBe(true);
    expect(keywordAnswersMatch("USB C", ["USB-C"])).toBe(true);
    expect(keywordAnswersMatch("Wi Fi", ["Wi-Fi"])).toBe(true);
    expect(keywordAnswersMatch("USB", ["Micro-USB"])).toBe(false);
  });
});

describe("command equivalence grading", () => {
  it("accepts case, spacing, slash/dash, and clustered flags", () => {
    expect(gradeCommandAnswer("DIR /A", ["dir /a"], "Type the command that lists files including hidden ones in the current folder.", "c2c")).toBe(true);
    expect(gradeCommandAnswer("dir -a", ["dir /a"], "hidden files", "c2c")).toBe(true);
    expect(gradeCommandAnswer("dir/a", ["dir /a"], "hidden files", "c2c")).toBe(true);
    expect(gradeCommandAnswer("  dir   /a  ", ["dir /a"], "hidden files", "c2c")).toBe(true);
    expect(gradeCommandAnswer("ls -la", ["ls -al"], "list files", "c2e")).toBe(true);
    expect(gradeCommandAnswer("ls -l -a", ["ls -la"], "list files", "c2e")).toBe(true);
    expect(gradeCommandAnswer("ls -a -l", ["ls -al"], "list files", "c2e")).toBe(true);
    expect(gradeCommandAnswer("ipconfig -all", ["ipconfig /all"], "Windows full network configuration", "c2c")).toBe(true);
    expect(gradeCommandAnswer("IPCONFIG /ALL", ["ipconfig /all"], "Windows", "c2c")).toBe(true);
  });

  it("accepts aliases and equivalent utilities for the same task", () => {
    expect(gradeCommandAnswer("mkdir tools", ["md tools"], "make a directory", "c2c")).toBe(true);
    expect(gradeCommandAnswer("rd temp", ["rmdir temp"], "remove a directory", "c2c")).toBe(true);
    expect(gradeCommandAnswer("erase notes.txt", ["del notes.txt"], "delete a file", "c2c")).toBe(true);
    expect(gradeCommandAnswer("cd..", ["cd .."], "go up one level", "c2c")).toBe(true);
    expect(gradeCommandAnswer("clear", ["cls"], "clear the screen", "c2c")).toBe(true);
    expect(gradeCommandAnswer("cls", ["clear"], "clear the screen", "t2")).toBe(true);
    expect(gradeCommandAnswer("ncat -nlvp 4444", ["nc -lvnp 4444"], "Type the netcat command to listen on port 4444 (verbose, no DNS).", "t9")).toBe(true);
    expect(gradeCommandAnswer("nc -l -v -n -p 4444", ["nc -lvnp 4444"], "netcat listen", "t9")).toBe(true);
    expect(gradeCommandAnswer("sudo ufw allow ssh", ["ufw allow 22/tcp"], "Type the ufw command to allow SSH on TCP 22.", "t10")).toBe(true);
    expect(gradeCommandAnswer("ufw allow 22", ["ufw allow 22/tcp"], "Type the ufw command to allow SSH on TCP 22.", "t10")).toBe(false);
    expect(gradeCommandAnswer("ufw allow 22/tcp", ["ufw allow 22/tcp"], "Type the ufw command to allow SSH on TCP 22.", "t10")).toBe(true);
    expect(gradeCommandAnswer("chkdsk /r", ["chkdsk /f /r"], "repair the disk", "c2c")).toBe(true);
    expect(gradeCommandAnswer("sfc -scannow", ["sfc /scannow"], "repair system files", "c2c")).toBe(true);
    expect(gradeCommandAnswer("whoami.exe", ["whoami"], "current user", "c2c")).toBe(true);
    expect(gradeCommandAnswer("msinfo32.exe", ["msinfo32"], "System Information", "c2b")).toBe(true);
    expect(gradeCommandAnswer("#!/usr/bin/env bash", ["#!/bin/bash"], "Type the shebang line for a Bash script.", "t4")).toBe(true);
    expect(gradeCommandAnswer("tcp.port==80", ["tcp.port == 80"], "Type the Wireshark display filter for HTTP on TCP port 80.", "t5")).toBe(true);
  });

  it("keeps OS-specific ping counts when the prompt names the OS", () => {
    expect(gradeCommandAnswer("ping -n 4 8.8.8.8", ["ping -n 4 8.8.8.8"], "Windows ping four times", "c2c")).toBe(true);
    expect(gradeCommandAnswer("ping -c 4 8.8.8.8", ["ping -c 4 8.8.8.8"], "Linux ping four times", "t2")).toBe(true);
    expect(gradeCommandAnswer("ping -c 4 8.8.8.8", ["ping -n 4 8.8.8.8"], "Windows ping four times", "c2c")).toBe(false);
  });

  it("rejects unrelated commands", () => {
    expect(gradeCommandAnswer("ipconfig", ["dir /a"], "hidden files", "c2c")).toBe(false);
    expect(gradeCommandAnswer("ls", ["whoami"], "current user", "c2c")).toBe(false);
  });

  it("grades the new A+ command-line questions with listed variants and OS hints", () => {
    const cases: { id: string; ok: string[]; bad: string[]; hint: RegExp }[] = [
      { id: "c2b-x04", ok: ["msconfig", "MSCONFIG.EXE"], bad: ["msinfo32"], hint: /Windows Command Prompt/ },
      { id: "c2c-x01", ok: ["sfc /scannow", "sfc -scannow", "SFC /SCANNOW"], bad: ["dism /online /cleanup-image /restorehealth"], hint: /Windows Command Prompt/ },
      { id: "c2c-x02", ok: ["DISM /Online /Cleanup-Image /RestoreHealth", "dism /restorehealth /online /cleanup-image"], bad: ["sfc /scannow"], hint: /Windows Command Prompt/ },
      { id: "c2c-x03", ok: ["chkdsk C: /f", "chkdsk /f c:", "chkdsk C: /f /r", "chkdsk C: /r"], bad: ["sfc /scannow"], hint: /Windows Command Prompt/ },
      { id: "c2c-x04", ok: ["gpupdate /force", "gpupdate /force /target:computer"], bad: ["gpresult /r"], hint: /Windows Command Prompt/ },
      { id: "c2c-x05", ok: ["netstat -ano", "netstat -a -n -o", "netstat -aon"], bad: ["netstat -an"], hint: /Windows Command Prompt/ },
      { id: "c2c-x06", ok: ["ipconfig /all", "ipconfig -all"], bad: ["ipconfig /flushdns"], hint: /Windows Command Prompt/ },
      { id: "c2c-x07", ok: ["ipconfig /flushdns", "ipconfig -flushdns", "Clear-DnsClientCache"], bad: ["ipconfig /all"], hint: /Windows Command Prompt/ },
      { id: "c2c-x08", ok: ["robocopy D:\\Data E:\\Backup /e", "robocopy D:\\Data E:\\Backup /E"], bad: ["robocopy D:\\Data E:\\Backup /s"], hint: /Windows Command Prompt/ },
      { id: "c2c-x09", ok: ["icacls C:\\Reports", "icacls c:\\reports"], bad: ["attrib C:\\Reports"], hint: /Windows Command Prompt/ },
      { id: "c2c-x11", ok: ["taskkill /pid 4820 /f", "taskkill /F /PID 4820", "Stop-Process -Id 4820 -Force"], bad: ["taskkill /pid 1 /f"], hint: /Windows Command Prompt/ },
      { id: "c2e-x01", ok: ["chmod 755 script.sh", "chmod 0755 script.sh", "sudo chmod 755 script.sh", "chmod a=rx,u+w script.sh", "chmod u=rwx,go=rx script.sh"], bad: ["chmod 644 script.sh"], hint: /Linux\/macOS terminal/ },
      { id: "c2e-x02", ok: ["sudo chown -R webadmin:www-data /var/www", "sudo chown --recursive webadmin:www-data /var/www"], bad: ["chown webadmin /var/www"], hint: /Linux\/macOS terminal/ },
      { id: "c2e-x04", ok: ["df -h", "df --human-readable"], bad: ["df"], hint: /Linux\/macOS terminal/ },
      { id: "c2e-x05", ok: ["ps aux", "ps -ef"], bad: ["ps"], hint: /Linux\/macOS terminal/ },
      { id: "c2e-x06", ok: ["dig example.com MX", "dig MX example.com", "dig +short example.com MX", "nslookup -type=mx example.com", "host -t mx example.com"], bad: ["dig example.com A"], hint: /Linux\/macOS terminal/ },
    ];
    for (const row of cases) {
      const question = getQuestion(row.id);
      expect(question.kind).toBe("t");
      if (question.kind !== "t") throw new Error(`missing ${row.id}`);
      expect(isCommandQuestion(question)).toBe(true);
      const presented = presentItem({ id: row.id, format: "t" }, 3);
      expect(presented.typed).toBe(true);
      expect(presented.commandHint).toMatch(row.hint);
      for (const accept of question.accept) {
        expect(gradeCommandAnswer(accept, question.accept, question.prompt, presented.unitId)).toBe(true);
      }
      for (const value of row.ok) {
        expect(gradeCommandAnswer(value, question.accept, question.prompt, presented.unitId)).toBe(true);
      }
      for (const value of row.bad) {
        expect(gradeCommandAnswer(value, question.accept, question.prompt, presented.unitId)).toBe(false);
      }
    }
  });
});

describe("typed input is limited to command-line items", () => {
  it("converts every non-command typed question and short flashcard away from free text", () => {
    const typedQuestions = units.flatMap((unit) => unit.questions.filter((question) => question.kind === "t"));
    const commandQuestions = typedQuestions.filter((question) => isCommandQuestion(question));
    const convertedQuestions = typedQuestions.filter((question) => !isCommandQuestion(question));
    expect(typedQuestions.length).toBe(25);
    expect(convertedQuestions.length).toBe(0);
    expect(commandQuestions.map((question) => question.id).sort()).toEqual(
      [
        "c2b-10",
        "c2b-x04",
        "c2c-11",
        "c2c-13",
        "c2c-x01",
        "c2c-x02",
        "c2c-x03",
        "c2c-x04",
        "c2c-x05",
        "c2c-x06",
        "c2c-x07",
        "c2c-x08",
        "c2c-x09",
        "c2c-x11",
        "c2c-y01",
        "c2e-x01",
        "c2e-x02",
        "c2e-x04",
        "c2e-x05",
        "c2e-x06",
        "t10-13",
        "t2-14",
        "t4-14",
        "t5-17",
        "t9-7",
      ].sort(),
    );

    for (const question of convertedQuestions) {
      expect(drillFormatFor(question.id)).toBe("m");
      const presented = presentItem({ id: question.id, format: "t" }, 7);
      expect(presented.typed).toBe(false);
      expect(presented.options?.length).toBe(4);
      expect(presented.prompt.toLowerCase()).not.toMatch(/^type the /);
      expect(presented.options?.every((option) => option.length <= 64)).toBe(true);
    }

    for (const question of commandQuestions) {
      expect(drillFormatFor(question.id)).toBe("t");
      const presented = presentItem({ id: question.id, format: "t" }, 7);
      expect(presented.typed).toBe(true);
      expect(presented.commandHint).toBeTruthy();
    }

    let previouslyTypedFlash = 0;
    let remainingTypedFlash = 0;
    for (const unit of units) {
      for (const flash of flashcardsOf(unit.id)) {
        const words = flash.back.trim().split(/\s+/).filter(Boolean);
        const wasTyped = words.length > 0 && words.length <= 6 && flash.back.trim().length <= 48;
        if (wasTyped) previouslyTypedFlash += 1;
        const format = drillFormatFor(flash.id);
        if (format === "flash-typed" || format === "reversed-typed") {
          remainingTypedFlash += 1;
          expect(isCommandAnswer(flash.back)).toBe(true);
        } else {
          expect(format).toBe("flash-mc");
        }
        const presented = presentItem({ id: flash.id, format: "flash-typed" }, 3);
        if (!isCommandAnswer(flash.back)) {
          expect(presented.typed).toBe(false);
          expect(presented.options?.length).toBe(4);
        }
      }
    }
    expect(previouslyTypedFlash).toBe(503);
    expect(remainingTypedFlash).toBeLessThan(previouslyTypedFlash);

    const https = presentItem({ id: "c1b-11", format: "m" }, 2);
    expect(https.options?.every((option) => /^\d+$/.test(option))).toBe(true);
    const sle = presentItem({ id: "s5a-0", format: "m" }, 2);
    expect(sle.options?.some((option) => /^\d+$/.test(option))).toBe(true);
    const shortcut = presentItem({ id: "c2b-14", format: "m" }, 2);
    expect(shortcut.options?.some((option) => /ctrl\+/i.test(option))).toBe(true);
    const dhcp = presentItem({ id: "c1b-12", format: "m" }, 2);
    expect(dhcp.correctOption).toBe("UDP");
    expect(dhcp.options?.filter((option) => option.toLowerCase() === "udp")).toHaveLength(1);
    const cidr = presentItem({ id: "c1b-19", format: "m" }, 2);
    expect(cidr.correctOption).toBe("/24");
    expect(cidr.options).toContain("/24");

    const recovery = flashcardsOf("c2a").find((flash) => flash.front === "Recovery partition");
    expect(recovery).toBeTruthy();
    if (!recovery) throw new Error("missing Recovery partition card");
    expect(drillFormatFor(recovery.id)).toBe("flash-mc");
    const recoveryItem = presentItem({ id: recovery.id, format: "flash-typed" }, 4);
    expect(recoveryItem.prompt).toBe("Recovery partition");
    expect(recoveryItem.typed).toBe(false);
    expect(recoveryItem.options).toContain("Hidden partition to restore factory image.");

    const microUsb = flashcardsOf("c1a").find((flash) => flash.front === "Micro-USB / mini-USB");
    expect(microUsb).toBeTruthy();
    if (!microUsb) throw new Error("missing Micro-USB card");
    expect(isCommandAnswer(microUsb.front)).toBe(false);
    expect(drillFormatFor(microUsb.id)).toBe("flash-mc");
    const microUsbItem = presentItem({ id: microUsb.id, format: "reversed-typed" }, 5);
    expect(microUsbItem.typed).toBe(false);
    expect(microUsbItem.commandHint).toBeUndefined();
    expect(microUsbItem.prompt).toBe("Older non-reversible connectors on Android phones and accessories.");
    expect(microUsbItem.options).toContain("Micro-USB / mini-USB");
    expect(microUsbItem.prompt.toLowerCase()).not.toMatch(/type the command/);
  });

  it("keeps every remaining typed bank question and flashcard as a real command", () => {
    const commandQuestions = units.flatMap((unit) => unit.questions.filter((question) => question.kind === "t" && isCommandQuestion(question)));
    expect(commandQuestions.map((question) => question.id).sort()).toEqual(
      [
        "c2b-10",
        "c2b-x04",
        "c2c-11",
        "c2c-13",
        "c2c-x01",
        "c2c-x02",
        "c2c-x03",
        "c2c-x04",
        "c2c-x05",
        "c2c-x06",
        "c2c-x07",
        "c2c-x08",
        "c2c-x09",
        "c2c-x11",
        "c2c-y01",
        "c2e-x01",
        "c2e-x02",
        "c2e-x04",
        "c2e-x05",
        "c2e-x06",
        "t10-13",
        "t2-14",
        "t4-14",
        "t5-17",
        "t9-7",
      ].sort(),
    );

    const typedFlashes = units.flatMap((unit) =>
      flashcardsOf(unit.id).filter((flash) => isCommandAnswer(flash.front) || isCommandAnswer(flash.back)),
    );
    expect(typedFlashes.length).toBeGreaterThan(20);
    for (const flash of typedFlashes) {
      const text = isCommandAnswer(flash.front) ? flash.front : flash.back;
      expect(isCommandAnswer(text)).toBe(true);
      expect(text).not.toMatch(/Micro-USB|mini-USB|USB-C|Wi-Fi|Read-only|Zero-trust|Cat [568]/);
      const presented = presentItem({ id: flash.id, format: isCommandAnswer(flash.front) ? "reversed-typed" : "flash-typed" }, 9);
      expect(presented.typed).toBe(true);
      expect(presented.commandHint).toBeTruthy();
    }

    for (const unit of units) {
      for (const flash of flashcardsOf(unit.id)) {
        if (isCommandAnswer(flash.front) || isCommandAnswer(flash.back)) continue;
        const presented = presentItem({ id: flash.id, format: "reversed-typed" }, 2);
        expect(presented.typed).toBe(false);
        expect(presented.commandHint).toBeUndefined();
      }
    }
  });

  it("never assigns typed free-text to non-command items in mixed, delayed, boss, mock, or review formats", () => {
    const tracks = ["c1", "c2", "sec", "thm"] as const;
    for (const unit of units) {
      for (const spec of buildDelayedSpecs(unit.id, 11)) {
        const presented = presentItem(spec, 11);
        if (presented.typed && presented.format !== "order-typed") {
          if (spec.id.includes("#")) {
            const flash = flashcardsOf(unit.id).find((item) => item.id === spec.id);
            expect(isCommandAnswer(flash?.front ?? "") || isCommandAnswer(flash?.back ?? "")).toBe(true);
          } else {
            expect(isCommandQuestion(getQuestion(spec.id))).toBe(true);
          }
        }
        expect(presented.format).not.toBe("order-typed");
        expect(presented.typed ? presented.format === "t" || presented.format === "flash-typed" || presented.format === "reversed-typed" : true).toBe(true);
      }
      for (const spec of buildMixedSpecs(unit.id, [], 5)) {
        const presented = presentItem(spec, 5);
        if (presented.typed) {
          if (spec.id.includes("#")) expect(isCommandAnswer(flashcardsOf(unit.id).find((item) => item.id === spec.id)?.back ?? "")).toBe(true);
          else expect(isCommandQuestion(getQuestion(spec.id))).toBe(true);
        }
      }
    }
    for (const track of tracks) {
      for (const domain of domainsOf(track)) {
        for (const spec of buildBossSpecs(domain.unitIds, 8)) {
          const presented = presentItem(spec, 8);
          if (presented.typed) {
            if (spec.id.includes("#")) {
              const unitId = spec.id.slice(0, spec.id.indexOf("#"));
              expect(isCommandAnswer(flashcardsOf(unitId).find((item) => item.id === spec.id)?.back ?? "")).toBe(true);
            } else expect(isCommandQuestion(getQuestion(spec.id))).toBe(true);
          }
        }
      }
      const mock = buildMockSpecs(
        domainsOf(track)
          .filter((domain) => !domain.optional)
          .map((domain) => ({ id: domain.id, examPercent: domain.examPercent, unitIds: domain.unitIds })),
        4,
      );
      for (const spec of mock) {
        const presented = presentItem(spec, 4);
        if (presented.typed) expect(isCommandQuestion(getQuestion(spec.id))).toBe(true);
      }
    }
  });
});
