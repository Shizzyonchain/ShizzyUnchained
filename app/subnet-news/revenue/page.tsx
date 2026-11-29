import type { Metadata } from "next";
import Link from "next/link";
import data from "../../data/revenue.json";
import { withSocialMetadata } from "../../lib/social-metadata";
import { SubnetNewsHeader } from "../subnet-news-header";
import RevenueDashboard from "./revenue-dashboard";
import styles from "./page.module.css";

export const metadata: Metadata = withSocialMetadata({ title: "Bittensor Revenue Dashboard | Shizzy Unchained", description: "Compare reported company revenue and subnet token buybacks, with dated sources and clear coverage." }, "/subnet-news/revenue");

export default function RevenuePage() {
  return <><SubnetNewsHeader /><main className={styles.page}>
    <header className={styles.hero}><p className={styles.eyebrow}>FOLLOW THE BUSINESS</p><h1>Bittensor revenue</h1><p>Who is making money, and how much is going back into subnet tokens?</p></header>
    <RevenueDashboard data={data} />
    <section className={styles.guide}><h2>Read the numbers correctly</h2><div className={styles.guideGrid}>
      <article><h3>Company revenue</h3><p>Sales reported by the business operating the subnet. This is revenue, not profit, and may include business outside Bittensor. Company figures are not independently audited here. SayGM is estimated by the source.</p></article>
      <article><h3>Token buybacks</h3><p>Tracked team purchases of subnet tokens, including buy-and-burn activity. Taopill calls these “subnet revenue.” We label them buybacks because they are not the same as customer sales. Funding provenance is not independently verified here.</p></article>
      <article><h3>Annualized is a pace</h3><p>The last 30 days multiplied by 365 ÷ 30. It is not a year of earned revenue or a forecast. Cumulative buybacks cover each subnet’s available tracking history, which can start on different dates.</p></article>
    </div><p>Do not add company revenue, buybacks and Gamma spending together. They can overlap. Emissions, token price gains and market capitalization are not customer revenue.</p><p><Link href="/subnet-news/gamma">See Gamma service-credit usage →</Link></p></section>
    <footer className={styles.note}>Source: <a href={data.source} target="_blank" rel="noreferrer">Taopill by Unsupervised Capital</a>. Figures are attributed observations, not an independent audit by Shizzy Unchained. The source publisher holds TAO and subnet tokens. <a href={`/evidence/revenue/${data.asOf}.json`}>Download this dated snapshot</a>.</footer>
  </main></>;
}
