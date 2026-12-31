import { requestGuard } from "../../lib/request-protection";
import { NextResponse } from "next/server";
import { getTaoHistory } from "../../lib/tao-history";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const blocked = requestGuard(request, "research"); if (blocked) return blocked;
  const history = await getTaoHistory();
  if (!history.data.length && !history.dailyFallback) return NextResponse.json({ error: "TAO dollar history unavailable" }, { status: 503 });
  return NextResponse.json({ ...history, source: "coinbase", resolution: "1m" }, {
    headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=15" },
  });
}
