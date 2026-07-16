import { describe, expect, it } from "vitest";
import { defaultConfig } from "../src/config/defaults.js";
import { configSchema } from "../src/config/schema.js";

describe("config schema", () => {
  it("applies deterministic defaults", () => {
    const c = defaultConfig();
    expect(c.commits.conventional).toBe(true);
    expect(c.commits.body).toBe(false);
    expect(c.commits.coAuthors).toBe(false);
    expect(c.comments.style).toBe("minimal");
    expect(c.code.debugStatements).toBe("error");
    expect(c.security.secrets).toBe("error");
  });

  it("merges partial user config with defaults", () => {
    const c = configSchema.parse({ commits: { body: true } });
    expect(c.commits.body).toBe(true);
    // Untouched keys still get their defaults.
    expect(c.commits.conventional).toBe(true);
    expect(c.commits.types).toContain("feat");
  });

  it("preserves unknown namespaced keys for future plugins", () => {
    const c = configSchema.parse({ myPlugin: { foo: 1 } }) as Record<string, unknown>;
    expect(c.myPlugin).toEqual({ foo: 1 });
  });

  it("rejects invalid values", () => {
    const res = configSchema.safeParse({ comments: { style: "loud" } });
    expect(res.success).toBe(false);
  });
});
