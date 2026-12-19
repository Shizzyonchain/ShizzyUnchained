import type { Metadata } from "next";
import Link from "next/link";
import data from "../../data/revenue.json";
import { withSocialMetadata } from "../../lib/social-metadata";
import { SubnetNewsHeader } from "../subnet-news-header";
import RevenueDashboard from "./revenue-dashboard";
import styles from "./page.module.css";

export const metadata: Metadata = withSocialMetadata({ title: "Bittensor Revenue Dashboard | Shizzy Unchained", description: "Compare reported company revenue and subnet buybacks and Gamma purchases, with dated sources and clear coverage." }, "/subnet-news/revenue");

export default function RevenuePage() {
  return <><SubnetNewsHeader /><main className={styles.page}>
    <header className={styles.hero}><p className={styles.eyebrow}>FOLLOW THE BUSINESS</p><h1>Bittensor revenue</h1><p>Compare company sales with purchases of subnet tokens and Gamma credits.</p></header>
    <RevenueDashboard data={data} />
    <section className={styles.guide}><h2>Read the numbers correctly</h2><div className={styles.guideGrid}>
      <article><h3>Company revenue</h3><p>Sales reported by the business operating the subnet. This is revenue, not profit, and may include business outside Bittensor. Company figures are not independently audited here. When available, SayGM sales are estimates from Taopill.</p></article>
      <article><h3>Buybacks + Gamma</h3><p>Taopill combines team token buybacks, including purchases for burning, with Gamma bought using TAO. This total cannot tell you how much came from customers or how much went to buybacks alone.</p></article>
      <article><h3>Annualized is a pace</h3><p>The last 30 days multiplied by 365 ÷ 30. It is not a year of earned revenue or a forecast. Cumulative totals cover each subnet’s available tracking history, which can start on different dates.</p></article>
    </div><p>These figures can overlap. Adding Gamma purchases again would double count them. Emissions, token price gains and market capitalization are not customer revenue.</p><p><Link href="/subnet-news/gamma">See Gamma service-credit usage →</Link></p></section>
    <footer className={styles.note}>Source: <a href={data.source} target="_blank" rel="noreferrer">Taopill by Unsupervised Capital</a>. Figures are attributed observations, not an independent audit by Shizzy Unchained. The source publisher holds TAO and subnet tokens. <a href={`/evidence/revenue/${data.asOf}.json`}>Download this dated snapshot</a>.</footer>
  </main></>;
}
