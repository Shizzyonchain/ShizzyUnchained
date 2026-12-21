import { withSocialMetadata } from "../../lib/social-metadata";
import { BurnTracker } from "./tracker";

export const metadata = withSocialMetadata({
  title: "TAO Burn Tracker | Live Bittensor Supply and Subnet Pool Tax",
  description: "Track TAO destroyed on Bittensor, remaining supply, daily burns and each subnet’s pool tax from finalized Finney blocks.",
}, "/subnet-news/tao-burn");

export default function TaoBurnPage() {
  return <BurnTracker />;
}
