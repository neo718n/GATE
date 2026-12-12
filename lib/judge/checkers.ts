// Reference implementation of the two testlib checkers the Sample packages
// use. The grader script that runs inside the sandbox (grader-script.ts)
// implements the same rules in Python; __tests__/judge-checkers.test.ts keeps
// the two in step on a shared fixture table.
//
// Rules (testlib semantics, simplified to what our packages need):
// - tokens are separated by ASCII whitespace (space, \t, \n, \r, \f, \v);
//   amount and kind of whitespace never matter;
// - std::wcmp: the token sequences must be identical;
// - std::ncmp: every participant token must be a signed 64-bit integer in
//   canonical form (no "+", no leading zeros, no "-0"); the integer
//   sequences must be identical.

import type { CheckerKind } from "./types";

export interface CheckResult {
  ok: boolean;
  /** Short, student-safe explanation (never contains test data). */
  message: string;
}

const WS = /[ \t\n\r\f\v]+/;
const CANONICAL_INT = /^-?(0|[1-9][0-9]*)$/;
const INT64_MIN = -(BigInt(2) ** BigInt(63));
const INT64_MAX = BigInt(2) ** BigInt(63) - BigInt(1);

export function tokenize(text: string): string[] {
  const trimmed = text.replace(/^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$/g, "");
  return trimmed === "" ? [] : trimmed.split(WS);
}

function lengthMismatch(expected: number, actual: number): CheckResult {
  return actual < expected
    ? { ok: false, message: `Output is too short: expected ${expected} tokens, found ${actual}` }
    : { ok: false, message: `Output is too long: expected ${expected} tokens, found ${actual}` };
}

export function wcmp(expected: string, actual: string): CheckResult {
  const exp = tokenize(expected);
  const act = tokenize(actual);
  const n = Math.min(exp.length, act.length);
  for (let i = 0; i < n; i++) {
    if (exp[i] !== act[i]) return { ok: false, message: `Token ${i + 1} differs` };
  }
  if (exp.length !== act.length) return lengthMismatch(exp.length, act.length);
  return { ok: true, message: `${exp.length} tokens` };
}

/** Parses a canonical signed 64-bit integer, or returns null. */
export function parseInt64(token: string): bigint | null {
  if (!CANONICAL_INT.test(token) || token === "-0") return null;
  const v = BigInt(token);
  return v < INT64_MIN || v > INT64_MAX ? null : v;
}

export function ncmp(expected: string, actual: string): CheckResult {
  const exp = tokenize(expected);
  const act = tokenize(actual);
  const n = Math.min(exp.length, act.length);
  for (let i = 0; i < n; i++) {
    const a = parseInt64(act[i]);
    if (a === null) return { ok: false, message: `Token ${i + 1} is not a valid integer` };
    if (BigInt(exp[i]) !== a) return { ok: false, message: `Number ${i + 1} differs` };
  }
  if (exp.length !== act.length) return lengthMismatch(exp.length, act.length);
  return { ok: true, message: `${exp.length} numbers` };
}

export function check(kind: CheckerKind, expected: string, actual: string): CheckResult {
  return kind === "ncmp" ? ncmp(expected, actual) : wcmp(expected, actual);
}

/** Maps a meta.json checker name to our checker kind. */
export function checkerFromMeta(name: string): CheckerKind {
  if (name === "std::ncmp") return "ncmp";
  if (name === "std::wcmp") return "wcmp";
  throw new Error(`Unsupported checker "${name}" (only std::ncmp and std::wcmp are implemented)`);
}
