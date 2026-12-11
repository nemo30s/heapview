// Checks the workflow rules in CONTRIBUTING.md that no compiler or linter sees, so they hold for
// every change, not only while someone remembers them.
//
//   node tools/pr-rules.mjs pr             in CI on a pull request: its title, body, commits and files
//   node tools/pr-rules.mjs commit <file>  one commit message, as a commit-msg hook would
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const types = "feat|fix|docs|chore|refactor|test|perf|build|ci|style|revert";
const subject = new RegExp(`^(${types})(\\([a-z0-9-]+\\))?!?: \\S.{0,90}$`);
const forbidden = /claude|anthropic|co-authored-by|generated with/i;
const agentFile =
  /(^|\/)(CLAUDE\.md|AGENTS\.md|GEMINI\.md|\.claude\/|\.cursor\/|\.cursorrules|copilot-instructions\.md)/i;
const code = /\.(ts|svelte|astro|cpp|hpp|mjs)$/;
const test = /(\.test\.(ts|mjs)$|_test\.cpp$|\/e2e\/|\/snapshots\/|__screenshots__|-snapshots\/)/;
const generated = /(pnpm-lock\.yaml|\/snapshots\/|\.png$)/;

/** Problems with one commit message or pull request title: one Conventional Commits line, no trailers. */
export function checkMessage(message, what = "Commit message") {
  const text = message.trim();
  const problems = [];
  if (text.includes("\n")) problems.push(`${what} must be one line, with no body or trailers.`);
  if (!subject.test(text.split("\n")[0] ?? "")) {
    problems.push(
      `${what} must read "type(scope): summary" with type one of ${types.split("|").join(", ")}.`,
    );
  }
  if (forbidden.test(text)) problems.push(`${what} must not name tools or carry attribution.`);
  return problems;
}

/** Problems with a pull request: its title, body, commits and changed files. */
export function checkPullRequest({ title, body, commits, files, tracked, bot }) {
  const problems = checkMessage(title, "Title");
  for (const c of commits) problems.push(...checkMessage(c));
  if (forbidden.test(body))
    problems.push("The description must not name tools or carry attribution.");
  for (const f of tracked.filter((f) => agentFile.test(f))) {
    problems.push(`${f} is an agent file; keep it local, out of the repository.`);
  }
  if (!bot && !/\b(closes|fixes|resolves) #\d+/i.test(body)) {
    problems.push('The description must close an issue ("Closes #12").');
  }
  const changesCode = files.some((f) => code.test(f.path) && !test.test(f.path));
  if (!bot && changesCode && !files.some((f) => test.test(f.path))) {
    problems.push("The change touches code but adds or updates no test.");
  }
  return problems;
}

/** Changed lines that count toward the review size: hand-written files only. */
export function reviewSize(files) {
  return files.filter((f) => !generated.test(f.path)).reduce((n, f) => n + f.lines, 0);
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" });
}

function main([mode, file]) {
  let problems;
  if (mode === "commit" && file) {
    problems = checkMessage(readFileSync(file, "utf8").replace(/^#.*$/gm, ""));
  } else if (mode === "pr") {
    const pr = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8")).pull_request;
    const range = `${pr.base.sha}...${pr.head.sha}`;
    const files = git("diff", "--numstat", range)
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [added, deleted, path] = line.split("\t");
        return { path: path ?? "", lines: (Number(added) || 0) + (Number(deleted) || 0) };
      });
    problems = checkPullRequest({
      title: pr.title,
      body: pr.body ?? "",
      commits: git("log", "--no-merges", "--format=%B%x00", range)
        .split("\0")
        .map((m) => m.trim())
        .filter(Boolean),
      files,
      tracked: git("ls-files").split("\n"),
      bot: pr.user.type === "Bot",
    });
    const size = reviewSize(files);
    if (size > 400)
      console.log(`::warning::${size} changed lines; keep a pull request under about 400.`);
  } else {
    console.error("Usage: node tools/pr-rules.mjs pr | commit <message file>");
    process.exit(2);
  }
  for (const p of problems) console.log(mode === "pr" ? `::error::${p}` : p);
  process.exit(problems.length > 0 ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
