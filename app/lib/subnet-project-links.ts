type Project = {
  website?: string;
  github_repo?: string;
  discord?: string;
  additional?: string;
  contact?: string;
};

// Project owners supply these fields. Some use bare domains, repo names or usernames.
function webUrl(raw?: string) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value || /[\s\\]/.test(value)) return;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!url.hostname.includes(".") || url.username || url.password) return;
    return url;
  } catch {
    return;
  }
}

function onHost(url: URL | undefined, ...domains: string[]) {
  return url && domains.includes(url.hostname.replace(/^www\./, "")) && url.pathname !== "/" ? url : undefined;
}

export function discordUrl(value?: string) {
  return onHost(webUrl(value), "discord.gg", "discord.com", "discordapp.com");
}

export function subnetProjectLinks(project: Project) {
  const repo = typeof project.github_repo === "string" ? project.github_repo.trim() : "";
  const github = repo && /^[\w-]+\/[\w.-]+$/.test(repo) ? `github.com/${repo}` : repo;
  const links = new Map<string, string>();
  function add(label: string, url?: URL) {
    if (url && !links.has(label) && !Array.from(links.values()).includes(url.href)) links.set(label, url.href);
  }
  add("Website", webUrl(project.website));
  add("GitHub", onHost(webUrl(github), "github.com"));
  add("Discord", discordUrl(project.discord));

  // Only use explicit destinations from the notes, never guess a social URL from a handle.
  const notes = typeof project.additional === "string" ? project.additional : "";
  for (const match of notes.matchAll(/https?:\/\/[^\s<>"|)\]]+/gi)) {
    const url = webUrl(match[0].replace(/[.,;]+$/, ""));
    if (!url) continue;
    add("X", onHost(url, "x.com", "twitter.com"));
    add("Telegram", onHost(url, "t.me"));
    if (url.hostname.startsWith("docs.") || /^\/docs(?:\/|$)/i.test(url.pathname)) add("Docs", url);
  }
  if (typeof project.contact === "string" && /^https?:\/\//i.test(project.contact.trim())) add("Contact", webUrl(project.contact));
  return Array.from(links, ([label, href]) => ({ label, href }));
}
