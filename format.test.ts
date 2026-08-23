import assert from "node:assert/strict";
import test from "node:test";
import { formatNotesMarkdown } from "./format.ts";

test("groups notes under their file in first-seen order", () => {
	const markdown = formatNotesMarkdown([
		{ filePath: "b.ts", side: "new", line: 3, body: "second file first note" },
		{ filePath: "a.ts", side: "new", line: 1, body: "first file first note" },
		{ filePath: "b.ts", side: "new", line: 9, body: "second file again" },
	]);

	const bIndex = markdown.indexOf("## `b.ts`");
	const aIndex = markdown.indexOf("## `a.ts`");
	assert.ok(bIndex !== -1 && aIndex !== -1);
	assert.ok(bIndex < aIndex, "files keep first-seen order");
	assert.ok(markdown.indexOf("second file again") > bIndex);
});

test("sorts notes within a file by line, new side before old on a tie", () => {
	const markdown = formatNotesMarkdown([
		{ filePath: "a.ts", side: "new", line: 40, body: "later" },
		{ filePath: "a.ts", side: "old", line: 12, body: "old side" },
		{ filePath: "a.ts", side: "new", line: 12, body: "new side" },
	]);

	const firstNew = markdown.indexOf("**:12** — new side");
	const firstOld = markdown.indexOf("**:12** (old side) — old side");
	const later = markdown.indexOf("**:40** — later");
	assert.ok(firstNew !== -1 && firstOld !== -1 && later !== -1);
	assert.ok(firstNew < firstOld, "new side sorts before old on the same line");
	assert.ok(firstOld < later, "notes sort by line");
});

test("includes the changeset title in the heading when known", () => {
	const markdown = formatNotesMarkdown(
		[{ filePath: "a.ts", side: "new", line: 1, body: "hi" }],
		{ title: "Working tree changes" },
	);
	assert.ok(markdown.startsWith("# Review notes — Working tree changes\n"));
});

test("falls back to a bare heading and trims a blank title", () => {
	const markdown = formatNotesMarkdown(
		[{ filePath: "a.ts", side: "new", line: 1, body: "hi" }],
		{ title: "   " },
	);
	assert.ok(markdown.startsWith("# Review notes\n"));
});

test("indents multiline bodies so the list stays intact", () => {
	const markdown = formatNotesMarkdown([
		{
			filePath: "a.ts",
			side: "new",
			line: 7,
			body: "first line\nsecond line\n\nfourth line",
		},
	]);
	assert.match(
		markdown,
		/- \*\*:7\*\* — first line\n {2}second line\n {2}\n {2}fourth line\n/,
	);
});

test("handles empty and whitespace-only bodies without a dangling dash", () => {
	const markdown = formatNotesMarkdown([
		{ filePath: "a.ts", side: "new", line: 2, body: "   " },
	]);
	assert.match(markdown, /- \*\*:2\*\*\n$/);
});

test("guards non-positive line numbers", () => {
	const markdown = formatNotesMarkdown([
		{ filePath: "a.ts", side: "new", line: 0, body: "hunk note" },
	]);
	assert.match(markdown, /- \*\*file\*\* — hunk note/);
});

test("ends with exactly one trailing newline", () => {
	const markdown = formatNotesMarkdown([
		{ filePath: "a.ts", side: "new", line: 1, body: "hi" },
	]);
	assert.ok(markdown.endsWith("hi\n") || markdown.endsWith("`\n"));
	assert.ok(!markdown.endsWith("\n\n"));
});

test("renders a full document end to end", () => {
	const markdown = formatNotesMarkdown(
		[
			{ filePath: "src/foo.ts", side: "new", line: 42, body: "Tighten this" },
			{ filePath: "src/foo.ts", side: "old", line: 87, body: "Drops fallback" },
			{ filePath: "README.md", side: "new", line: 3, body: "Rewrite intro" },
		],
		{ title: "Working tree changes" },
	);
	assert.equal(
		markdown,
		[
			"# Review notes — Working tree changes",
			"",
			"## `src/foo.ts`",
			"",
			"- **:42** — Tighten this",
			"- **:87** (old side) — Drops fallback",
			"",
			"## `README.md`",
			"",
			"- **:3** — Rewrite intro",
			"",
		].join("\n"),
	);
});
