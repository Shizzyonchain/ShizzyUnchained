import { getSubnetNewsBriefs } from "../../../lib/subnet-news";
import { indexNews } from "../../../lib/news-search";

export const dynamic = "force-static";

export function GET() {
  const editions = getSubnetNewsBriefs().filter(r => r.date.startsWith("2026-") && r.publishedAt);
  return Response.json(indexNews(editions).map(({ date, netuid, name, item }) => ({
    date: date.slice(5),
    label: netuid == null ? name : `SN${netuid} ${name}`,
    headline: item.headline,
    status: item.status,
  })));
}
