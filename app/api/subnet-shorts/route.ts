import { readShorts } from "../../lib/subnet-shorts";
import { responseCoalescer } from "../../lib/request-protection";

const shared = responseCoalescer();
export async function GET() {
  return shared("shorts", async () => {
    try {
      const snapshot = await readShorts("https://entrypoint-finney.opentensor.ai")
        .catch(() => readShorts("https://archive.chain.opentensor.ai"));
      return Response.json(snapshot,{headers:{"Cache-Control":"public, s-maxage=30"}});
    } catch {
      return Response.json({error:"Short positions unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
    }
  }, 25000);
}
