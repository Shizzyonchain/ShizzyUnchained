import { unstable_cache } from "next/cache";
import { readBurn } from "../../lib/tao-burn";
import { getInitialMarkets } from "../../lib/market-data";
import { getTaoQuote } from "../../lib/tao-price-source";
import { quoteFresh } from "../../lib/fx-price";
import { responseCoalescer } from "../../lib/request-protection";

const shared = responseCoalescer();
export async function GET() {
  return shared("tao-burn", async () => {
    try {
      const [snapshot, quote] = await Promise.all([
        getInitialMarkets().then(rows => readBurn(rows, (cut, load) =>
          unstable_cache(load, ["tao-burn-midnight-v1", String(cut)], { revalidate: 86400 })())),
        getTaoQuote().catch(() => null),
      ]);
      return Response.json({ ...snapshot, usd: quote && quoteFresh(quote) ? quote.usd : null }, {
        headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=15" },
      });
    } catch (error) {
      console.error("TAO burn verification failed", error instanceof Error ? error.message : "RPC unavailable");
      return Response.json({error:"Finney burn data unavailable"}, {status:503,headers:{"Cache-Control":"no-store"}});
    }
  }, 12000);
}
