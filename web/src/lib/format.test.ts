import { describe, expect, it } from "vitest";
import { cn, formatBytes, initials, splitHighlight } from "./format";

describe("utilidades de formato", () => {
  it("resalta las marcas [texto] de la búsqueda FTS", () => {
    expect(splitHighlight("antes [clave] después")).toEqual([
      { text: "antes ", highlight: false },
      { text: "clave", highlight: true },
      { text: " después", highlight: false },
    ]);
  });

  it("formatea tamaños de archivo e iniciales", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(initials("Ana María López")).toBe("AM");
  });

  it("combina clases descartando valores vacíos", () => {
    expect(cn("a", false, "b", undefined, null)).toBe("a b");
  });
});
