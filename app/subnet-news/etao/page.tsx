import type { Metadata } from "next";
import { withSocialMetadata } from "../../lib/social-metadata";
import { SubnetNewsHeader } from "../subnet-news-header";
import { getEtaoPageData } from "../../lib/etao-source";
import { allocationChanges, emissionPercent, type EmissionChange } from "../../lib/etao";
import { EmissionDirectory } from "./splits";
import { EmissionLabel } from "./emission-label";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = withSocialMetadata({
  title: "eTAO Emission Changes | Shizzy Unchained",
  description: "See which Bittensor subnets changed their reward splits, who gets a bigger share and when each change happened.",
  alternates: { canonical: "/subnet-news/etao" },
}, "/subnet-news/etao");

const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: "UTC" });
const time = (value: string | number) => dateTime.format(new Date(value)) + " UTC";
const block = (value: number) => value.toLocaleString("en-US");

function Verification({ data, stale, historyStale }: Awaited<ReturnType<typeof getEtaoPageData>>) {
  const { indexedReview: index, eventReview: full, targetedReview: targeted } = data;
  return <section aria-label="Chain coverage" className={styles.coverage}>
    <details>
      <summary>
        <span className={styles.status}>
          <strong data-delayed={stale || historyStale}>{Object.keys(data.weights).length} subnets monitored</strong>
          <span>Checked every 15 minutes</span>
          <span>Last updated {stale ? time(data.checkedAt) : clock.format(new Date(data.checkedAt)) + " UTC"}</span>
        </span>
        <span className={styles.toggle}>View verification details</span>
      </summary>
      <div className={styles.evidence}>
        <strong>Current splits</strong>
        <p>We read the latest confirmed splits from {data.source} at {time(data.checkedAt)} (block {block(data.block)}, runtime {data.runtime}).
          A change that gets reversed between checks can go unnoticed. We verify the transaction separately to confirm the exact time and the split before and after.</p>
        {index && <>
          <strong>Latest transaction search</strong>
          <p>We searched blocks {block(index.fromBlock)} to {block(index.toBlock)} through {time(index.throughTime)}.
            {" "}{index.transactionCount === 0 ? "The search found no matching changes in that range." :
              `We verified ${index.transactionCount} ${index.transactionCount === 1 ? "transaction" : "transactions"} in that range.`}
            {" "}<a href={index.evidence}>Indexed review evidence ↗</a></p>
        </>}
        <strong>Block-by-block review</strong>
        <p>We checked every block from {block(full.fromBlock)} to {block(full.toBlock)} and found {full.eventCount} transactions that changed splits.
          This includes changes reversed between checks. The full review covers only this range. Reviewed {time(full.checkedAt)}.
          {" "}<a href={full.evidence}>Latest block-by-block evidence ↗</a></p>
        {targeted && <>
          <strong>Individual transaction check</strong>
          <p>On {time(targeted.checkedAt)} we checked the splits before and after {targeted.transactionCount} {targeted.transactionCount === 1 ? "transaction" : "transactions"} using a snapshot at block {block(targeted.snapshotBlock)}.
            This check only covers the listed transactions. <a href={targeted.evidence}>Transaction verification evidence ↗</a></p>
        </>}
      </div>
    </details>
    {(stale || historyStale) && <div role="status" className={styles.warning}>
      {stale && <p>Subnet updates are delayed. The last known splits are shown.</p>}
      {historyStale && <p>Transaction history is delayed. Recent changes may be missing.</p>}
    </div>}
  </section>;
}

function Share({ from, to, direction }: { from: string; to: string; direction: number }) {
  return <dd>{direction === 0 ? to : <>{from} → <b className={direction > 0 ? styles.up : styles.down}>{to}</b></>}</dd>;
}

function ChangeCard({ change, name }: { change: EmissionChange; name?: string }) {
  const { shares, gamma, summary } = allocationChanges(change);
  const id = `SN${change.netuid}`;
  return <article>
    <h3>{id}{name && name !== id ? ` · ${name}` : ""}</h3>
    <time dateTime={new Date(change.timestamp).toISOString()}>{time(change.timestamp)}</time>
    <p>{summary}</p>
    <dl>
      {shares.map(row => <div key={row.label}>
        <dt><EmissionLabel label={row.label} /></dt><Share {...row} />
      </div>)}
      {gamma.map(row => <div key={row.netuid}>
        <dt>Gamma to SN{row.netuid}</dt><Share {...row} />
      </div>)}
    </dl>
    <a href={`https://taostats.io/extrinsic/${change.block}-${String(change.extrinsic).padStart(4, "0")}`} target="_blank" rel="noreferrer">
      Transaction {change.block}-{change.extrinsic} ↗
    </a>
  </article>;
}

export default async function EtaoPage() {
  const page = await getEtaoPageData();
  const { data, historyThrough } = page;
  const changes = [...data.changes].sort((a, b) => b.block - a.block || b.extrinsic - a.extrinsic);
  return <main className="news-shell">
    <SubnetNewsHeader />
    <div className={styles.page}>
      <div className={styles.heading}>
        <div>
          <h1>eTAO Changes</h1>
          <p>See how each subnet divides its new tokens and who gets a bigger share.</p>
        </div>
        <a href="#splits">Find a subnet’s current split ↓</a>
      </div>
      <Verification {...page} />
      <section>
        <div className={styles.heading}>
          <h2>Latest changes</h2>
          <span>{changes.length} verified changes · History checked through {time(historyThrough)}</span>
        </div>
        {data.observations.length > 0 && <a className={styles.pending} href="#pending">
          {data.observations.length} awaiting verification ↓
        </a>}
        <div className={styles.cards}>
          {changes.map(change => <ChangeCard key={`${change.block}-${change.extrinsic}-${change.netuid}`} change={change} name={change.name || data.names[String(change.netuid)]} />)}
        </div>
      </section>
      {data.observations.length > 0 && <section id="pending">
        <h2>Awaiting verification</h2>
        <p>We spotted these differences between checks. The exact transaction and time are still unconfirmed.</p>
        {data.observations.map(row => <article className={styles.note} key={`${row.toBlock}-${row.netuid}`}>
          <h3>SN{row.netuid}</h3>
          <p>Detected {time(row.detectedAt)} between blocks {block(row.fromBlock)} and {block(row.toBlock)}.</p>
          <p>{row.before ? row.before.map(emissionPercent).join(" / ") : "New split"} → {row.after ? row.after.map(emissionPercent).join(" / ") : "Split removed"} (burn / recycle / owner / validators / miners)</p>
          {row.afterGamma !== undefined && <p>Gamma {row.beforeGamma?.map(g => `SN${g.netuid} ${emissionPercent(g.weight)}`).join(", ") || "None"} → {row.afterGamma.map(g => `SN${g.netuid} ${emissionPercent(g.weight)}`).join(", ") || "None"}</p>}
        </article>)}
      </section>}
      <section id="splits">
        <h2>Current splits</h2>
        <p>Each percentage shows how much of the subnet’s new token supply goes to that group or use. Tap a label for details.</p>
        <EmissionDirectory weights={data.weights} names={data.names} gamma={data.gamma} />
      </section>
      <section className={styles.note}>
        <h2>How to read the numbers</h2>
        <p>These percentages show how a subnet divides its own tokens, called alpha. The market page shows the subnet’s share of rewards across the whole network. We round splits to two decimals.</p>
        <p>Root gets paid first from the validator share, up to that share’s limit. Other validators split the rest. Past returns can still reflect an older split. A larger share doesn’t guarantee a higher return or price.</p>
        <p>Burn and recycle percentages apply to future tokens. A configured burn percentage does not prove a specific amount has already been destroyed. Gamma shows how much is set aside for services from another subnet. It doesn’t confirm a purchase.</p>
        <p>SN74 inherited its 0 / 50 / 50 split, so we don’t count it as a new change.</p>
        <a href="https://www.bittensor.com/docs/guides/etao" target="_blank" rel="noreferrer">Official eTAO rules ↗</a>
      </section>
    </div>
  </main>;
}
