# Antigravity tool mapping for pstack

The Antigravity CLI (`agy`) loads the native pstack plugin manifest, the skills, and the `SessionStart` hook. Resolve each Claude Code tool, model, and path a pstack skill names here.

## Tool actions

| pstack / Claude action | Antigravity equivalent |
|------------------------|------------------------|
| Read a file | `read_file` |
| Create a file | `write_file` |
| Edit a file | `edit_file` |
| Run a shell command | `run_command` (and `manage_task` to inspect, send input to, or kill background tasks) |
| Search file contents / find files | Run `rg` to search file contents and `rg --files` or `fd` to find files via `run_command` |
| Fetch a URL / search the web | `search_web` or `curl` via `run_command` |
| Invoke a skill (the `Skill` tool, `/command`) | Use `read_file` on the path in the `<skills>` catalog. Read `poteto-mode/SKILL.md` in full: the native loader includes only the first 24,000 bytes of a skill body. |
| Dispatch a subagent (the `Agent`/`Task` tool) | `invoke_subagent` with `TypeName`, `Role`, `Prompt`, `Model`, and `Workspace` |
| Dispatch N parallel subagents in one turn | N `invoke_subagent` calls in one response |
| Wait for a subagent result | End the turn (call no more tools). Antigravity resumes the session automatically when a subagent sends a message or finishes. |
| Continue or steer a subagent (`SendMessage`) | `send_message` with `Recipient` set to the subagent's `conversationId` and `Message` |
| List or stop subagents | `manage_subagents` with `Action: "list"`, `"kill"`, or `"kill_all"` and `ConversationIds` |
| Track tasks (the todolist; `TaskCreate` / `TaskUpdate`, or `TodoWrite` on Claude Code) | `update_steps` with the whole `steps` list, each with a `title` and a `status` (`pending`, `in_progress`, `done`, `skipped`, `failed`); a skipped step keeps its place with status `skipped`. It takes at most 12 steps with titles of 2 to 6 words, so give it that short plan, and keep the uncommitted `todo.md` checklist poteto-mode describes as well (`.audit/<task-slug>.todo.md` when sessions share a checkout), with the playbook steps verbatim and each `skip: <reason>` line. |
| Ask the human a fixed-choice question (`AskUserQuestion`) | `ask_question` with `questions` (`question`, `options`, `is_multi_select`) |
| Schedule a self-paced re-invocation (`ScheduleWakeup`, the `loop` skill) | `schedule` with `DurationSeconds` (one-shot timer) or `CronExpression` (recurring schedule) and `Prompt` |
| Call an MCP tool (`mcp__<server>__<tool>`) | Call the MCP tool directly as declared in the session's tool list |
| Search Claude Code transcripts under `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/` | Read Antigravity transcripts under `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (`~/.gemini/antigravity-cli/`, `antigravity`, or `antigravity-ide` under `~/.gemini/`), scoped to the current workspace via [Transcripts](#transcripts). Do not read Claude Code's projects directory. |

## Transcripts

Antigravity sets `<appDataDir>` per client (`~/.gemini/antigravity-cli/` for CLI, `~/.gemini/antigravity/` for desktop, or `~/.gemini/antigravity-ide/` for IDE). Child shells in `agy 1.5.28 -p` expose `ANTIGRAVITY_APP_DATA_DIR`. Follow this order in Antigravity CLI (`1.5.28` verified):

1. Open `<appDataDir>/conversation_summaries.db` read-only and query `conversation_summaries` for only `conversation_id`, `workspace_uris`, `last_modified_time`, and `parent_conversation_id`. Never run `SELECT *` or read `preview` or `title`, which can leak chats from unrelated projects.
2. Filter candidate rows to the requested time window and exclude the current session via `ANTIGRAVITY_CONVERSATION_ID` when exposed. Parse `workspace_uris` and accept a row only when the array is non-empty and every canonical `file://` URI matches the requested workspace. For Git repositories, resolve each URI directory's Git worktree root and accept it only when its canonical worktree root equals the requested worktree's canonical root (a path prefix alone does not prove a match, so a nested independent Git repo such as `/work/app/vendor/other` does not match `/work/app`). Outside Git, accept a canonical `file://` URI only when it equals the requested workspace root or sits beneath it on a path-segment boundary (so `/work/app` does not match `/work/app-old`). Silently exclude rows whose non-empty `workspace_uris` belong entirely to other workspaces. Within the requested time window, skip rows with empty, invalid, unparseable, or mixed (both in-scope and out-of-scope) URIs and report the search as partial.
3. Open `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` only for verified IDs. When a line carries `truncated_fields` or omits tool output needed to verify an answer, read the matching entry in `transcript_full.jsonl` if present; if full evidence is still missing, report the gap. `<appDataDir>/cache/last_conversations.json` records only a single conversation ID per workspace (unverified whether latest in multi-session workspaces) and is not a history index.
4. When the index is missing, locked, or workspace ownership cannot be established, report history as unavailable or partial across all clients instead of widening the search. Never glob `<appDataDir>/brain/*` or run `agy conversations list` to enumerate candidates.

Session pickup still reads the project checkpoint first and uses this lookup only as its transcript fallback when the checkpoint pointer is missing. Eval candidates run in per-candidate directories, so do not use workspace-URI filtering to select Eval transcripts; match each candidate by the `conversationId` returned by `invoke_subagent` instead, and report evidence as missing when a candidate ID cannot be confirmed.

## Subagent policy

poteto-mode's Subagents section sets Claude-specific defaults (`subagent_type: "pstack:poteto-agent"`, `run_in_background: true`). On Antigravity:

- Antigravity bills custom and plugin agents at 4x the standard Gemini quota rate, as reported in [antigravity-cli#1890](https://github.com/google-antigravity/antigravity-cli/issues/1890), while the default agent and the built-in `self` and `research` subagents run at the standard rate. The Antigravity install omits the plugin's agent definitions. Even if an older install still lists them in `<subagents>`, never pass `poteto-agent`, `comment-sicko`, `thermo-nuclear-review-subagent`, `thermo-nuclear-code-quality-review-subagent`, or their `pstack:` forms as `TypeName` or `--agent`.
- `pstack:poteto-agent` and `general-purpose` map to `TypeName: "self"` when the subagent writes files, runs commands, or uses MCP tools, and to `TypeName: "research"` for read-only work that needs no shell, network, or MCP access. Give each `poteto-mode` delegate the installed path to `poteto-mode/SKILL.md` from `<skills>` with `~` expanded, and tell it in `Prompt` to read the entire file with `read_file` first, including the Models and Reasoning effort sections at the end.
- `pstack:comment-sicko`, which the **no-comments** skill spawns on Claude Code, maps to `TypeName: "self"` because it edits files to delete comments and may run commands or web searches to verify external rules. Resolve `poteto-mode/references/agents/comment-sicko.md` from `poteto-mode`'s path in `<skills>` with `~` expanded, and tell the subagent in `Prompt` to read that file in full with `read_file` first.
- `pstack:thermo-nuclear-review-subagent` and `pstack:thermo-nuclear-code-quality-review-subagent`, which the **thermos** skill spawns on Claude Code, map to two `TypeName: "research"` calls. When a reviewer needs `gh` or shell access to read pull request discussion, use `TypeName: "self"` and tell it in `Prompt` not to write files. Give each subagent the installed path to `thermo-nuclear-review/SKILL.md` or `thermo-nuclear-code-quality-review/SKILL.md` from `<skills>` with `~` expanded, and tell it in `Prompt` to read that skill in full with `read_file` first and review only the diff and file excerpts in `Prompt`.
- `invoke_subagent` always runs asynchronously in the background, so `run_in_background: true` needs no extra flag.
- `readonly: true` (reviewers, explorers, critics) maps to `TypeName: "research"` when no shell, network, MCP, or write tools are needed. When a read-only subagent needs `run_command`, network access, or MCP tools, use `TypeName: "self"` and tell it in `Prompt` not to write files.
- `isolation: "worktree"` maps to `Workspace: "share"` (creates a shared git worktree-style workspace) or `Workspace: "branch"` on `invoke_subagent`, or a manual `git worktree add` path named in `Prompt`.
- Keep the rest of the policy unchanged. Pass file pointers not inlined context, and review every subagent's diff yourself.

## Model names

Skills name Claude Code model aliases in their Models sections. Those aliases do not resolve on Antigravity (`agy`). Antigravity's `invoke_subagent` `Model` parameter accepts only the tier values `inherit` (the default, which uses the parent session's active model), `flash_lite`, `flash`, and `pro`. It does not accept specific models such as Gemini 4 Argon, Carbon, or Neon, nor other model families. Passing `pro`, `flash`, or `flash_lite` routes subagents to fixed tier models instead of the parent session's active model.

- The model sheet is `~/.gemini/config/pstack-models.md`. It sits behind Antigravity's system protection boundary, so outside `/setup-pstack`, do not read or write it directly from agent tools. The plugin's `SessionStart` hook reads it and appends any valid role lines to the session context as the user's saved pstack model choices, without a reasoning effort, which `invoke_subagent` does not take. Take role overrides from those lines (or from `AGENTS.md` / `GEMINI.md` when pasted there). After them the hook names each role whose saved line it ignored. Omit `Model` for those roles.
- When no saved role override is present for a role-model skill (`arena`, `interrogate`, `no-comments`, `poteto-mode`, `swarm`, `thermos`), omit `Model` (equivalent to `inherit`) so subagents run on the parent session's active model. Do not run `setup-pstack` just because no sheet is injected, and do not pass `pro`, `flash`, or `flash_lite` unless a saved role line or the user explicitly asks for that tier.
- Pass a saved role's tier as `Model` on `invoke_subagent`. For `inherit`, `inherit-parent`, or `auto`, omit `Model`.
- Roles that default to the worker model (`feature, refactoring`) or strongest model (`strongest judgment`): omit `Model` (`inherit`) unless the user configured an explicit tier override.
- Diverse-model panels (`arena`, `interrogate`): the adversarial signal comes from model diversity, which `invoke_subagent` cannot provide because it cannot select distinct model families or specific Gemini 4 models. Do not fan out across `pro`, `flash`, and `flash_lite` to simulate diversity unless the user configured those tiers in the sheet: keep the panel on the parent model (omit `Model`) and report that model diversity was not established.

`/setup-pstack` prints or updates the sheet when the user asks to configure explicit tier overrides or turn off the `SessionStart` hook. Antigravity accepts `flash_lite`; the Copilot sheet checker rejects underscores in model IDs and does not apply to Antigravity.

## Session routing hook

Antigravity runs the plugin's `SessionStart` hook when a new session starts. The hook outputs an `injectSteps` `systemMessage` JSON payload containing the Antigravity routing mandate, any valid saved role lines from `~/.gemini/config/pstack-models.md` (rebuilt from checked values so the agent never needs to read that protected file), and the names of any roles whose line it ignored. When that sheet contains `session hook: off`, the payload leaves out the mandate and keeps the role lines and ignored-role names, since the agent cannot read the sheet itself. With none of those left, the hook prints `{}`.

## Driver and bundled skills pstack references

The [driver policy](../SKILL.md#non-negotiables) selects the app driver. For skills and drivers named by these workflows, use these Antigravity equivalents:

| Skill or driver named in pstack | On Antigravity |
|---------------------------------|----------------|
| `run` (drive a CLI/TUI to see a change work) | Run the app yourself via `run_command` and observe the real output. |
| Project UI driver | Use the project's verification skill under `.agents/skills/` or `.claude/skills/`, or drive the UI with browser/CLI tools. |
| `plugin-dev:skill-development` (Claude's SKILL.md authoring guidance) | Read Antigravity's built-in `agy-customizations` skill (`docs/skills.md`). Keep `name` plus `description` frontmatter and progressive disclosure under 24 KB per `SKILL.md`. |
| `loop` (recurring/self-paced re-invocation, used by `babysit`) | Use the `schedule` tool with `DurationSeconds` or `CronExpression`. Nothing here shows that a scheduled `Prompt` returns to this session after the turn ends, so count the session as unable to wake itself. |

Project skills, the ones `create-verification-skill` writes under `.claude/skills/`, load from `.agents/skills/` (or `.claude/skills/` when registered) in the workspace.

## Per-skill notes

Most skills need only the tables above. These need one more mapping:

| Skill | On Antigravity |
|-------|----------------|
| `interrogate` | Each adversary is an `invoke_subagent` call; omit `Model` (`inherit`) unless the `SessionStart` hook injected a saved `interrogate reviewers` tier override, and report that model diversity was not established when adversaries share the parent model. |
| `setup-pstack` | The [Other runtimes](../../setup-pstack/references/runtimes.md) table and its Antigravity section give the sheet path, protection-boundary fallback, and `invoke_subagent` tier values listed in [Model names](#model-names). |
| `architect` | A large or contested design goes through the **arena** skill: one `invoke_subagent` call per runner, using the `SessionStart` hook's saved `arena runners` line when present and omitting `Model` otherwise. |
| `how` | The one read-only subagent maps to `invoke_subagent`. |
| `arena` | The parallel candidates map to `invoke_subagent` calls; omit `Model` (`inherit`) unless the `SessionStart` hook injected a saved `arena runners` tier override. Skip the Phase C cross-family judge when all candidates and the parent share one model family, and report that Phase C was skipped. |
| `no-comments` | Dispatch via `invoke_subagent` with `TypeName: "self"` and tell it in `Prompt` to read `poteto-mode/references/agents/comment-sicko.md` in full with `read_file` first, as Subagent policy describes. |
| `thermos` | Dispatch two `invoke_subagent` calls with `TypeName: "research"`, telling each in `Prompt` to read `thermo-nuclear-review/SKILL.md` or `thermo-nuclear-code-quality-review/SKILL.md` in full with `read_file` first and review only the diff and file excerpts in `Prompt`. When a reviewer needs `gh` or shell access, use `TypeName: "self"` and tell it in `Prompt` not to write files. |
| `swarm` | Each worker is an `invoke_subagent` call; use `Workspace: "share"` or `git worktree add` for writing workers. |
| `teach` | Running `how` and `why` in parallel maps to two `invoke_subagent` calls in one response; image generation uses `image-generator` via `invoke_subagent`. |
| `why` | List MCP servers from the tools Antigravity exposes to the session, not from Claude Code's MCP files. |
| `figure-it-out` | Each principle skill it names resolves like any other skill (Tool actions above). |
| `no-prose` | Load `principle-encode-lessons-in-structure` using the skill lookup in Tool actions. |
| `typescript-best-practices` | Each principle skill it names resolves like any other skill (Tool actions above). |
| `recall` | Search this workspace's Antigravity transcripts under [Transcripts](#transcripts). Honor the caller's workspace, time window, and current-chat exclusion, and do not read `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/`. |
| `reflect` | Pass the current session's transcript path (`<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl`) to the transcript reading the skill does. |
| `show-me-your-work` | Check the log against this session's transcript or context, not a Claude Code transcript. |
| `automate-me` | Follow the `agy-customizations` skill alongside `unslop`, and write the mode skill under `.agents/skills/` or `~/.gemini/config/skills/`. Before fanning out history mining, resolve verified workspace conversation IDs and transcript paths in the parent via [Transcripts](#transcripts) and pass only those paths to slice subagents. |
| `create-verification-skill` | Write the generated skill where Antigravity discovers project skills, `.agents/skills/verify/`, instead of `.claude/skills/verify/`. |
| `maintain-verification-skill` | The parallel per-feature source readers map to `invoke_subagent` fan-out; the project-local skill lives under `.agents/skills/`. |
| `create-formal-verification-skill` | Write the generated skill to `.agents/skills/<area>/`, named for the area it verifies. |
| `maintain-formal-verification-skill` | Project skills, the formal verification skill among them, live under `.agents/skills/`. |
| `babysit` | `loop` and `AskUserQuestion` resolve through the tables above (`schedule` and `ask_question`). |

## Vendored scripts

Use `run_command` to run the scripts under `skills/poteto-mode/scripts/`. The `watch-pr/watch-pr` watcher needs Bun and the GitHub CLI (`gh`). Run `worktree-audit.mjs` with Node.js. It uses `gh` to look up each branch's PR and imports the transcript walker from the sibling `reflect` skill. It does not read Antigravity transcripts.

## Instructions file

Where a pstack skill says "your instructions file", on Antigravity that is `AGENTS.md` or `GEMINI.md` in the workspace, or `~/.gemini/config/AGENTS.md` globally. On Claude Code it is `CLAUDE.md`.
