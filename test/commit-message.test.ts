import { describe, expect, it } from "vitest";
import {
  parseCommitMessage,
  sanitizeCommitMessage,
} from "../src/core/commit-message.js";
import { suggestSubject } from "../src/commands/commit.js";
import { makeConfig } from "./helpers.js";

describe("parseCommitMessage", () => {
  it("parses a conventional subject with scope and breaking marker", () => {
    const p = parseCommitMessage("feat(api)!: add endpoint");
    expect(p.conventional.matched).toBe(true);
    expect(p.conventional.type).toBe("feat");
    expect(p.conventional.scope).toBe("api");
    expect(p.conventional.breaking).toBe(true);
    expect(p.conventional.subject).toBe("add endpoint");
  });

  it("separates body from trailers", () => {
    const p = parseCommitMessage(
      "fix: thing\n\nSome body text.\n\nCo-authored-by: A <a@x.com>\nSigned-off-by: B <b@x.com>",
    );
    expect(p.body).toEqual(["Some body text."]);
    expect(p.trailers).toEqual([
      "Co-authored-by: A <a@x.com>",
      "Signed-off-by: B <b@x.com>",
    ]);
  });

  it("ignores comment and scissor lines", () => {
    const p = parseCommitMessage(
      "chore: x\n# a comment\n# ------------------------ >8 ------------------------\ndiff stuff",
    );
    expect(p.subject).toBe("chore: x");
    expect(p.body).toEqual([]);
  });
});

describe("sanitizeCommitMessage", () => {
  const config = makeConfig({ commits: { body: false, coAuthors: false } });

  it("strips body, co-authors, and signatures deterministically", () => {
    const input =
      "feat: add thing\n\nlong body\n\nCo-authored-by: AI <ai@x.com>\n🤖 Generated with Claude Code";
    const { message, removed } = sanitizeCommitMessage(input, config);
    expect(message.trim()).toBe("feat: add thing");
    expect(removed.length).toBe(3);
  });

  it("is idempotent", () => {
    const input = "fix: y\n\nbody\n\nCo-authored-by: AI <ai@x.com>";
    const once = sanitizeCommitMessage(input, config).message;
    const twice = sanitizeCommitMessage(once, config).message;
    expect(twice).toBe(once);
  });

  it("keeps body and co-authors when allowed", () => {
    const cfg = makeConfig({
      commits: { body: true, coAuthors: true, blockSignatures: false },
    });
    const input = "feat: z\n\nkeep me\n\nCo-authored-by: A <a@x.com>";
    const { message, removed } = sanitizeCommitMessage(input, cfg);
    expect(removed).toEqual([]);
    expect(message).toContain("keep me");
    expect(message).toContain("Co-authored-by: A <a@x.com>");
  });
});

describe("suggestSubject", () => {
  it("uses docs type when only docs changed", () => {
    expect(suggestSubject(["docs/guide.md", "README.md"])).toMatch(/^docs/);
  });
  it("uses test type when only tests changed", () => {
    expect(suggestSubject(["src/a.test.ts"])).toMatch(/^test/);
  });
  it("uses feat for source changes", () => {
    expect(suggestSubject(["src/index.ts"])).toMatch(/^feat/);
  });
  it("falls back to chore", () => {
    expect(suggestSubject([])).toBe("chore: update");
  });
});
