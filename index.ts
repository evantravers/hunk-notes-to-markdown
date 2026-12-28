import type {
	ExtensionReviewSnapshot,
	HunkExtensionAPI,
} from "hunkdiff/extension";
import {
	CLIPBOARD_TOOLS,
	copyToClipboard,
	hasUnknownToolConfig,
	resolveClipboardCandidates,
} from "./clipboard.ts";
import { formatNotesMarkdown, type ReviewNoteLike } from "./format.ts";

/**
 * Yank every review note into the clipboard as one Markdown document.
 *
 * `ctx.review.snapshot()` is the authoritative list-notes surface: saved
 * notes only (drafts being composed never enter the store), edits and
 * deletions already reflected, and agent-authored live notes marked by
 * `source` so they can be filtered out. The heading names the changeset
 * currently under review, tracked from `changeset_loaded` and kept current
 * across reloads by `session_reload`.
 */
export default function notesToMarkdown(hunk: HunkExtensionAPI) {
	let changesetTitle: string | null = null;

	hunk.on("changeset_loaded", ({ changeset }) => {
		changesetTitle = changeset.title.trim() ? changeset.title : null;
	});
	hunk.on("session_reload", ({ changeset }) => {
		changesetTitle = changeset.title.trim() ? changeset.title : null;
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
			// `y` and `Y` are Hunk's own copy-selection / copy-selected-hunk
			// bindings; a bare `Y` default would be refused with a warning.
			// ctrl+y keeps the mnemonic without colliding.
			key: "ctrl+y",
		},
		async (ctx) => {
			const snapshot = ctx.review.snapshot();
			if (!snapshot) {
				ctx.notify(
					"Review state is reloading — try again in a moment",
					"warning",
				);
				return;
			}
			const saved = collectUserNotes(snapshot);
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

/**
 * Project the snapshot's saved user notes into the formatter's shape. Notes
 * arrive in creation order, so the formatter's first-seen file grouping
 * matches the order the reviewer touched each file. Live agent notes
 * (`source: "ai" | "agent"`) are a different feature and are excluded — this
 * yanks the notes the reviewer wrote.
 */
function collectUserNotes(
	snapshot: ExtensionReviewSnapshot,
): ReviewNoteLike[] {
	const pathByFileKey = new Map(
		snapshot.files.map((file) => [file.fileKey, file.path]),
	);
	const notes: ReviewNoteLike[] = [];
	for (const note of snapshot.notes) {
		if (note.source !== "user") {
			continue;
		}
		const filePath = pathByFileKey.get(note.fileKey);
		if (!filePath) {
			continue;
		}
		const { anchor } = note;
		const location =
			anchor.preferred ??
			(anchor.newRange
				? { side: "new" as const, line: anchor.newRange[0] }
				: anchor.oldRange
					? { side: "old" as const, line: anchor.oldRange[0] }
					: undefined);
		notes.push({
			filePath,
			side: location?.side ?? "new",
			line: location?.line ?? 0,
			body: note.summary,
		});
	}
	return notes;
}
