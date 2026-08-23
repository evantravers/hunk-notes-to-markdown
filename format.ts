/**
 * Pure notes-to-Markdown formatting, kept free of Hunk and Node imports so it
 * stays testable with any runner. `ReviewNoteLike` is a structural subset of
 * Hunk's `ExtensionReviewNote`, so the extension can pass its notes straight in.
 */
export interface ReviewNoteLike {
	filePath: string;
	side: "old" | "new";
	line: number;
	body: string;
}

export interface FormatNotesOptions {
	/** Changeset title for the heading, when one is known. */
	title?: string | null;
}

/**
 * Render every saved review note as one Markdown document: notes grouped under
 * their file in first-seen order, sorted by line within each file.
 */
export function formatNotesMarkdown(
	notes: readonly ReviewNoteLike[],
	options: FormatNotesOptions = {},
): string {
	const title = options.title?.trim();
	const lines: string[] = [
		title ? `# Review notes — ${title}` : "# Review notes",
		"",
	];

	for (const [filePath, fileNotes] of groupByFile(notes)) {
		lines.push(`## \`${filePath}\``, "");
		for (const note of fileNotes) {
			const location = formatLocation(note);
			const bodyLines = note.body.trim().split(/\r?\n/);
			const firstLine = bodyLines[0]?.trimEnd() ?? "";
			lines.push(firstLine ? `- ${location} — ${firstLine}` : `- ${location}`);
			// Continuation lines indent to the bullet so the list stays intact.
			for (const continuation of bodyLines.slice(1)) {
				lines.push(`  ${continuation.trimEnd()}`);
			}
		}
		lines.push("");
	}

	return `${lines.join("\n").trimEnd()}\n`;
}

function formatLocation(note: ReviewNoteLike): string {
	const line =
		Number.isInteger(note.line) && note.line > 0 ? `:${note.line}` : "file";
	return note.side === "old" ? `**${line}** (old side)` : `**${line}**`;
}

function groupByFile(
	notes: readonly ReviewNoteLike[],
): Map<string, ReviewNoteLike[]> {
	const groups = new Map<string, ReviewNoteLike[]>();
	for (const note of notes) {
		const group = groups.get(note.filePath);
		if (group) {
			group.push(note);
		} else {
			groups.set(note.filePath, [note]);
		}
	}
	for (const group of groups.values()) {
		group.sort((a, b) => {
			if (a.line !== b.line) {
				return a.line - b.line;
			}
			if (a.side === b.side) {
				return 0;
			}
			return a.side === "new" ? -1 : 1;
		});
	}
	return groups;
}
