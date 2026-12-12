// @vitest-environment node
import { spawnSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterAll, describe, expect, it } from "vitest";
import { check, checkerFromMeta, ncmp, parseInt64, tokenize, wcmp } from "@/lib/judge/checkers";
import { GRADER_PY } from "@/lib/judge/grader-script";
import type { CheckerKind } from "@/lib/judge/types";

// One table drives both the TS reference checkers and the Python grader.
const FIXTURES: { kind: CheckerKind; exp: string; act: string; ok: boolean; why: string }[] = [
  { kind: "wcmp", exp: "1 2 3", act: "1 2 3\n", ok: true, why: "trailing newline" },
  { kind: "wcmp", exp: "a b\n", act: "a   b\r\n", ok: true, why: "spaces and CRLF" },
  { kind: "wcmp", exp: "a\nb", act: "a b", ok: true, why: "newline vs space" },
  { kind: "wcmp", exp: "", act: "", ok: true, why: "both empty" },
  { kind: "wcmp", exp: "", act: "\n \n", ok: true, why: "whitespace only" },
  { kind: "wcmp", exp: "a b", act: "a", ok: false, why: "too short" },
  { kind: "wcmp", exp: "a", act: "a b", ok: false, why: "too long" },
  { kind: "wcmp", exp: "abc", act: "abd", ok: false, why: "token differs" },
  { kind: "wcmp", exp: "Yes", act: "YES", ok: false, why: "case sensitive" },
  { kind: "wcmp", exp: "1", act: "01", ok: false, why: "wcmp compares text" },
  { kind: "ncmp", exp: "15\n", act: "15", ok: true, why: "plain integer" },
  { kind: "ncmp", exp: "1\n2\n", act: "1 2", ok: true, why: "layout ignored" },
  { kind: "ncmp", exp: "-3", act: "-3", ok: true, why: "negative" },
  { kind: "ncmp", exp: "0", act: "0", ok: true, why: "zero" },
  { kind: "ncmp", exp: "55923822720704201", act: "55923822720704201\n", ok: true, why: "64-bit value" },
  { kind: "ncmp", exp: "9223372036854775807", act: "9223372036854775807", ok: true, why: "INT64_MAX" },
  { kind: "ncmp", exp: "-9223372036854775808", act: "-9223372036854775808", ok: true, why: "INT64_MIN" },
  { kind: "ncmp", exp: "1", act: "9223372036854775808", ok: false, why: "above INT64_MAX" },
  { kind: "ncmp", exp: "15", act: "015", ok: false, why: "leading zero" },
  { kind: "ncmp", exp: "0", act: "-0", ok: false, why: "negative zero" },
  { kind: "ncmp", exp: "5", act: "+5", ok: false, why: "plus sign" },
  { kind: "ncmp", exp: "5", act: "5.0", ok: false, why: "not an integer" },
  { kind: "ncmp", exp: "10", act: "1e1", ok: false, why: "exponent form" },
  { kind: "ncmp", exp: "1 2", act: "1 2 3", ok: false, why: "extra number" },
  { kind: "ncmp", exp: "1 2", act: "1", ok: false, why: "missing number" },
  { kind: "ncmp", exp: "7", act: "8", ok: false, why: "wrong value" },
  { kind: "ncmp", exp: "", act: "", ok: true, why: "empty output expected" },
];

describe("tokenize", () => {
  it("splits on ASCII whitespace only", () => {
    expect(tokenize("  a\tb\r\nc  ")).toEqual(["a", "b", "c"]);
    expect(tokenize("")).toEqual([]);
    expect(tokenize("\n\n")).toEqual([]);
    // A non-breaking space is not a separator in testlib.
    expect(tokenize("a b")).toEqual(["a b"]);
  });
});

describe("parseInt64", () => {
  it("accepts canonical 64-bit integers only", () => {
    expect(parseInt64("42")).toBe(BigInt(42));
    expect(parseInt64("-42")).toBe(BigInt(-42));
    expect(parseInt64("042")).toBeNull();
    expect(parseInt64("-0")).toBeNull();
    expect(parseInt64("")).toBeNull();
    expect(parseInt64("9223372036854775808")).toBeNull();
  });
});

describe("TS checkers", () => {
  it.each(FIXTURES)("$kind: $why", ({ kind, exp, act, ok }) => {
    expect(check(kind, exp, act).ok).toBe(ok);
  });

  it("explains failures without echoing data", () => {
    expect(wcmp("a b", "a").message).toMatch(/too short/);
    expect(ncmp("1", "1 2").message).toMatch(/too long/);
    expect(ncmp("1", "x").message).toMatch(/not a valid integer/);
  });

  it("maps meta.json checker names", () => {
    expect(checkerFromMeta("std::ncmp")).toBe("ncmp");
    expect(checkerFromMeta("std::wcmp")).toBe("wcmp");
    expect(() => checkerFromMeta("checker.cpp")).toThrow(/Unsupported/);
  });
});

// Parity: the Python grader must agree with the TS reference on every fixture.
function findPython(): string | null {
  for (const cmd of ["python3", "python"]) {
    const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim() === "3") return cmd;
  }
  return null;
}

const python = findPython();
const dir = mkdtempSync(join(tmpdir(), "judge-parity-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(!python)("Python grader checkers (parity)", () => {
  const grader = join(dir, "grader.py");
  writeFileSync(grader, GRADER_PY);

  it.each(FIXTURES.map((f, i) => ({ ...f, i })))("$kind: $why", ({ kind, exp, act, ok, i }) => {
    const e = join(dir, `${i}.exp`);
    const a = join(dir, `${i}.act`);
    writeFileSync(e, exp);
    writeFileSync(a, act);
    const r = spawnSync(python!, ["-I", grader, "check", kind, e, a], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout.trim().split("\n").pop()!)).toEqual({ ok });
  });
});
