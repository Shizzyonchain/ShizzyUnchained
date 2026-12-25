import { withSocialMetadata } from "../../lib/social-metadata";
import { Timeline } from "./timeline";
import "./timeline.css";

export const metadata = withSocialMetadata({
  title: "Bittensor Rewind 2026 | Shizzy Unchained",
  description: "Follow Templar, Conviction, Gamma and the year’s biggest subnet stories. Explore the evidence, TAO prices, market movers and Shizzy’s original clips.",
}, "/subnet-news/timeline");

export default function TimelinePage() {
  return <Timeline />;
}
