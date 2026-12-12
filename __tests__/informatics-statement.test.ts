// @vitest-environment node
import { describe, expect, it } from "vitest";
import { parseStatement, renderInline, renderMarkdown, SECTION_MARKER } from "@/lib/informatics/statement";
import { tarHeader } from "@/lib/informatics/tar";

const MD = `# Storm Shelters

Time limit: 1 second
Memory limit: 256 megabytes

## Legend

A region has $n$ villages. Tonight a storm may close **one** road. The road is *dangerous* for $v$.

## Input

The first line contains $n$ and $m$ ($1 \\le n < 10$).

## Constraints

- $1 \\le n \\le 2 \\cdot 10^5$
- Two villages can be joined by several roads.

## Subtasks

| Subtask | Points | Additional constraints | Required subtasks |
|---|---|---|---|
| 0 | 0 | Examples | – |
| 1 | 5 | $n \\le 100$ | 0 |

The roads form a *forest* if there is no cycle.

## Examples

### Example 1

Input:

\`\`\`
3 1
1 2
\`\`\`

Output:

\`\`\`
0 1 0
\`\`\`

### Example 2

Input:

\`\`\`
1 0
\`\`\`

Output:

\`\`\`
0
\`\`\`

## Notes

<script>alert(1)</script> is shown as text.
`;

describe("parseStatement", () => {
  const s = parseStatement(MD);

  it("extracts title and examples", () => {
    expect(s.title).toBe("Storm Shelters");
    expect(s.examples).toEqual([
      { input: "3 1\n1 2\n", output: "0 1 0\n" },
      { input: "1 0\n", output: "0\n" },
    ]);
  });

  it("reads the subtask table with rendered math", () => {
    expect(s.subtaskRows.map((r) => [r.index, r.points, r.required])).toEqual([
      [0, 0, "–"],
      [1, 5, "0"],
    ]);
    expect(s.subtaskRows[1].constraintsHtml).toContain("katex");
  });

  it("drops limits, subtasks and examples but keeps order via the marker", () => {
    expect(s.bodyMarkdown).not.toMatch(/Time limit|Memory limit|### Example/);
    expect(s.html).not.toContain("<table>");
    const marker = s.html.indexOf(SECTION_MARKER);
    expect(marker).toBeGreaterThan(s.html.indexOf("Constraints"));
    expect(marker).toBeLessThan(s.html.indexOf("Notes"));
    // Prose under the subtask table stays, before the marker.
    expect(s.html.indexOf("forest")).toBeLessThan(marker);
  });

  it("renders the Markdown subset and escapes raw HTML", () => {
    expect(s.html).toContain("<strong>one</strong>");
    expect(s.html).toContain("<em>dangerous</em>");
    expect(s.html).toContain("<ul><li>");
    expect(s.html).toContain("&lt;script&gt;");
    expect(s.html).not.toContain("<script>");
  });
});

describe("renderInline / renderMarkdown", () => {
  it("does not apply emphasis inside math", () => {
    const html = renderInline("$a*b*c$ and *x*");
    expect(html).not.toContain("<em>b</em>");
    expect(html).toContain("<em>x</em>");
  });

  it("renders fenced code verbatim and escaped", () => {
    expect(renderMarkdown("```\na < b\n```")).toBe("<pre><code>a &lt; b</code></pre>");
  });
});

describe("tarHeader", () => {
  it("writes a valid ustar header checksum", () => {
    const h = tarHeader("01.in", 3);
    const stored = Number.parseInt(h.subarray(148, 154).toString("ascii"), 8);
    const copy = Buffer.from(h);
    copy.fill(0x20, 148, 156);
    expect(copy.reduce((s, b) => s + b, 0)).toBe(stored);
    expect(h.subarray(257, 262).toString("ascii")).toBe("ustar");
  });

  it("refuses nested or long names", () => {
    expect(() => tarHeader("a/b", 1)).toThrow();
    expect(() => tarHeader("x".repeat(120), 1)).toThrow();
  });
});
