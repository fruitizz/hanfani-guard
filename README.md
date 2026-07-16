# Hanfani Guard

[![build status][build-src]][build-href]
[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![size][size-src]][size-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

> A deterministic AI governance layer for your Git workflow.

**Hanfani Guard** is an open-source CLI that enforces your coding, Git, and
project policies automatically — so you stop repeating the same operational
instructions to every AI coding assistant.

Instead of telling Cursor, Claude Code, Codex, Copilot, Gemini CLI, or Windsurf
the same things over and over:

- _"Don't add `Co-authored-by`."_
- _"Use Conventional Commits."_
- _"Don't add a commit body."_
- _"Keep comments minimal."_
- _"Add tests."_
- _"Don't break existing features."_

…you configure these rules **once** and let Hanfani Guard enforce them on every
commit and push. It is **not** another AI coding agent — it is the deterministic
guardrail that sits between AI-generated code and your repository.

---

## Why

AI assistants generate code brilliantly, but they still need the same
operational reminders in every project and every session. Hanfani Guard removes
that friction by acting as a **policy engine** that runs locally, produces
predictable results, and works regardless of which assistant wrote the code.

- **Deterministic first** — every rule produces predictable, repeatable results.
- **AI-agnostic** — works with any assistant (or none at all).
- **Language-agnostic** — operates on Git and config, not on a specific language.
- **Local-first** — no cloud service required; you own your configuration.
- **Extensible** — every policy can be independently enabled, disabled, or tuned.

---

## Install

```bash
# one-off
npx @hanfani/guard init

# or globally
npm install -g @hanfani/guard
hanfani init
```

Requires Node.js >= 18.

---

## Quick start

```bash
# 1. Create hanfani.config.ts and install Git hooks
hanfani init

# 2. Validate your working tree at any time
hanfani check

# 3. Commit with automatic policy enforcement + message sanitizing
git add .
hanfani commit -m "feat(api): add rate limiting"

# 4. Audit the whole repository
hanfani review

# 5. Verify your installation and hooks
hanfani doctor
```

Once hooks are installed, **every** commit is governed automatically — even
`git commit` made by your AI assistant. Disallowed commit bodies, `Co-authored-by`
trailers, and AI tool signatures are stripped deterministically; debug
statements, secrets, and policy violations block the commit.

---

## Commands

| Command             | Description                                                           |
| ------------------- | --------------------------------------------------------------------- |
| `hanfani init`      | Create `hanfani.config.ts` and install Git hooks.                     |
| `hanfani check`     | Run every configured policy against your changes.                     |
| `hanfani commit`    | Sanitize the message, validate all policies, then commit.             |
| `hanfani review`    | Full repository audit with recommendations.                           |
| `hanfani doctor`    | Verify installation, hooks, and configuration integrity.              |
| `hanfani policies`  | List all built-in policies.                                           |
| `hanfani uninstall` | Remove Hanfani-managed Git hooks (leaves your config untouched).      |

Useful flags: `--json` (machine-readable output), `--quiet` (only show failures),
`-C, --cwd <dir>` (run in another directory), `--dry-run` (for `commit`).

---

## Configuration

`hanfani init` creates a typed `hanfani.config.ts`:

```ts
import { defineConfig } from "@hanfani/guard/config";

export default defineConfig({
  commits: {
    conventional: true, // enforce Conventional Commits
    body: false,        // strip / block commit bodies
    coAuthors: false,   // strip / block Co-authored-by trailers
  },

  comments: {
    style: "minimal",   // "off" | "minimal" | "strict"
  },

  testing: {
    required: false,        // require tests alongside source changes
    changedFilesOnly: true,
  },

  github: {
    requireCI: false, // require a GitHub Actions workflow
  },

  code: {
    todos: "warn",            // "off" | "warn" | "error"
    debugStatements: "error", // console.log, debugger, print(), …
  },

  security: {
    secrets: "error", // scan changed files for hardcoded secrets
  },

  regression: {
    enabled: false, // warn on risky changes (e.g. deleted source)
  },

  hooks: {
    preCommit: true,
    commitMsg: true,
    prePush: false,
  },
});
```

Every rule is configurable. Config files can also be `.js`, `.mjs`, `.cjs`, or
`.json`. Unknown, namespaced keys are preserved so future policy plugins can
read their own options.

To disable a specific policy without changing its category settings:

```ts
export default defineConfig({
  disable: ["code/todos"],
});
```

### Suppressing a single line

Add `hanfani-allow` in a comment on any line to acknowledge an intentional
match (e.g. a real `console.log` you want to keep):

```ts
console.log("intentional"); // hanfani-allow
```

---

## Built-in policies

| ID                       | Stage(s)                         | What it enforces                                   |
| ------------------------ | -------------------------------- | -------------------------------------------------- |
| `commits/conventional`   | commit-msg                       | Conventional Commit subject format.                |
| `commits/no-body`        | commit-msg                       | Blocks commit bodies when disabled.                |
| `commits/no-co-authors`  | commit-msg                       | Blocks `Co-authored-by:` and AI signatures.        |
| `code/todos`             | pre-commit, check, review        | TODO / FIXME / XXX / HACK / BUG markers.           |
| `code/debug-statements`  | pre-commit, check, review        | Leftover debug statements (multi-language).        |
| `comments/style`         | pre-commit, check, review        | Redundant, narrating comments and comment density. |
| `security/secrets`       | pre-commit, check, review, push  | Hardcoded credentials and secrets.                 |
| `testing/required`       | pre-commit, check, push, review  | Tests accompany source changes.                    |
| `github/require-ci`      | check, push, review              | A GitHub Actions workflow exists.                  |
| `docs/require-readme`    | check, review                    | A README exists at the repo root.                  |
| `regression/guard`       | pre-commit, check, push, review  | Warns on risky changes (deleted source, API).      |

---

## Git integration

`hanfani init` installs managed hooks (`pre-commit`, `commit-msg`, and
optionally `pre-push`). The hooks are marked with a header so Hanfani can update
or remove them safely, and they never overwrite an existing non-Hanfani hook
unless you pass `--force`. Each hook resolves `hanfani` from a global install,
a local `node_modules/.bin`, or `npx` — in that order.

Bypass in an emergency with `git commit --no-verify` (not recommended).

---

## Programmatic API

Hanfani Guard also ships a typed library so you can embed the engine or author
custom policies:

```ts
import { Engine, buildContext, loadConfig, builtinPolicies } from "@hanfani/guard";

const { config } = await loadConfig(process.cwd());
const ctx = await buildContext({ stage: "check", cwd: process.cwd(), config });
const run = await new Engine(builtinPolicies).run(ctx);
console.log(run.summary);
```

---

## Roadmap

The architecture is plugin-oriented to support, over time: AI policy plugins,
team/organization policy sharing, security rule packs, CI/CD and IDE
integrations, GitHub/GitLab/Bitbucket apps, multi-language analyzers, and
AI-assisted regression detection — without changing the deterministic core.

Distribution beyond npm (Homebrew, Winget, apt, Chocolatey, Docker, standalone
binaries) is planned; the engine is intentionally platform-agnostic.

---

## Development

```bash
npm install
npm run build      # bundle with tsup (ESM + type declarations)
npm run typecheck  # tsc --noEmit
npm test           # vitest
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to add a policy and open a PR,
and [CHANGELOG.md](./CHANGELOG.md) for release history.

---

## License

[MIT](./LICENSE) License © [Fruitizz](https://github.com/fruitizz)

<!-- Badges -->

[build-src]: https://img.shields.io/github/actions/workflow/status/fruitizz/hanfani-guard/ci.yml?branch=main&style=flat&colorA=080f12&colorB=1fa669&label=build
[build-href]: https://github.com/fruitizz/hanfani-guard/actions/workflows/ci.yml
[npm-version-src]: https://img.shields.io/npm/v/@hanfani/guard?style=flat&colorA=080f12&colorB=1fa669
[npm-version-href]: https://npmjs.com/package/@hanfani/guard
[npm-downloads-src]: https://img.shields.io/npm/dm/@hanfani/guard?style=flat&colorA=080f12&colorB=1fa669
[npm-downloads-href]: https://npmjs.com/package/@hanfani/guard
[size-src]: https://img.shields.io/npm/unpacked-size/@hanfani/guard?style=flat&colorA=080f12&colorB=1fa669&label=size
[size-href]: https://www.npmjs.com/package/@hanfani/guard
[license-src]: https://img.shields.io/github/license/fruitizz/hanfani-guard.svg?style=flat&colorA=080f12&colorB=1fa669
[license-href]: https://github.com/fruitizz/hanfani-guard/blob/main/LICENSE
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=080f12&colorB=1fa669
[jsdocs-href]: https://www.jsdocs.io/package/@hanfani/guard

