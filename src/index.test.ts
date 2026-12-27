import { describe, expect, it } from "vitest";
import * as packageExports from "./index.ts";

describe("package entry point", () => {
  it("can be imported as an ES module", () => {
    expect(typeof packageExports).toBe("object");
  });
});
