import { withSocialMetadata } from "../lib/social-metadata";
import type { Metadata } from "next";
import { PartnerDirectory } from "../partners/partner-directory";
import { CreatorShell } from "../creator-shell";

export const metadata: Metadata = withSocialMetadata({
  title: "Bittensor Ecosystem Tools | ShizzyUnchained",
  description: "Explore ShizzyUnchained tools for Bittensor research, staking, crypto trading, security and privacy, including BTCC with referral code SHIZZY and the AlphaChaser community offer.",
  alternates: { canonical: "/tools" },
}, "/tools");

export default function ToolsPage() {
  return <CreatorShell><PartnerDirectory /></CreatorShell>;
}
