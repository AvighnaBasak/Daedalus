<div align="center">

# **DAEDALUS**

**A super-house for Claude Code.**

A free, open-source, non-Electron desktop cockpit that houses the *real* interactive
Claude Code CLI — and wraps it in everything a power user needs: a VS Code-grade editor,
parallel isolated agents, git superpowers, live cost telemetry, device previews, a real
shell terminal panel, a curated marketplace, an encrypted vault, and a bring-your-own-brain
provider system. Claude even learns to drive the app it lives in. Zero API cost required.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-red.svg)](LICENSE)
![Platform](https://img.shields.io/badge/Platform-Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-lightgrey)
![Shell](https://img.shields.io/badge/Shell-Tauri%202%20(no%20Electron)-black)

</div>

---

## Why Daedalus

- **The real `claude`, not a re-implementation.** The genuine interactive CLI runs over a true
  pseudo-terminal (ConPTY on Windows). Every feature of the CLI — plan mode, permission prompts,
  slash commands, hooks — works exactly as Anthropic ships it.
- **Zero-cost by design.** Works with a Claude subscription (no API billing), a free local model
  through Ollama, or any Anthropic-compatible API. Cost tracking reads Claude's own transcripts.
- **Not Electron.** A Tauri 2 shell (Rust core + the OS WebView). ~19 MB executable,
  ~7.5 MB installer, ~75 MB RAM, ~200 kB gzipped initial JS.
- **Editorial matte-black design.** A strict greyscale ramp with a single red accent, hairline
  borders, real depth — no gradients, no glow. The terminal and editor render in full color.
- **Claude knows its house.** A local bridge + an auto-installed skill teach the CLI to open the
  built-in preview, open files in the editor, and notify you — no tokens wasted on busywork.

---

## Features

### The terminal (core)

- Real interactive **Claude Code TUI** over a native pty — raw bytes streamed to a truecolor
  xterm.js front-end (full ANSI palette, Cascadia Mono, 10,000-line scrollback, clickable links).
- **Multi-session tabs** — every session's terminal stays mounted and running when you switch
  tabs, open panels, or use the board. Agents never pause in the background.
- **Session resume** — opening a folder Claude has worked in before offers
  *Resume last conversation* (`claude --continue`) or *Start fresh*.
- **Live status detection** per session — *idle / working / needs-you* inferred from terminal
  output; a red pulsing dot on the tab, a pulsing hairline over the terminal, and an optional
  two-note chime when an agent hits a permission or plan prompt.
- **Backend badge** (ANTHROPIC / OLLAMA / CUSTOM) showing what each session was spawned on, and a
  **"Provider changed — restart to apply"** chip that respawns the session (resuming its
  conversation) when you switch providers mid-flight.
- **Model switcher** — `/model` from a menu: the full Anthropic catalogue on subscription
  (aliases plus every Opus / Sonnet / Haiku generation, and Fable — flagged because it draws on
  credits), a free-text box for any model id, or a live, searchable catalog of every model your
  Ollama / API endpoint actually serves.
- **Compact button** — one click runs `/compact` to summarize and prune context.
- **Snippets** — per-project snippet library, pasted straight into the live CLI.
- **Drag & drop** — drop any file (screenshots included) onto the terminal and its quoted path
  is pasted into the prompt for Claude to read; drop onto the editor dock to open it there.
- **Clickable links, routed smartly** — localhost URLs open in the built-in preview panel;
  everything else opens in your browser.
- **Focus mode** (`Ctrl+Shift+F`) — hides everything but the terminal.
- **Command palette** (`Ctrl+K`) — jump to any session, panel, or action.
- **HUD strip** — live context-window meter (grey → red as it fills) and running `$` estimate in
  the title bar, parsed from Claude Code's own transcript files.

### The terminal panel (real shells)

- **Bottom-docked shell terminals** — PowerShell on Windows, your `$SHELL` (bash/zsh/fish) on
  Linux and macOS — `Ctrl+`` ` or `Ctrl+J` to toggle, or the panel button in the session header.
  Start servers, kill processes, run anything — without spending Claude tokens on it.
- **Multiple tabs**, each opened in the active project's directory; every shell keeps running
  while the panel is collapsed; drag the top edge to resize.
- Same truecolor xterm rendering, fonts, and scrollback as the main terminal.

### Claude drives the house (bridge + skill)

- A **local HTTP bridge** (random port, 127.0.0.1 only) is handed to every session via
  `DAEDALUS_BRIDGE`; a **skill is auto-installed** to `~/.claude/skills/daedalus` that teaches
  Claude the endpoints and the house rules.
- Claude can **open the preview** (`POST /preview` with a URL), **open files in the editor**
  (`POST /open src/App.tsx`), **toast you** (`POST /notify`), and **pop the terminal panel**.
- **Dev-server auto-detection** — even without the bridge, a `localhost` URL printed in any
  terminal automatically opens the preview beside your session (once per URL, never nagging).
- The skill also teaches token-saving habits: use the user's terminal panel instead of
  babysitting servers, read dropped file paths directly, reference exact paths for the diff view.
- Managed safely: the skill file is version-marked; a user-edited copy is never overwritten.
  Reinstall any time from Settings.

### The editor (VS Code-grade)

- **File tree** with colored file-type icons (TS, JS, JSON, HTML, CSS, Rust, Python, Go, images,
  configs, and more) and folder tinting.
- **Live git decorations** — VS Code-style letters and colors: `U` untracked (green), `M` modified
  (amber), `A` added (green), `D` deleted (red, strikethrough), `R` renamed (blue), plus an amber
  dot on any folder containing changes. Auto-refreshes every 5 seconds.
- **File operations** — a full VS Code-style right-click menu: New file / New folder, Open in
  integrated terminal, Reveal in file explorer, Cut / Copy / Paste, Copy path & Copy relative path,
  Rename (`F2`), Delete (`Del`, with confirm); inline naming inputs right in the tree.
- **Drag to rearrange** — drag any file or folder onto another folder to move it, or onto empty
  space to move it back out to the project root. Hold **Shift** (range) or **Ctrl/Cmd** (toggle) to
  select several at once, then drag or delete them together.
- **Multi-tab Monaco editor** — open as many files as you like; per-tab dirty dots; close
  buttons; `Ctrl+S` to save; tabs auto-close when their file is deleted.
- **Full Dark+-style syntax colors** on the matte-black ground, for ~30 languages, with
  bracket-match highlighting, indent guides, find-match colors, and smooth cursor.
- **Safety rails** — 2 MB size guard and binary-file detection before opening.
- Monaco is **lazy-loaded** — the app boots instantly; the editor loads on first open.

### Git superpowers

- **Changes panel** — working-tree file list with VS Code status colors, and an inline Monaco
  **diff viewer** (green insertions / red removals) for every file against HEAD.
- **Commit from the app** — message box with an **AI-generated commit message** button
  (pipes the diff through `claude -p` on your configured provider).
- **Secret scan before every commit** — built-in gitleaks-style rules (AWS keys, GitHub / Slack /
  Google tokens, private keys, generic API secrets) over the diff *and* untracked files, with an
  explicit *Commit anyway* override.
- **History graph** — commit timeline with merge markers, branch/tag badges, authors, and dates.
- **Checkpoint & rewind** — one-click git-plumbing snapshot (tracked + untracked, no history
  pollution, HEAD untouched) before a risky run; rewind restores the snapshot instantly.
- **Isolated parallel agents** — start a session on its own **git worktree** (auto-created
  branch) so several Claude agents work the same repo without collisions; worktrees live outside
  your project and can be removed from the board.

### Agent orchestration

- **Agent board** — a live overview card per session: status dot, branch/worktree badge, context
  %, cost, last activity; click to focus, spawn plain or isolated sessions, remove worktrees.
- **Attention routing** — the moment any background agent needs a human decision, its tab and
  board card flag red; click and answer in the real terminal.
- **Headless sub-agents** — fork a scoped `claude -p` task (model selectable) with live output
  streaming and a kill switch, without disturbing your main session.
- **Template gallery** — scaffold a starter project (Vite React / Vue / Svelte, Next.js, …) and
  auto-open a session inside it, with a prefilled kickoff prompt.

### Bring your own brain (providers)

| Provider | Cost | How |
|---|---|---|
| **Claude subscription** (default) | Your existing plan, $0 API | The CLI's own login |
| **Ollama** (local) | $0 | Native Anthropic-compatible API (Ollama ≥ 0.14) |
| **Any Anthropic-compatible API** | Provider-priced | OpenRouter, DeepSeek, Moonshot, Z.AI GLM, LM Studio presets — or any base URL |

- Switch in onboarding or Settings; applies to new sessions (existing tabs get a restart chip).
- **Live model catalogs** — Ollama models via `/api/tags`; OpenRouter filtered to
  **tool-capable models only** (the ones that can actually drive Claude Code); generic
  `/v1/models` probe for other gateways.
- **Honest compatibility notes** — small models are flagged as weak for agentic use; raw
  Google/OpenAI keys are called out as needing a gateway (different protocol).
- **Cost adapts** — non-Claude models display $0; transcripts still track tokens.

### Preview & sharing

- **In-app browser** — Desktop, iPhone, and Android device frames; multi-tab; URL bar; an
  *Open in browser* escape hatch.
- **Server-aware** — the iframe only mounts once the dev server actually answers; until then a
  calm "waiting for localhost:3000…" state polls for it (no more WebView2 "content blocked"
  error pages from a server that wasn't up yet).
- **Honest about embedding** — sites that send `X-Frame-Options` / `frame-ancestors` get a clear
  explanation and a one-click open-in-browser instead of a silent black box.
- **Auto-opens** when a dev server appears in any terminal, when you click a localhost link, or
  when Claude calls the bridge.
- **Auto-reload on save** — a native file watcher refreshes the preview when Claude edits files.
- **Public tunnel** — one click spins up ngrok and shows a **QR code** so any phone, anywhere,
  can open your dev server.
- **Recap cards** — export a shareable PNG of your session stats.

### Secrets & safety

- **Encrypted vault** — per-project secrets stored **AES-256-GCM** encrypted outside the repo;
  one click writes them to `.env` *and* ensures `.gitignore` covers it.
- **Lean context** — a toggle that denies Claude read access to heavy directories
  (`node_modules`, `dist`, `target`, lockfiles, …) via `.claude/settings.local.json`,
  saving tokens on every session.
- **Strict CSP** — the webview only talks to itself and your local dev servers.

### MCP hub

- List configured MCP servers with health status, add stdio/SSE servers, remove them, and
  quick-add popular ones — no hand-editing JSON.

### The Bazaar (marketplace)

- A **curated, offline catalog** of the Claude Code ecosystem — MCP servers, plugins & hooks,
  agent/skill collections, and companion tools — searchable, with category filters.
- **One-click installs**: MCP servers register through the same plumbing as the hub
  (`filesystem`, `memory`, `github`, `playwright`, `context7`, `firecrawl`, `supabase`,
  `notion`, `linear`, `stripe`, and more); plugin installs are typed straight into your live
  Claude session; tool commands copy to the clipboard.
- Hand-picked entries only (Dev Browser, CC Safety Net, ccusage, vibe-kanban, the awesome-lists…)
  — shipped with the app, no telemetry, no remote calls.

### Cost analytics

- **Live meter** — context % and cost for the active session, straight from
  `~/.claude/projects/**` transcripts (the same numbers Claude itself sees).
- **Cost history** — a cross-project leaderboard of tokens and dollars over time.

### Desktop experience

- **Frameless matte-black window** with a thin red accent border, custom title bar (drag
  anywhere, double-click to maximize), and native minimize / maximize / close.
- **Reopens your last project on launch** (VS Code-style), resuming its conversation with
  `claude --continue`; toggle it off in Settings → Startup.
- **Toast notifications** — bridge pings and quick feedback surface bottom-right, matte and quiet.
- **Custom themes** — pick or fine-tune the accent color and background tone in Settings;
  optional film grain and sound; everything follows the design tokens.
- **Onboarding** — detects the `claude` CLI (reliably, including in installed builds), offers a
  guided `npm install -g @anthropic-ai/claude-code` with the official setup docs, then provider
  choice, then your first project. No subscription? It tells you exactly how to run free.
- **Settings** — install/uninstall the CLI, switch providers, toggle lean context, control
  startup behavior, manage the Daedalus skill (with the bridge address shown), re-run onboarding.
- **Installers** — Windows NSIS `.exe` / `.msi` (per-user, no admin, WebView2 bootstrapped),
  Linux `.deb` / `.rpm` / `.AppImage`, and a universal macOS `.dmg`; no console-window flashes
  anywhere. All cut by one GitHub Actions release workflow.

---

## Tech stack

| Layer | Tech |
|---|---|
| Shell | [Tauri 2](https://tauri.app) — Rust core + OS WebView (WebView2 / WebKitGTK / WebKit) |
| Frontend | React 19 · Vite · TypeScript · Tailwind CSS v4 |
| Terminal | [xterm.js](https://xtermjs.org) over [`portable-pty`](https://docs.rs/portable-pty/) (ConPTY) |
| Editor | [Monaco](https://microsoft.github.io/monaco-editor/) (lazy-loaded, locally bundled) |
| Crypto | `aes-gcm` (AES-256-GCM) |
| Store | SQLite (`rusqlite`) |

---

## Getting started

Daedalus runs on **Windows, Linux and macOS**. Everything below is cross-platform; the only
per-OS differences are the system prerequisites and the installer format.

### Prerequisites

1. **[Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code)** — or let Daedalus's
   onboarding install it for you (`npm install -g @anthropic-ai/claude-code`, which runs the same
   way on every platform).
2. **`git`** on your `PATH` (for the diff viewer, worktrees and checkpoints).
3. A WebView runtime: **WebView2** on Windows (preinstalled on Win 11, otherwise bootstrapped by
   the installer), **WebKitGTK 4.1** on Linux (see below), the system WebKit on macOS.
4. No Claude subscription? Pick **Ollama** or an **API key** during onboarding — total cost $0
   with local models.

### Install

| OS | Download | Notes |
|---|---|---|
| **Windows** | `Daedalus_x64-setup.exe` (NSIS) or `.msi` | Per-user, no admin required. |
| **Linux (Debian/Ubuntu)** | `Daedalus_*_amd64.deb` | `sudo apt install ./Daedalus_*_amd64.deb` |
| **Linux (Fedora/openSUSE)** | `Daedalus-*.x86_64.rpm` | `sudo dnf install ./Daedalus-*.rpm` |
| **Linux (any distro)** | `Daedalus_*_amd64.AppImage` | `chmod +x` it and run — no install needed. |
| **macOS** | `Daedalus_universal.dmg` | Universal (Apple Silicon + Intel). |

All installers are produced by the [release workflow](.github/workflows/release.yml) — push a
`v*` tag (or run it manually from the Actions tab) to build and attach every platform's artifacts
to a GitHub release. Linux binaries can only be built on Linux (Tauri does not cross-compile), so
that workflow is the supported way to cut a Linux build.

### Build from source

```bash
# All platforms need: Node 20+, Rust (stable), and git.
git clone https://github.com/AvighnaBasak/Daedalus.git
cd Daedalus
npm install
npm run tauri dev      # develop
npm run tauri build    # produce installers in src-tauri/target/release/bundle/
```

**Windows** additionally needs the MSVC toolchain + VS Build Tools "Desktop development with C++".

**Linux** additionally needs the WebKitGTK / GTK development headers. On Debian/Ubuntu:

```bash
sudo apt-get install libwebkit2gtk-4.1-dev libgtk-3-dev libappindicator3-dev \
                     librsvg2-dev patchelf libssl-dev build-essential
```

On Fedora: `sudo dnf install webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
librsvg2-devel openssl-devel patchelf` (plus `@development-tools`).

**macOS** additionally needs the Xcode Command Line Tools (`xcode-select --install`).

---

## Design system

Single source of truth in `src/styles/tokens.css`: matte black `#0A0A0A`, a full greyscale ramp,
and exactly one chromatic accent (red `#E5484D`, user-tunable). Elevation via surface steps and
1 px hairlines + neutral shadows — never gradients, never glow. Code and terminal output are the
one deliberate exception: they render in full color, because syntax should look like syntax.

---

## License

**AGPL-3.0.** Daedalus began as a hard fork of [opcode](https://github.com/winfunc/opcode)
(AGPL-3.0) and inherits its license. The Claude Code CLI itself is a separate, external
dependency owned by Anthropic.

## Credits

- [opcode](https://github.com/winfunc/opcode) — the AGPL fork base for the Tauri scaffolding.
- [Anthropic](https://anthropic.com) — Claude Code.
- Everyone building open tooling around agentic coding.
