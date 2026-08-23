import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * The extension API deliberately has no clipboard surface, so yanking shells
 * out. Only tools from this fixed allowlist ever run: `hunk.config` is layered
 * user-then-repo config, and a repository under review must not get to pick an
 * executable, so config selects a tool by name instead of naming a command.
 */
export const CLIPBOARD_TOOLS: Record<
	string,
	{ command: string; args: string[] }
> = {
	pbcopy: { command: "pbcopy", args: [] },
	"wl-copy": { command: "wl-copy", args: [] },
	xclip: { command: "xclip", args: ["-selection", "clipboard"] },
	xsel: { command: "xsel", args: ["--clipboard", "--input"] },
	"clip.exe": { command: "clip.exe", args: [] },
};

/**
 * Ordered clipboard tools to try, from the optional `tool` config value or the
 * platform defaults. An unrecognized configured name falls back to the
 * platform defaults rather than running anything.
 */
export function resolveClipboardCandidates(
	config: Record<string, unknown>,
): string[] {
	const configured = config.tool;
	if (typeof configured === "string" && configured in CLIPBOARD_TOOLS) {
		return [configured];
	}
	return defaultCandidates();
}

/** True when `config.tool` names something outside the allowlist. */
export function hasUnknownToolConfig(config: Record<string, unknown>): boolean {
	return typeof config.tool === "string" && !(config.tool in CLIPBOARD_TOOLS);
}

function defaultCandidates(): string[] {
	if (process.platform === "darwin") {
		return ["pbcopy"];
	}
	if (process.platform === "win32") {
		return ["clip.exe"];
	}
	if (isWsl()) {
		return ["clip.exe", "wl-copy", "xclip", "xsel"];
	}
	if (process.env.WAYLAND_DISPLAY) {
		return ["wl-copy", "xclip", "xsel"];
	}
	return ["xclip", "xsel", "wl-copy"];
}

function isWsl(): boolean {
	try {
		return readFileSync("/proc/sys/kernel/osrelease", "utf8")
			.toLowerCase()
			.includes("microsoft");
	} catch {
		return false;
	}
}

/**
 * Copy `text` with the first candidate that succeeds, returning the tool that
 * worked. Tries each in order so a missing Wayland tool can fall back to X11.
 */
export async function copyToClipboard(
	text: string,
	candidates: readonly string[],
): Promise<string> {
	let lastError: unknown = null;
	for (const name of candidates) {
		const tool = CLIPBOARD_TOOLS[name];
		if (!tool) {
			continue;
		}
		try {
			await runClipboardTool(tool.command, tool.args, text);
			return name;
		} catch (error) {
			lastError = error;
		}
	}
	const detail =
		lastError instanceof Error ? lastError.message : String(lastError);
	throw new Error(
		`no working clipboard tool (tried ${candidates.join(", ") || "none"})${
			detail ? `: ${detail}` : ""
		}`,
	);
}

function runClipboardTool(
	command: string,
	args: readonly string[],
	text: string,
): Promise<void> {
	return new Promise((resolve, reject) => {
		let settled = false;
		const fail = (error: Error) => {
			if (!settled) {
				settled = true;
				reject(error);
			}
		};
		const child = spawn(command, args, { stdio: ["pipe", "ignore", "ignore"] });
		child.on("error", (error: NodeJS.ErrnoException) => {
			fail(
				error.code === "ENOENT"
					? new Error(`${command} is not installed`)
					: error,
			);
		});
		child.on("close", (code) => {
			if (code === 0) {
				settled = true;
				resolve();
			} else {
				fail(new Error(`${command} exited with code ${code}`));
			}
		});
		// A clipboard tool that closes stdin early surfaces through "close".
		child.stdin.on("error", () => {});
		child.stdin.write(text);
		child.stdin.end();
	});
}
