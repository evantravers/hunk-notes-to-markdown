import type { ExtensionReviewNote, HunkExtensionAPI } from "hunkdiff/extension";
import {
	CLIPBOARD_TOOLS,
	copyToClipboard,
	hasUnknownToolConfig,
	resolveClipboardCandidates,
} from "./clipboard.ts";
import { formatNotesMarkdown } from "./format.ts";

/**
 * Yank every review note into the clipboard as one Markdown document.
 *
 * The command context has no "list notes" surface, so the extension collects
 * `note_created` lifecycle events from startup — one per saved note, keyed by
 * id — and formats what it saw when the key fires. Drafts still being composed
 * never emit `note_created`, so they are excluded naturally (and while the
 * note editor has focus it owns the keyboard anyway).
 */
export default function notesToMarkdown(hunk: HunkExtensionAPI) {
	const notes = new Map<string, ExtensionReviewNote>();
	let changesetTitle: string | null = null;

	// `changeset_loaded` fires on the first load and again on every reload, so
	// the heading always names the changeset currently under review.
	hunk.on("changeset_loaded", ({ changeset }) => {
		changesetTitle = changeset.title?.trim() ? changeset.title : null;
	});

	hunk.on("note_created", ({ note }) => {
		notes.set(note.id, note);
	});

	if (hasUnknownToolConfig(hunk.config)) {
		hunk.log(
			`Unknown clipboard tool "${String(
				hunk.config.tool,
			)}"; expected one of ${Object.keys(CLIPBOARD_TOOLS).join(", ")}. ` +
				"Falling back to platform defaults.",
		);
	}

	hunk.registerCommand(
		{
			id: "yank",
			title: "Yank review notes as Markdown",
			key: "Y",
		},
		async (ctx) => {
			const saved = [...notes.values()];
			if (saved.length === 0) {
				ctx.notify(
					"No review notes to yank — press c on a diff line to write one",
					"warning",
				);
				return;
			}
			const markdown = formatNotesMarkdown(saved, { title: changesetTitle });
			try {
				const tool = await copyToClipboard(
					markdown,
					resolveClipboardCandidates(hunk.config),
				);
				ctx.notify(
					`Yanked ${saved.length} note${saved.length === 1 ? "" : "s"} as Markdown (${tool})`,
				);
			} catch (error) {
				ctx.notify(
					`Could not yank notes: ${
						error instanceof Error ? error.message : String(error)
					}`,
					"error",
				);
			}
		},
	);
}
