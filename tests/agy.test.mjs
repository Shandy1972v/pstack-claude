import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { loadLeadLines, loadModels, noteSkills, section, subSection } from "../tools/generate.mjs";
import { agyModelNamesSection, roleSkills, RUNTIMES } from "../tools/runtimes.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const codex = RUNTIMES.find((runtime) => runtime.name === "Codex");
const agy = RUNTIMES.find((runtime) => runtime.name === "Antigravity");
const mapping = readFileSync(join(repoRoot, agy.tools), "utf8");
const models = loadModels();

describe("Antigravity preambles", () => {
  const leads = loadLeadLines();

  test("every skill noted for Codex is also noted for Antigravity", () => {
    const noted = (runtime) => noteSkills(runtime, readFileSync(join(repoRoot, runtime.tools), "utf8"));
    const agyNoted = noted(agy);
    for (const skill of noted(codex)) expect({ skill, noted: agyNoted.includes(skill) }).toEqual({ skill, noted: true });
  });

  test("stamps the Antigravity preamble in each noted skill", () => {
    const stamped = [...leads].filter(([, lines]) => lines.includes(agy.preamble));
    expect(stamped.length).toBeGreaterThan(0);
    for (const [file] of stamped) {
      expect(readFileSync(join(repoRoot, file), "utf8")).toContain(agy.preamble);
    }
  });
});

describe("agy-tools.md Model names", () => {
  const section = agyModelNamesSection(models);

  test("names no Claude alias", () => {
    expect(section).not.toMatch(/`(?:opus|fable|sonnet|haiku)`/);
    expect(section).toContain("`~/.gemini/config/pstack-models.md`");
    for (const skill of roleSkills(models)) expect(section).toContain(`\`${skill}\``);
  });

  test("is the section the mapping file carries", () => {
    expect(mapping).toContain(section);
  });

  test("keeps agents off the protected model sheet and defaults panels to inherit", () => {
    expect(section).toContain("system protection boundary");
    expect(section).toContain("do not read or write it directly");
    expect(section).toContain("omit `Model`");
    expect(section).toContain("Do not fan out across `pro`, `flash`, and `flash_lite`");
  });
});

describe("agy-tools.md task tracking", () => {
  const row = mapping.split("\n").find((line) => line.startsWith("| Track tasks"));

  test("names update_steps and keeps the verbatim checklist beside its short titles", () => {
    expect(row).toContain("`update_steps`");
    expect(row).toContain("`todo.md` checklist");
    expect(row).toContain("with the playbook steps verbatim and each `skip: <reason>` line");
  });
});

describe("agy-tools.md schedule wake-up", () => {
  const lines = mapping.split("\n");
  const firstHeadingIdx = lines.findIndex((line) => line.startsWith("## "));
  const preamble = lines.slice(0, firstHeadingIdx).join("\n");
  const loopRow = lines.find((line) => line.startsWith("| `loop` "));
  const scheduleAction = lines.find((line) => line.startsWith("| Schedule a self-paced re-invocation"));

  test("places the unattended-work wake-up rule before the first section and links schedule and loop rows", () => {
    expect(firstHeadingIdx).toBeGreaterThan(0);
    expect(preamble).toContain("[overnight recipe](../../poteto-help/references/recipes.md#away-and-back)");
    expect(preamble).toContain("[Autonomous run](../playbooks/autonomous-run.md)");
    expect(preamble).toContain("[Wake-up verdicts](#wake-up-verdicts)");
    expect(preamble).toMatch(/without waiting for an approval/i);

    expect(scheduleAction).toContain("[Wake-up verdicts](#wake-up-verdicts)");
    expect(loopRow).toContain("[Wake-up verdicts](#wake-up-verdicts)");
    expect(loopRow).toContain("[top of this file](#antigravity-tool-mapping-for-pstack)");
    expect(loopRow).toContain("`schedule`");
    expect(loopRow).toContain("`DurationSeconds`");
    expect(loopRow).toContain("`Prompt`");
    expect(loopRow).toContain("`TaskId`");
    expect(loopRow).toContain("`manage_task`");
    expect(loopRow).toContain('`Action: "kill"`');
    expect(loopRow).toMatch(/only when[^.]*timer[^.]*armed[^.]*without waiting for an approval/i);
    expect(loopRow).toMatch(/`run_command`[^)]*`--dangerously-skip-permissions`[^)]*default permissions `agy -p` exited 0 without returning a tool result/i);
    expect(subSection("Wake-up verdicts")(lines)).not.toBeNull();
  });

  test("stamps bounded wake-up verdicts requiring approval-free execution from tools/harnesses/agy.mjs", () => {
    expect(agy.stampWakeUp).toBe(true);
    const ables = agy.wakeUp.filter((entry) => entry.answer === "able");
    const unables = agy.wakeUp.filter((entry) => entry.answer === "unable");
    const unknowns = agy.wakeUp.filter((entry) => entry.answer === "unknown");

    expect(ables.length).toBeGreaterThan(0);
    for (const entry of ables) {
      expect(entry.when).toContain("agy -p");
      expect(entry.when).toContain("non-daemon `DurationSeconds`");
      expect(entry.condition).toMatch(/only when[^.]*timer is armed[^.]*without waiting for an approval/i);
      expect(entry.condition).not.toMatch(/even if[^.]*needs? an? approval/i);
      expect(entry.condition).toMatch(/default permissions[^.]*exited 0 without returning a tool result/i);
    }

    expect(unables.some((entry) => entry.when.includes("CronExpression") && entry.when.includes("IsDaemon: true"))).toBe(true);
    expect(
      unknowns.some(
        (entry) =>
          entry.when.includes("daemon `DurationSeconds`") &&
          entry.when.includes("Desktop") &&
          entry.when.includes("IDE") &&
          /unable to wake themselves/i.test(entry.condition),
      ),
    ).toBe(true);
  });
});

describe("agy-tools.md Subagent policy", () => {
  const lines = mapping.split("\n");
  const policy = lines.slice(...section("Subagent policy")(lines)).join("\n");
  const notes = lines.slice(...section("Per-skill notes")(lines));
  const noteRow = (skill) => notes.find((line) => line.startsWith(`| \`${skill}\` |`));

  test("does not claim Antigravity loads the four plugin subagents", () => {
    expect(mapping).not.toContain("the four plugin subagents");
  });

  test("routes every TypeName in agy-tools.md to built-in self or research", () => {
    expect(new Set([...mapping.matchAll(/TypeName:\s*"([^"]+)"/g)].map(([, name]) => name))).toEqual(
      new Set(["self", "research"]),
    );
    expect(mapping).not.toMatch(/TypeName[^|\n]*"(?:pstack:)?(?:poteto-agent|comment-sicko|thermo-nuclear-[^"]+)"/);
  });

  test("maps each pstack subagent role to its portable skill or agent reference", () => {
    expect(policy).toContain("`pstack:poteto-agent`");
    expect(policy).toContain("`pstack:comment-sicko`");
    expect(policy).toContain("`poteto-mode/references/agents/comment-sicko.md`");
    expect(policy).toContain("`pstack:thermo-nuclear-review-subagent`");
    expect(policy).toContain("`thermo-nuclear-review/SKILL.md`");
    expect(policy).toContain("`pstack:thermo-nuclear-code-quality-review-subagent`");
    expect(policy).toContain("`thermo-nuclear-code-quality-review/SKILL.md`");
  });

  test("routes no-comments and thermos per-skill notes through built-in self and research", () => {
    const noComments = noteRow("no-comments");
    expect(noComments).toContain('`TypeName: "self"`');
    expect(noComments).toContain("`poteto-mode/references/agents/comment-sicko.md`");
    expect(noComments).not.toContain('"comment-sicko"');

    const thermos = noteRow("thermos");
    expect(thermos).toContain('`TypeName: "research"`');
    expect(thermos).toContain("`thermo-nuclear-review/SKILL.md`");
    expect(thermos).toContain("`thermo-nuclear-code-quality-review/SKILL.md`");
    expect(thermos).not.toContain('"thermo-nuclear-review-subagent"');
    expect(thermos).not.toContain('"thermo-nuclear-code-quality-review-subagent"');
  });
});
