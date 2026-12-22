import { describe, expect, it } from "vitest";
import { onSiteOrigin, sitemapPageUrls } from "@/lib/ingest/crawl";
import { extractLinks } from "@/lib/text";

describe("crawl coverage", () => {
  it("accepts sitemap entries with or without www, on the start origin", () => {
    const locs = ["https://acme.com/blog/post/", "https://www.acme.com/about", "https://acme.com/sitemap-0.xml", "https://other.com/x", "https://acme.com/a.jpg"];
    expect(sitemapPageUrls(locs, "https://www.acme.com")).toEqual([
      "https://www.acme.com/blog/post",
      "https://www.acme.com/about",
      "https://www.acme.com/sitemap-0.xml",
    ]);
  });

  it("gives www and non-www links one address", () => {
    expect(onSiteOrigin("https://acme.com/about/", "https://www.acme.com")).toBe("https://www.acme.com/about");
    expect(onSiteOrigin("https://other.com/x", "https://www.acme.com")).toBe("https://other.com/x");
  });

  it("does not follow phone numbers or emails written as plain links", () => {
    const html = '<a href="+12123476533">call</a><a href="info@acme.com">mail</a><a href="/pricing">p</a><a href="2024">y</a>';
    expect(extractLinks(html, "https://acme.com/exam")).toEqual(["https://acme.com/pricing", "https://acme.com/2024"]);
  });
});
