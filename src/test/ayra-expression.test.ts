import { describe, expect, it } from "vitest";

import { expressionFor } from "@/lib/boss/expression";

describe("AYRA's facial reactions", () => {
  it("smiles for a successful or friendly reply", () => {
    expect(expressionFor("Done — your task is ready.")).toBe("smile");
  });

  it("looks concerned when something failed or is blocked", () => {
    expect(expressionFor("I'm sorry, the request failed.")).toBe("concern");
    expect(expressionFor("यह काम रोक दिया गया है।")).toBe("concern");
  });

  it("reacts with curious surprise to a question", () => {
    expect(expressionFor("Would you like me to continue?")).toBe("surprise");
  });

  it("looks thoughtful while planning", () => {
    expect(expressionFor("I am working on your plan.")).toBe("thinking");
  });

  it("stays neutral for an ordinary statement", () => {
    expect(expressionFor("The meeting is at 4 PM.")).toBe("neutral");
  });
});
