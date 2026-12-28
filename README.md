# notes-to-markdown

A [Hunk](https://hunk.dev) extension that yanks every review note you've
written into the clipboard as one formatted Markdown document — ready to paste
back to the agent that wrote the diff, into a PR description, or anywhere else.

Press **`ctrl+y`** during a review. That's it.

## What you get

Given notes left on a working-tree review:

```markdown
# Review notes — Working tree changes

## `src/foo.ts`

- **:42** — Tighten this wording
- **:87** (old side) — This drops the fallback
  for empty input

## `README.md`

- **:3** — Rewrite the intro
```

Notes group under their file in the order you first touched each file, sorted
by line within a file. Multi-line note bodies indent to stay inside their
bullet. The heading names the changeset under review.

## Install

Iterate from a checkout — `--extension` loads immediately, no trust prompt:

```sh
hunk diff --extension /path/to/notes-to-markdown
```

Install for every session:

```sh
hunk extension install /path/to/notes-to-markdown
# or from GitHub: hunk extension install evantravers/hunk-notes-to-markdown
```

## Usage

1. Review a diff in Hunk; press `c` on a line to write a note (`enter` saves,
   `esc` cancels).
2. Press `ctrl+y`. A toast confirms how many notes were yanked.

Notes still being composed aren't included (a draft hasn't been saved yet),
and live agent annotations are left out — this yanks the notes *you* wrote.

## Configuration

### Rebind the key

The default chord is `ctrl+y` (`y` and `Y` belong to Hunk's own
copy-selection / copy-selected-hunk bindings). It's just a default — in
`~/.config/hunk/config.toml`:

```toml
[keybindings]
"notes-to-markdown.yank" = "P"
```

### Pick a clipboard tool

Auto-detected by default: `pbcopy` on macOS, `clip.exe` on Windows/WSL,
`wl-copy`/`xclip`/`xsel` on Linux (Wayland first when `$WAYLAND_DISPLAY` is
set). Override by name — only tools from this fixed allowlist ever run, since
repo config can contribute extension settings:

```toml
[extension.notes-to-markdown]
tool = "wl-copy" # pbcopy | wl-copy | xclip | xsel | clip.exe
```

## Caveats

- Notes come from Hunk's authoritative review snapshot
  (`ctx.review.snapshot()`), so edits and deletions — including ones made
  through the daemon CLI (`hunk session comment rm`) — are reflected at yank
  time. In the rare moment a reload is in flight the snapshot is unavailable
  and the command asks you to retry.
- Live agent notes that share the review store (`source` is `ai`/`agent`)
  and static `--agent-context` sidecar annotations are different features
  and are not included — this yanks the notes *you* wrote.

## Development

```sh
npm install
npm run typecheck   # tsc against the real hunkdiff/extension contract
npm test            # node --test, formatter unit tests
```

Single-folder layout: `index.ts` (factory, snapshot collection, command),
`format.ts` (pure notes → Markdown), `clipboard.ts` (clipboard tool spawn).
No runtime dependencies.
