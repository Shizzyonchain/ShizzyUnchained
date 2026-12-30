import type { Metadata } from "next";
import { withSocialMetadata } from "../lib/social-metadata";
import { assertNewsItem, getSubnetNewsBriefs } from "../lib/subnet-news";
import developing from "../../content/developing-news.json";
import { NewsEdition } from "./news-edition";
import { SubnetNewsHeader } from "./subnet-news-header";
export const metadata:Metadata=withSocialMetadata({title:"Bittensor Daily News | Shizzy Unchained",description:"Read the latest Bittensor daily news immediately: subnet releases, research, partnerships, chain changes and sourced updates. Browse every previous edition.",alternates:{canonical:"/subnet-news"}},"/subnet-news");
export default function SubnetNewsPage() {
  const briefs = getSubnetNewsBriefs();
  if (!briefs[0]) return <main className="news-shell"><SubnetNewsHeader/><section className="news-coming"><h1>Bittensor Daily News</h1><p>The first edition will appear here when published.</p></section></main>;

  // An advance story belongs only on the index until that day's full edition arrives.
  const { story, updatedAt, date } = developing;
  assertNewsItem(story, "developing story");
  const advance = date > briefs[0].date ? { story, updatedAt } : undefined;
  return <NewsEdition brief={briefs[0]} briefs={briefs} advance={advance} />;
}
