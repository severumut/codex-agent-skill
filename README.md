# codex-agent

**English** · [Türkçe](README.tr.md)

A Claude Code skill that lets Claude use the OpenAI Codex CLI as a **sub-agent, helper, researcher and second opinion**. You say what you need. Claude writes the brief, Codex does the work, and Claude checks the result. Nothing goes to Codex until you press **Send** on an approval card.

> **Status: v0.1.0, early release.** The scripts are covered by 42 automated tests that run against a fake Codex. In December 2026, 14 real jobs ran on Codex CLI 0.167.2: 11 small trials and one job for each verb. In the trigger evaluation, the skill was picked for every request that named Codex or the skill, and for none of the requests it shouldn't handle (16/20). Whether Claude suggests Codex on its own when you don't mention it is still being observed in daily use. Results and open questions are in the [test plan](docs/test-plani.md).
>
> **Language:** the skill is written in Turkish and talks to you in Turkish. The detailed docs under `docs/` and `codex-agent/references/` are in Turkish too. You can write your requests in any language.

## What it does

| Verb | Role | What Codex does | Example request |
|---|---|---|---|
| `yaptır` (delegate) | Sub-agent, helper | Code, tests, docs, data conversion, bulk chores | "Write unit tests for LoginViewModel" |
| `araştır` (research) | Researcher | Research on public topics, with sources | "Ways to parse large JSON quickly in Swift" |
| `danış` (consult) | Consultant | An independent second opinion on a plan, code, text or decision | "Do you see problems with this cache design?" |

Four goals:

- **Token budget.** Work that needs a lot of reading or writing goes to Codex; Claude reads only the report and the evidence.
- **Chores.** A light model handles repetitive work, so Claude can focus on what matters.
- **A second pair of eyes.** A different model family has different blind spots.
- **Parallel work.** Codex runs in the background while you keep working with Claude.

What the skill doesn't do:

- It doesn't give Codex access to internal tools (issue trackers, wikis, databases, chat). If a job needs that information, Claude collects it and puts a summary, stripped of personal data, into the brief.
- It doesn't commit, push, branch or open pull requests.
- It doesn't touch production systems or production data.
- It doesn't switch models or move to a paid path without asking.
- It doesn't change your Codex config file.

## Why not just ask Claude to run Codex?

You can. Claude Code can run `codex exec "…"` on its own, and for a quick one-off question that's enough. The skill makes the difference once Codex touches your files, once it matters what leaves your machine, or once you do this every day.

| | Asking Claude to run `codex exec` | With codex-agent |
|---|---|---|
| **Codex settings** | Your `~/.codex/config.toml` applies (default model, permissions, MCP servers, plugins), plus whatever flags Claude picks that day | Runs with `--ignore-user-config`; model, reasoning effort, sandbox and network are set explicitly for each job |
| **Before anything is sent** | Depends on your Claude Code permission mode; the command may run as soon as Claude writes it. Nothing checks the prompt | The brief is scanned for secrets, personal data and internal addresses. A card shows the full text, model, write scope, undo option and quota. Nothing is sent until you press **Send**, and a brief that changed after the scan isn't sent |
| **Model choice** | Whatever Claude types, or your default model, which may be out of date | A suggestion by job type, with the current model read from Codex's catalog. Quota-hungry effort levels are flagged on the card; `max` and `ultra` only if you ask; the Fast tier is asked about separately |
| **Quota** | You find out when a job fails | 5-hour and weekly quota read before and after every job (reading is free). Warning at 70%, stop at 90%. Never moves to a paid path and never uses a limit reset |
| **Your files** | If allowed to write, Codex edits your working tree directly; its changes mix with your uncommitted work; undo is by hand | A file list (or, on request, a full undo record) is taken first. The diff shows only Codex's changes and flags anything out of scope. Undo (all of it or selected paths) needs your approval. One writing job per project at a time |
| **Long jobs** | Claude waits for the command, or improvises a background process | Runs in the background with a time limit, progress and a stop command, while you keep working with Claude |
| **The result** | Codex's free-form answer; Claude either trusts it or redoes the work to check | A JSON report with evidence (commands, URLs, file:line). Claude checks it at a depth set by the cost of being wrong, labels what it verified, and can send up to two fix rounds in the same Codex session |
| **Afterwards** | Nothing reviews what Codex ran | Codex's commands are scanned for git writes, publishing, remote access, cloud or database clients, system changes and password managers. Web searches are listed. A per-job history (no content) feeds model suggestions |
| **Environment** | Codex runs its commands in a login shell, which loads your `~/.zprofile` and whatever it exports | Only a short allowlist of environment variables reaches Codex; tokens and cloud credentials don't. The login shell is off |

The Codex behaviour in the left column was observed with Codex CLI 0.167.2; defaults may change between versions.

## How it works

```mermaid
flowchart TD
    A[Your request or Claude's suggestion] --> B{Good fit?}
    B -- No --> C[Claude does it or explains why]
    B -- Yes --> D[Model, effort, location and review level]
    D --> E[Brief]
    E --> F[Scan: secrets, personal data, quota]
    F --> G{Approval card}
    G -- Cancel --> H[Job closed]
    G -- Change settings --> D
    G -- Send --> I[Codex runs in the background]
    I --> J[Claude reviews]
    J -- Something missing, up to 2 rounds --> I
    J --> K{Result card}
    K --> L[Keep · Send back · Undo]
```

1. **Fit.** Claude asks five questions. Can the job be described in a single brief? Can the result be verified? Does it need an internal tool? Does it need a secret, personal data or production access? Is handing it off cheaper than Claude doing it, or is a second opinion or parallel work worth something?
2. **Choice.** Claude suggests a model family and a reasoning effort; your choice wins. It also picks where Codex works (no writes, the project folder, or a separate output folder) and how deeply the result will be checked.
3. **Approval card.** The card shows what goes where and with which model, what can be undone, whether internet and web search are on, the review level and the quota. The preview of the **Send** option holds the full text that will go to Codex.
4. **Run.** Codex runs in the background, isolated from your Codex settings. Before it writes to the project folder, a file list is taken (no copy). A full undo record is taken only if you ask for it or Claude decides it's needed; either way, the card shows it.
5. **Review.** The cost of a mistake sets how deep the review goes (light, standard, strict). The result says plainly what was verified: "Codex did it · Claude verified" or "Codex said so · not verified".
6. **Outcome.** Keeping the changes, sending Codex back to fix them, or undoing them is your call. With an undo record, undo is complete. Without one, new files are deleted and, in a git repository, files that were clean before the job go back to the last commit. Anything that can't be undone is listed separately.

More detail (in Turkish): [how it works](docs/calisma-mantigi.md) · [decisions](docs/kararlar.md) · [examples](docs/ornekler.md).

## Requirements

- [Claude Code](https://docs.claude.com/en/docs/claude-code)
- Node.js 18 or later. The scripts use only Node's built-in modules; no `npm install` needed.
- git
- [Codex CLI](https://github.com/openai/codex), installed and logged in: `npm install -g @openai/codex`, then `codex login`. Written against version 0.167 and later.
- macOS or Linux. Windows isn't supported.

## Installation

Clone the repository and copy the skill folder into Claude Code's skills folder:

```bash
git clone https://github.com/severumut/codex-agent-skill.git
mkdir -p ~/.claude/skills
cp -R codex-agent-skill/codex-agent ~/.claude/skills/
```

To use it in one project only, put the folder under that project's `.claude/skills/` instead.

Check the setup. This command only reads and doesn't use any quota:

```bash
node ~/.claude/skills/codex-agent/scripts/durum.mjs --kontrol
```

Claude suggests the skill when a job fits, so you don't have to type `/codex-agent` every time. If you'd rather only call it yourself, add `disable-model-invocation: true` to the front matter of the installed `~/.claude/skills/codex-agent/SKILL.md`. Claude then won't suggest it on its own.

### Updating

Replace the skill folder with the new version. Your settings and history in `~/.claude/codex-agent/` are kept. If you added a line to `SKILL.md` yourself, add it again after updating.

```bash
git -C codex-agent-skill pull
rm -rf ~/.claude/skills/codex-agent
cp -R codex-agent-skill/codex-agent ~/.claude/skills/
```

### Uninstalling

```bash
rm -rf ~/.claude/skills/codex-agent   # the skill
rm -rf ~/.claude/codex-agent          # settings, history and job folders (optional)
```

## Usage

```text
/codex-agent write unit tests for LoginViewModel
/codex-agent danış: review the migration plan in docs/migration-plan.md
/codex-agent araştır: ways to stream-parse large JSON files in Swift
```

Plain language works too: "have Codex do this", "let's ask Codex", "let Codex research it", "have Codex review this too". You don't need to remember the verbs; Claude picks one from your request. The prefixes `danış:` and `araştır:` just make the choice explicit.

Claude also suggests Codex on its own in clear cases: a mechanical change across more than 10 files, long research across many sources, a second opinion on a large change, a design you're torn on, or a side task that can run in parallel. If you say yes, it prepares the job and shows the approval card. It asks once per job. Say "don't suggest Codex in this session" and it stops.

More commands:

| Command | Shows |
|---|---|
| `/codex-agent durum` (status) | 5-hour and weekly quota, reset times, running and recent jobs, models due to be retired |
| `/codex-agent modeller` (models) | Model families, the starting table by job type, suggestions based on your history |
| `/codex-agent ayarlar` (settings) | Thresholds, what happens when the quota runs out, time limits; changes need your approval |

The cards appear in Turkish; here they are in English. An approval card:

```text
Job for Codex: LoginViewModel unit tests
Verb: yaptır · Model: <current sol model> · medium · Where: project folder
May change: Sources/Login/, Tests/LoginTests/ · folder: ~/…/App
Undo: no record · new files are deleted, files that were clean before the job are restored with git
Internet: off · Web search: off
Review: standard (I'll read the changes and run the tests)
Quota: 5-hour 12% · weekly 30%
[Send] [Change settings] [Cancel]
```

A result card:

```text
Codex finished (4 minutes, no fix rounds) · 3 files changed
Codex did it · Claude verified: tests pass (12/12), acceptance criteria 3/3
Note: TokenStore is only tested for the success path
Quota: 5-hour 12% → 15%
[Keep changes] [Send back to Codex] [Undo]
```

## Choosing a model

Model names change often, so the skill works with family names and reads the current model ID from Codex's catalog every time.

| Job | Starting choice |
|---|---|
| Chores, format conversion | luna · low |
| Everyday code | sol · medium |
| Hard code | sol · high (astra · high if very hard) |
| Research | sol · high, web search on |
| Consulting, review, architecture | astra · high |
| Images and visual work | terra · medium |

Claude picks the reasoning effort from the standard levels: low, medium, high, xhigh. xhigh uses quota noticeably faster, and Claude says so on the card. `max` and `ultra` are used only if you ask. The Fast tier is asked about separately each time. As your history grows, `/codex-agent modeller` suggests changes to the table. Details (in Turkish): [modeller.md](codex-agent/references/modeller.md).

## Quota

The skill reads your Codex quota before and after every job; reading it uses no quota.

- **Below 70%:** normal.
- **70–90%:** a warning and a suggestion to step down to a lighter model.
- **90% and above:** the job isn't sent. Options: Wait (with the reset time) · Let Claude do it · Try a lighter model.

The skill never quietly switches to another path. If you have a limit reset available, the card shows it for information, but the skill never uses it. Details (in Turkish): [kota-ve-hatalar.md](codex-agent/references/kota-ve-hatalar.md).

## Security

> **Every file Codex reads goes to OpenAI.** The skill assumes your organization is fine with sending project code to OpenAI and doesn't ask about it on every job. The skill is built never to send secrets, personal data or production data.

- Codex always runs with `--ignore-user-config`. The MCP servers, plugins and default permissions in your Codex config don't apply.
- Internet and web search are off by default; `araştır` (research) jobs have web search on. Claude suggests turning them on when a job needs it, or you ask; the card shows when they're on. Search queries must not contain code or internal names: the brief says so, and Claude checks the list of queries afterwards.
- **Full access** (no sandbox, internet on) is used only when needed, for example when build or test tools write outside the working folder. Claude suggests it with a reason, or you ask. The card shows "Full access: ON", and the job goes only if you choose **Send with full access**. The approval covers that one round. Changes outside the folder aren't tracked and can't be undone. The ban on commit, push and publishing still applies.
- When a job ends, the commands Codex ran are scanned. Git writes, publishing, remote access, cloud or database clients, system changes and password-manager commands are listed in the result. If web search was on, the queries sent are listed too.
- Only a short allowlist of environment variables reaches Codex (such as `PATH`, `HOME`, locale, proxy and certificate settings); tokens and cloud credentials don't. Codex runs its commands without a login shell (`allow_login_shell=false`), so variables exported in `~/.zprofile` and `~/.zlogin` don't reach them. zsh reads `/etc/zshenv` (if present) and `~/.zshenv` in every shell, so don't keep tokens there.
- Before it's sent, the brief is scanned for secrets, personal data and internal addresses. If a secret is found, sending stops, and this can't be overridden. A brief that changed after the scan isn't sent.
- Only one writing job runs per project at a time. Before Codex writes, a file list is taken; an undo record is taken if you ask for it or Claude decides it's needed. In a git repository the record doesn't copy files; outside git it's a copy of the folder. Undo happens only with your approval.
- Remaining risk: Codex's sandbox limits writes but generally not reads. The brief forbids reading secret files, and the event log is scanned (patterns that exclude files from a search don't count as access). Still, Claude warns you before sending a job in a folder that contains secret files.

Details (in Turkish): [guvenlik.md](codex-agent/references/guvenlik.md).

## Settings and data

The skill keeps its data under `~/.claude/codex-agent/`, readable only by you.

| File | Contents | Kept |
|---|---|---|
| `ayarlar.json` | Thresholds, what happens when the quota runs out, time limits, model table overrides | Permanently |
| `gecmis.jsonl` | A summary per job: model, effort, duration, quota, outcome, decision. No briefs or file contents. | Permanently |
| `katalog.json` | The latest model catalog | Refreshed every 24 hours |
| `isler/<id>/` | Brief, Codex report, event log, file list; backups if an undo record was taken | 7 days |
| `kilitler/` | Which writing job is running in a project | Removed when the job ends |

Defaults: quota thresholds at 70% and 90%; time limits of 30 minutes for `yaptır`, 20 for `araştır` and 15 for `danış`; a large-output threshold of 400 lines or 20 files; at most 2 fix rounds. Change them with `/codex-agent ayarlar`.

## Repository layout

```text
codex-agent/                 the skill you install
  SKILL.md                   triggering and workflow
  NOTICE.md                  attributions and licenses
  references/                models, brief templates, review, quota, security; report schema
  scripts/
    relay.mjs                prepares and scans the job, runs Codex, records the result
    durum.mjs                setup, quota, catalog, jobs, history (read-only)
    anlik.mjs                file list, undo record, diff, undo
    ortak.mjs                shared helpers
tests/                       fake Codex and tests
evals/                       trigger examples and scenario list
docs/                        decisions, how it works, examples, test plan (in Turkish)
```

Tests and evaluation examples live outside the skill folder; the installed folder carries only what it needs to run.

## Tests

```bash
npm test
```

The tests use a fake Codex, `tests/sahte-codex.mjs`. They don't call the real Codex or the network, and they use no quota. They cover: preparation and usage errors; effort warnings; scan and send gates; full-access approval; flagged commands; quota thresholds; fix rounds; writing in the project folder with and without an undo record, diff, lock and undo; web search; the output folder; timeouts, stopping and error types; status commands.

## Known limitations

- 14 real jobs have run so far, on Codex CLI 0.167.2. What `codex exec` reports when the quota runs out hasn't been seen yet; for now the skill re-reads the quota to classify the error.
- According to Codex's help text, `--ignore-user-config` skips only `config.toml`. Whether the global instructions file (`~/.codex/AGENTS.md`), memories and hooks still apply hasn't been verified.
- Quota and catalog are read through Codex's `app-server` interface. If that interface changes, the skill warns that the quota couldn't be read and asks you what to do.
- Codex's sandbox doesn't limit reads (see "Security" above).
- Flagged-command detection parses shell commands approximately and can miss cases such as command substitution inside quotes (`"$(…)"`). It lists commands; it doesn't block them.
- The personal-data scan covers email addresses and Turkish formats (phone numbers, national ID numbers, IBANs, licence plates) and won't catch everything; Claude reads the brief too.
- Windows isn't supported.

## Credits and license

`scripts/relay.mjs` is adapted from codex-delegate in [amelnagdy/delegate-skills](https://github.com/amelnagdy/delegate-skills) (MIT). [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc) and [trailofbits/skills](https://github.com/trailofbits/skills) (second-opinion) were sources of ideas only. Details and the license text: [NOTICE.md](codex-agent/NOTICE.md) (in Turkish).

This repository doesn't have a license yet. Whatever license is chosen, the MIT notice for `relay.mjs` must be kept.
