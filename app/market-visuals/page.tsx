import { withSocialMetadata } from "../lib/social-metadata";
import { getTaoHistory } from "../lib/tao-history";
import type { Metadata } from "next";
import { Dashboard } from "../dashboard";
import { getInitialMarkets, getInitialTaoQuote, getInitialRenderTime } from "../lib/market-data";

export const metadata: Metadata = withSocialMetadata({
  title: "Market Visuals | Bittensor Subnet Market Map | ShizzyUnchained",
  description: "Explore Bittensor with interactive balls, a market-cap-weighted heat map and live subnet longs and shorts. Drag, toss, search and compare live subnet market moves.",
  alternates: { canonical: "/market-visuals" },
}, "/market-visuals");

export default async function MarketVisualsPage({searchParams}:{searchParams:Promise<{currency?:string}>}) {
  const currency = (await searchParams).currency === "tao" ? "tao" : "usd";
  const [initialRows, quote, initialDollarHistory] = await Promise.all([getInitialMarkets(), getInitialTaoQuote(), getTaoHistory()]);
  const initialNow = await getInitialRenderTime();
  return <Dashboard initialCurrency={currency} initialNow={initialNow} initialDollarHistory={initialDollarHistory} initialView="bubbles" initialRows={initialRows} initialTaoUsd={quote?.usd || 0} initialTaoQuote={quote} />;
}
