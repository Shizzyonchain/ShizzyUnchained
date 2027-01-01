import assert from "node:assert/strict";
import test from "node:test";
import { subnetProjectLinks } from "../app/lib/subnet-project-links.ts";

test("website comes first and shortcuts use the project’s own URLs", () => {
  assert.deepEqual(subnetProjectLinks({
    website: "  example.org/subnet  ", github_repo: "owner/repo-name", discord: "discord.gg/project",
    additional: "X: https://x.com/project | Docs https://example.org/docs | Telegram: https://t.me/project.",
  }), [
    { label: "Website", href: "https://example.org/subnet" },
    { label: "GitHub", href: "https://github.com/owner/repo-name" },
    { label: "Discord", href: "https://discord.gg/project" },
    { label: "X", href: "https://x.com/project" },
    { label: "Docs", href: "https://example.org/docs" },
    { label: "Telegram", href: "https://t.me/project" },
  ]);
});

test("avoid empty links, usernames, mislabeled destinations and repeated URLs", () => {
  assert.deepEqual(subnetProjectLinks({ website: " ", discord: "@handle", contact: "person@example.org" }), []);
  assert.deepEqual(subnetProjectLinks({
    website: "javascript:alert(1)", github_repo: "https://github.com.example/repo", discord: "https://discord.gg@example.org/bad",
    additional: "X: @handle | https://x.com.example/fake | https://someone:secret@docs.example.org",
  }), []);
  assert.deepEqual(subnetProjectLinks({
    website: "https://docs.example.org", additional: "https://docs.example.org https://x.com/one https://x.com/one",
  }), [{ label: "Website", href: "https://docs.example.org/" }, { label: "X", href: "https://x.com/one" }]);
});
