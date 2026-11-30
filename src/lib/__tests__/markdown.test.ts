import { describe, expect, it } from "vitest";
import { countWords, htmlToMd, mdExcerpt, mdToHtml } from "../markdown";
import { detectDirection, highlightTerms, vaultAbs } from "../utils";

describe("markdown <-> html", () => {
  it("keeps headings, emphasis and lists", () => {
    const md = "## Title\n\nSome **bold** and *italic*.\n\n- one\n- two\n";
    const html = mdToHtml(md);
    expect(html).toContain("<h2>Title</h2>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<li>one</li>");
    const back = htmlToMd(html);
    expect(back).toContain("## Title");
    expect(back).toContain("**bold**");
    expect(back).toContain("- one");
  });

  it("round-trips task lists", () => {
    const md = "- [x] shipped\n- [ ] next\n";
    const back = htmlToMd(mdToHtml(md));
    expect(back).toContain("[x] shipped");
    expect(back).toContain("[ ] next");
  });

  it("keeps Persian text intact", () => {
    const md = "ایده من این است که یک اپلیکیشن هوشمند بسازم.";
    const html = mdToHtml(md);
    expect(html).toContain("ایده من این است");
    expect(htmlToMd(html)).toContain("ایده من این است");
  });

  it("strips scripts", () => {
    const html = mdToHtml("<script>alert(1)</script>hello");
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html).toContain("hello");
  });

  it("counts words for mixed content", () => {
    expect(countWords("one two three")).toBe(3);
    expect(countWords("")).toBe(0);
  });

  it("builds a plain excerpt", () => {
    expect(mdExcerpt("# Title\n\n**Body** text, more text", 20).length).toBeLessThanOrEqual(21);
  });
});

describe("utils", () => {
  it("detects direction from the first strong character", () => {
    expect(detectDirection("Create a local-first app")).toBe("ltr");
    expect(detectDirection("ایده من این است")).toBe("rtl");
    expect(detectDirection("ساخت یک AI Agent برای مدیریت")).toBe("rtl");
    expect(detectDirection("123")).toBe("ltr");
  });

  it("joins vault paths", () => {
    const root = "C:" + String.fromCharCode(92) + "Users" + String.fromCharCode(92) + "Vault";
    const expected =
      root + String.fromCharCode(92) + "Ideas" + String.fromCharCode(92) + "a.md";
    expect(vaultAbs(root, "Ideas/a.md")).toBe(expected);
  });

  it("highlights search terms", () => {
    const parts = highlightTerms("Build an AI agent", ["AI"]);
    expect(parts.some((p) => p.hit)).toBe(true);
  });
});
