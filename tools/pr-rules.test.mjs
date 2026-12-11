import assert from "node:assert/strict";
import { test } from "node:test";
import { checkMessage, checkPullRequest, reviewSize } from "./pr-rules.mjs";

const good = {
  title: "feat(vector): draw pop_back",
  body: "Closes #12\n\n## What",
  commits: ["feat(vector): draw pop_back"],
  files: [
    { path: "content/ds/vector/visual.ts", lines: 40 },
    { path: "content/ds/vector/visual.test.ts", lines: 20 },
  ],
  tracked: ["README.md", "content/ds/vector/visual.ts"],
  bot: false,
};

test("a one-line conventional message passes", () => {
  assert.deepEqual(checkMessage("fix(site): keep the caret in view"), []);
});

test("a body, a trailer or a wrong type fails", () => {
  assert.equal(checkMessage("feat: x\n\nmore").length, 1);
  assert.ok(checkMessage("feat: x\n\nCo-Authored-By: someone").length >= 2);
  assert.equal(checkMessage("added stuff").length, 1);
});

test("a pull request that follows the rules passes", () => {
  assert.deepEqual(checkPullRequest(good), []);
});

test("an agent file, a missing issue or missing tests fail", () => {
  assert.equal(checkPullRequest({ ...good, tracked: ["CLAUDE.md", ".claude/x.json"] }).length, 2);
  assert.equal(checkPullRequest({ ...good, body: "## What" }).length, 1);
  assert.equal(checkPullRequest({ ...good, files: [good.files[0]] }).length, 1);
});

test("bots need no issue or tests, but keep the message rules", () => {
  assert.deepEqual(checkPullRequest({ ...good, body: "", files: [good.files[0]], bot: true }), []);
  assert.equal(checkPullRequest({ ...good, title: "Update x", bot: true }).length, 1);
});

test("lockfiles, snapshots and images do not count toward the review size", () => {
  const files = [
    { path: "site/src/a.ts", lines: 10 },
    { path: "pnpm-lock.yaml", lines: 900 },
    { path: "content/ds/vector/tests/snapshots/basic.json", lines: 500 },
  ];
  assert.equal(reviewSize(files), 10);
});
