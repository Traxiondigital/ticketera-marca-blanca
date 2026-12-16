import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLATFORM_NAME } from "./brand";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("nombre de la plataforma", () => {
  it("está definido", () => {
    expect(PLATFORM_NAME.trim()).not.toBe("");
  });

  it("solo se escribe en src/config/brand.ts", () => {
    const offenders = sourceFiles("src").filter(
      (file) =>
        !file.endsWith(join("config", "brand.ts")) &&
        readFileSync(file, "utf8").includes(`"${PLATFORM_NAME}"`),
    );
    expect(offenders).toEqual([]);
  });
});
