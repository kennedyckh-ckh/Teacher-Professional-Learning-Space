import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseBlocks, parseInline, stripMarks, wrapSelection, toggleList, clearFormatting } from "@/lib/rich-text";
import { RichText } from "@/components/rich-text";

const html = (t: string) => renderToStaticMarkup(createElement(RichText, { text: t }));

describe("formatting in instructions", () => {
  it("shows bold, italic, underline and combinations", () => {
    expect(html("Read **this** first")).toBe('<div class="space-y-2 "><p class="whitespace-pre-wrap">Read <strong>this</strong> first</p></div>');
    expect(html("an *emphasised* word")).toContain("<em>emphasised</em>");
    expect(html("__important__")).toContain("<u>important</u>");
    expect(html("***both***")).toContain("<strong><em>both</em></strong>");
    expect(html("**bold with *italic* inside** and __under__")).toContain("<strong>bold with <em>italic</em> inside</strong>");
    expect(html("__under__")).toContain("<u>under</u>");
  });

  it("makes bulleted and numbered lists, with formatting inside the items, and keeps paragraphs and line breaks", () => {
    const out = html("Before you start:\n- read the **case**\n- note *two* ideas\n\n1. watch\n2. discuss\nThen share.");
    expect(out).toContain("<p class=\"whitespace-pre-wrap\">Before you start:</p>");
    expect(out).toContain("<ul class=\"list-disc space-y-1 pl-6\"><li>read the <strong>case</strong></li><li>note <em>two</em> ideas</li></ul>");
    expect(out).toContain("<ol class=\"list-decimal space-y-1 pl-6\"><li>watch</li><li>discuss</li></ol>");
    expect(out).toContain("<p class=\"whitespace-pre-wrap\">Then share.</p>");
    expect(html("line one\nline two")).toContain("line one\nline two");
    expect(parseBlocks("• one\n• two")).toEqual([{ t: "ul", items: [[{ t: "text", v: "one" }], [{ t: "text", v: "two" }]] }]);
  });

  it("never treats the text as HTML, and leaves ordinary text and unmatched marks alone", () => {
    const evil = html('<script>alert(1)</script> **<img src=x onerror=alert(1)>**');
    expect(evil).not.toContain("<script");
    expect(evil).not.toContain("<img");
    expect(evil).toContain("&lt;script&gt;");
    expect(html("2 * 3 * 4 = 24")).toBe('<div class="space-y-2 "><p class="whitespace-pre-wrap">2 * 3 * 4 = 24</p></div>');
    expect(html("a lonely ** pair and __ here")).not.toContain("<strong>");
    expect(html("snake_case_name and file__name")).not.toContain("<u>");
    expect(html("plain text with no marks")).toBe('<div class="space-y-2 "><p class="whitespace-pre-wrap">plain text with no marks</p></div>');
    expect(html("")).toBe("");
    expect(stripMarks("**Hello** *there*\n- one\n- __two__")).toBe("Hello there\n\none\ntwo");
    // very deep nesting stops instead of looping
    expect(parseInline("**" .repeat(40) + "x" + "**".repeat(40)).length).toBeGreaterThan(0);
  });

  it("toolbar helpers wrap the selection, keep spaces outside the marks, and make or remove lists", () => {
    // wrapping
    expect(wrapSelection("Read this now", 5, 9, "**")).toEqual({ value: "Read **this** now", start: 7, end: 11 });
    expect(wrapSelection("Read  this ", 4, 11, "*").value).toBe("Read  *this* ");
    expect(wrapSelection("abc", 1, 1, "__")).toEqual({ value: "a__text__bc", start: 3, end: 7 });
    expect(wrapSelection("abc", 1, 1, "__").value.slice(3, 7)).toBe("text");
    expect(wrapSelection("   ", 0, 3, "**").value).toBe("   ");
    // several lines: each line is marked on its own, after any bullet or number
    expect(wrapSelection("- one\n- two\n\nthree", 0, 20, "**").value).toBe("- **one**\n- **two**\n\n**three**");
    expect(wrapSelection("1. one\n2. two", 0, 13, "__").value).toBe("1. __one__\n2. __two__");
    // lists
    expect(toggleList("one\ntwo", 0, 7, "ul").value).toBe("- one\n- two");
    expect(toggleList("- one\n- two", 0, 11, "ul").value).toBe("one\ntwo");
    expect(toggleList("one\ntwo", 0, 7, "ol").value).toBe("1. one\n2. two");
    expect(toggleList("1. one\n2. two", 0, 13, "ol").value).toBe("one\ntwo");
    expect(toggleList("- one\n- two", 0, 11, "ol").value).toBe("1. one\n2. two"); // switch kind
    expect(toggleList("first\nsecond\nthird", 8, 8, "ul").value).toBe("first\n- second\nthird"); // only the current line
    expect(toggleList("a\n\nb", 0, 4, "ol").value).toBe("1. a\n\n2. b");
    // clearing
    expect(clearFormatting("**Bold** and *it* and __u__\n- item", 0, 0).value).toBe("Bold and it and u\nitem");
    expect(clearFormatting("**Bold** and **more**", 0, 8).value).toBe("Bold and **more**");
  });
});
