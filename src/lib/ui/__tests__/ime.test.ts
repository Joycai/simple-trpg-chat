import { describe, expect, it } from "vitest";
import { isImeComposing } from "../ime";

describe("isImeComposing", () => {
  it("recognizes active native composition", () => {
    expect(isImeComposing({ isComposing: true })).toBe(true);
  });

  it("recognizes Safari's confirming Enter after isComposing clears", () => {
    expect(isImeComposing({ isComposing: false, keyCode: 229 })).toBe(true);
  });

  it("uses the native event wrapped by a React synthetic event", () => {
    expect(isImeComposing({ keyCode: 13, nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ nativeEvent: { isComposing: false, keyCode: 229 } })).toBe(true);
  });

  it("allows a normal Enter", () => {
    expect(isImeComposing({ isComposing: false, keyCode: 13 })).toBe(false);
  });
});
