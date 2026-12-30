import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { newsSourceIssue } from "../app/lib/news-source-links.mjs";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const advance = read("content/developing-news.json");

test("the developing lead has dated, verified reporting and original evidence", () => {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
  assert.equal(date.format(new Date(advance.updatedAt)), advance.date);
  assert.equal(advance.story.status, "verified");
  assert.ok(advance.story.sources.length);
  for (const source of advance.story.sources) assert.equal(newsSourceIssue(source), null);
});

test("the full edition takes over the developing lead exactly once, even after a headline change", () => {
  const path = `content/subnet-news/${advance.date}.json`;
  if (!existsSync(path)) return;
  const edition = read(path);
  const all = [...edition.highlights, ...edition.ecosystem, ...edition.subnets.flatMap(s => s.updates)];
  const original = advance.story.sources[0].url;
  const matching = all.filter(story => story.sources.some(source => source.url === original));
  assert.equal(matching.length, 1, "Retain the original announcement in one story in the full edition");
  assert.equal(edition.storyOrder[0], matching[0].headline);
  assert.equal(matching[0].status, "verified");
});
