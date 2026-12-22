import { extractContacts, extractLinks, extractNavigationGroups, extractTitle, htmlToText, type NavGroup } from "@/lib/text";
import { fetchPublic } from "./fetch";

export const MAX_CRAWL_PAGES = 150;
export const DEFAULT_CRAWL_PAGES = MAX_CRAWL_PAGES;

export type CrawlPayload = {
  mode: "single" | "crawl";
  queue: string[];
  visited: string[];
  maxPages: number;
  failed: { url: string; error: string }[];
  /** md5 of paragraphs seen on the first crawled page; repeated elsewhere = site boilerplate */
  boilerplate?: string[];
};

export function normalizeUrl(raw: string) {
  const u = new URL(raw.trim());
  u.hash = "";
  return u.toString().replace(/\/$/, "");
}

export function newCrawlPayload(startUrl: string, mode: "single" | "crawl", maxPages = MAX_CRAWL_PAGES): CrawlPayload {
  return { mode, queue: [normalizeUrl(startUrl)], visited: [], maxPages: Math.min(maxPages, MAX_CRAWL_PAGES), failed: [] };
}

const bareHost = (host: string) => host.replace(/^www\./i, "");

/** The same page under "www." and non-www gets one address: the start URL's origin. */
export function onSiteOrigin(url: string, startUrl: string) {
  const u = new URL(url);
  const start = new URL(startUrl);
  return bareHost(u.host) === bareHost(start.host) ? normalizeUrl(start.origin + u.pathname + u.search) : url;
}

/**
 * Sitemap entries belonging to the crawled site. "www." and non-www count as the same site,
 * and entries are rewritten to the start URL's origin so pages are not indexed twice.
 */
export function sitemapPageUrls(locs: string[], startUrl: string) {
  const start = new URL(startUrl);
  return locs.flatMap((loc) => {
    try {
      const u = new URL(loc.replace(/&amp;/g, "&"));
      if (bareHost(u.host) !== bareHost(start.host)) return [];
      if (/\.(png|jpe?g|gif|svg|webp|zip|gz|mp[34]|webm)$/i.test(u.pathname)) return [];
      return [normalizeUrl(start.origin + u.pathname + u.search)];
    } catch {
      return [];
    }
  });
}

/** Seed the crawl queue from sitemap.xml (following sitemap indexes) so the whole site is covered. */
export async function discoverSitemapUrls(startUrl: string, limit: number) {
  const queue = [`${new URL(startUrl).origin}/sitemap.xml`];
  const pages = new Set<string>();
  for (let i = 0; i < queue.length && i < 10 && pages.size < limit; i++) {
    try {
      const { buffer } = await fetchPublic(queue[i], { timeoutMs: 8000, accept: "application/xml,text/xml" });
      const locs = [...buffer.toString("utf8").matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);
      for (const url of sitemapPageUrls(locs, startUrl)) {
        if (/\.xml$/i.test(new URL(url).pathname)) queue.push(url);
        else pages.add(url);
      }
    } catch {
      /* missing or unreadable sitemap: link discovery still covers the site */
    }
  }
  return [...pages].slice(0, limit);
}

export async function fetchPage(url: string) {
  const { buffer, contentType, finalUrl } = await fetchPublic(url);
  if (contentType.includes("application/pdf")) {
    const { extractFromFile } = await import("./extract");
    const { text } = await extractFromFile(buffer, "document.pdf");
    return { text, title: url.split("/").pop() ?? url, links: [] as string[], finalUrl, navigation: [] as NavGroup[], contacts: null as ReturnType<typeof extractContacts> | null };
  }
  const html = buffer.toString("utf8");
  if (!contentType.includes("html") && !/<html/i.test(html)) {
    return { text: html.trim(), title: url, links: [] as string[], finalUrl, navigation: [] as NavGroup[], contacts: null as ReturnType<typeof extractContacts> | null };
  }
  return { text: htmlToText(html), title: extractTitle(html) ?? url, links: extractLinks(html, finalUrl), finalUrl, navigation: extractNavigationGroups(html), contacts: extractContacts(html) };
}
