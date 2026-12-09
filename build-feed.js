#!/usr/bin/env node
// Builds feed.xml, an RSS 2.0 feed of the bank with the newest additions first.
//
//   node build-feed.js           write feed.xml
//   node build-feed.js --check   exit 1 if feed.xml is out of date (writes nothing)
//
// Where the "date added" comes from:
//   1. a story's own "added" field ("YYYY-MM-DD"), if it has one;
//   2. otherwise the date of the first commit whose stories.json contains the story's id.
// A story with neither is an error. The script never guesses a date.
//
// The feed's links use the canonical address in index.html, and its category names
// come from the CATS table there, so the feed can't drift from the page.
// No dependencies: plain Node and git.
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const DIR = __dirname;
const FEED = path.join(DIR, "feed.xml");
const check = process.argv.includes("--check");

function fail(msg) { console.error("build-feed: " + msg); process.exit(1); }
const read = (f) => fs.readFileSync(path.join(DIR, f), "utf8");
const git = (args) => execFileSync("git", args, { cwd: DIR, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });

const stories = JSON.parse(read("stories.json"));
const html = read("index.html");

// ---- What the page says ----
const canon = html.match(/<link rel="canonical" href="([^"]+)">/);
if (!canon) fail('index.html has no <link rel="canonical">');
const SITE = canon[1].replace(/\/?$/, "/");

const catsBlock = html.match(/const CATS = \{([\s\S]*?)\n\};/);
if (!catsBlock) fail("index.html has no CATS table");
const CATS = Object.fromEntries([...catsBlock[1].matchAll(/(\w+):\s*\{\s*name:\s*"([^"]+)"/g)].map(m => [m[1], m[2]]));

// The page renders its own copy of the stories. If the two copies disagree, the feed
// would publish text (or links) that the page doesn't have, so stop.
const start = html.indexOf("const STORIES = ");
const end = html.indexOf("\n];", start);
if (start < 0 || end < 0) fail("index.html has no STORIES array");
let pageStories;
try { pageStories = JSON.parse(html.slice(start + "const STORIES = ".length, end + 2)); }
catch (e) { fail("the STORIES array in index.html doesn't parse: " + e.message); }
const onPage = new Map(pageStories.map(s => [s.id, JSON.stringify(s)]));
const differ = stories.filter(s => onPage.get(s.id) !== JSON.stringify(s)).map(s => s.id);
const missing = pageStories.filter(p => !stories.some(s => s.id === p.id)).map(p => p.id);
if (differ.length || missing.length)
  fail("index.html and stories.json disagree. Fix that first.\n" +
       (differ.length ? "  different or missing on the page: " + differ.join(", ") + "\n" : "") +
       (missing.length ? "  on the page but not in stories.json: " + missing.join(", ") + "\n" : ""));

const ids = new Set();
for (const s of stories) {
  if (ids.has(s.id)) fail(`duplicate id "${s.id}"`);
  ids.add(s.id);
  if (!/^[a-z0-9-]+$/.test(s.id)) fail(`id "${s.id}" must be lowercase letters, digits and hyphens (it becomes the link)`);
  if (!CATS[s.cat]) fail(`"${s.id}" has a category ("${s.cat}") that isn't in CATS`);
}

// ---- When each story was added ----
let firstSeen = null; // id -> ISO date of the first commit whose stories.json has it
function gitDates() {
  if (firstSeen) return firstSeen;
  firstSeen = new Map();
  try { git(["rev-parse", "--git-dir"]); } catch { fail("not a git repository, so stories without an \"added\" field can't be dated"); }
  if (git(["rev-parse", "--is-shallow-repository"]).trim() === "true")
    fail("this is a shallow clone, so the oldest commits are missing and dates would come out wrong. Run `git fetch --unshallow` first.");
  const log = git(["log", "--reverse", "--format=%H %aI", "--", "stories.json"]).trim();
  for (const line of log ? log.split("\n") : []) {
    const [sha, date] = line.split(" ");
    let text;
    try { text = git(["show", `${sha}:stories.json`]); } catch { continue; } // commit deleted the file
    let list;
    try { list = JSON.parse(text); } catch { fail(`stories.json in commit ${sha.slice(0, 7)} doesn't parse, so dates from it can't be trusted`); }
    for (const s of list) if (s && s.id && !firstSeen.has(s.id)) firstSeen.set(s.id, date);
  }
  return firstSeen;
}

const items = stories.map((s, order) => {
  let when, from;
  if (s.added !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.added) || isNaN(Date.parse(s.added))) fail(`"${s.id}" has an "added" date that isn't YYYY-MM-DD: ${s.added}`);
    when = s.added; from = "field";
  } else if (gitDates().has(s.id)) {
    when = gitDates().get(s.id); from = "git";
  } else {
    fail(`"${s.id}" has no "added" date and no commit of stories.json contains it yet.\n` +
         `  Either commit stories.json first and run this again, or give the story "added": "YYYY-MM-DD".`);
  }
  return { s, order, date: new Date(when), from };
});
// Newest first; stories added together keep the editor's order.
items.sort((a, b) => b.date - a.date || a.order - b.order);

// ---- XML ----
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rfc822 = (d) => d.toUTCString(); // e.g. "Fri, 14 Aug 2026 05:19:54 GMT"

function describe(s) {
  const p = [`<p>${esc(s.hook)}</p>`, `<p><strong>${esc(s.stat.v)}</strong> ${esc(s.stat.l)}</p>`];
  p.push(`<p><strong>Why it matters:</strong> ${esc(s.why)}</p>`);
  if (s.caveat && s.caveat.trim()) p.push(`<p><strong>What we're careful about:</strong> ${esc(s.caveat)}</p>`);
  const src = s.sources.map(x => x.url ? `<a href="${esc(x.url)}">${esc(x.name)}</a>` : esc(x.name));
  p.push(`<p><strong>Sources:</strong> ${src.join(" · ")}</p>`);
  p.push(`<p>${esc([s.place, s.year].filter(Boolean).join(", "))}</p>`);
  return p.join("");
}

const out = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
  "<channel>",
  "<title>The AI Story Bank</title>",
  `<link>${esc(SITE)}</link>`,
  `<atom:link href="${esc(SITE)}feed.xml" rel="self" type="application/rss+xml"/>`,
  "<description>True stories of artificial intelligence doing something good, each with its sources and its limits. From the Rational Optimist Society. Newest additions first.</description>",
  "<language>en</language>",
  `<lastBuildDate>${rfc822(items[0].date)}</lastBuildDate>`,
];
for (const { s, date } of items) {
  out.push(
    "<item>",
    `<title>${esc(s.title)}</title>`,
    `<link>${esc(SITE)}#${s.id}</link>`,
    // Not the URL, so readers don't re-announce every story if the site's address changes.
    `<guid isPermaLink="false">tag:rationaloptimistsociety.com,2026:ai-story-bank/${s.id}</guid>`,
    `<pubDate>${rfc822(date)}</pubDate>`,
    `<category>${esc(CATS[s.cat])}</category>`,
    `<description>${esc(describe(s))}</description>`,
    "</item>"
  );
}
out.push("</channel>", "</rss>", "");
const xml = out.join("\n");

// ---- Write or check ----
const byField = items.filter(i => i.from === "field").length;
const summary = `${items.length} stories, newest added ${items[0].date.toISOString().slice(0, 10)} ("${items[0].s.id}"); ` +
  `dates: ${items.length - byField} from git history, ${byField} from "added" fields; links to ${SITE}`;
if (check) {
  const current = fs.existsSync(FEED) ? fs.readFileSync(FEED, "utf8") : "";
  if (current !== xml) fail("feed.xml is out of date. Run `node build-feed.js` and commit the result.");
  console.log("feed.xml is up to date: " + summary);
} else {
  fs.writeFileSync(FEED, xml);
  console.log("wrote feed.xml: " + summary);
}
