"use client";
import { useState } from "react";
import styles from "./page.module.css";

type Row = { netuid: number; name: string; companyAnnualized: number | null; buybacksAnnualized: number | null; buybacksCumulative: number | null; estimated: boolean };
type Snapshot = { asOf: string; checkedAt: string; rows: Row[]; previous: {asOf: string; rows: Row[]} | null };
const money = (value: number | null) => value === null ? "Not reported" : new Intl.NumberFormat("en-US", {style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2}).format(value);
const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric", timeZone: "UTC"});

export default function RevenueDashboard({data}: {data: Snapshot}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"companyAnnualized" | "buybacksAnnualized" | "buybacksCumulative">("companyAnnualized");
  const [reported, setReported] = useState(false);
  const reporting = data.rows.filter(row => row.companyAnnualized !== null);
  const company = reporting.reduce((total, row) => total + (row.companyAnnualized ?? 0), 0);
  const buybacks = data.rows.reduce((total, row) => total + (row.buybacksAnnualized ?? 0), 0);
  const rows = data.rows.filter(row => (!reported || row.companyAnnualized !== null) && `${row.name} SN${row.netuid}`.toLowerCase().includes(query.toLowerCase())).sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const change = (row: Row) => {
    const previous = data.previous?.rows.find(old => old.netuid === row.netuid)?.companyAnnualized;
    if (previous == null || row.companyAnnualized === null) return "No comparison yet";
    if (previous === 0) return row.companyAnnualized === 0 ? "Unchanged" : "From $0";
    const percent = (row.companyAnnualized / previous - 1) * 100;
    return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
  };
  return <>
    <p className={styles.dateline}>Data through <strong>{date(data.asOf)}</strong> · Latest saved observation, not live · Checked {new Date(data.checkedAt).toLocaleString("en-US", {timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"})} Eastern</p>
    <div className={styles.stats}>
      <article><span>Company revenue · annualized</span><strong>{money(company)}</strong><small>Reported or estimated sales across {reporting.length} companies</small></article>
      <article><span>Buybacks + Gamma · annualized</span><strong>{money(buybacks)}</strong><small>Team buybacks and Gamma bought with TAO across {data.rows.length} subnets</small></article>
      <article><span>Company revenue coverage</span><strong>{reporting.length} / {data.rows.length}</strong><small>{data.rows.length - reporting.length} do not report. This is not the whole network.</small></article>
    </div>
    <section aria-labelledby="revenue-table-title"><h2 id="revenue-table-title">Follow the money by subnet</h2><p className={styles.note}>Both annualized columns use the last 30 days. {data.previous ? `Company change compares ${date(data.previous.asOf)} with ${date(data.asOf)}.` : "Daily comparisons will appear after a second dated snapshot. No change history is assumed."}</p>
      <div className={styles.controls}><label>Find a subnet<input type="search" placeholder="Name or SN number" value={query} onChange={event => setQuery(event.target.value)} /></label><label>Sort by<select value={sort} onChange={event => setSort(event.target.value as typeof sort)}><option value="companyAnnualized">Company revenue</option><option value="buybacksAnnualized">Buybacks + Gamma</option><option value="buybacksCumulative">Cumulative buybacks + Gamma</option></select></label><label className={styles.check}><input type="checkbox" checked={reported} onChange={event => setReported(event.target.checked)} />With company figures only</label></div>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Revenue comparison table"><table><caption>{rows.length} subnets shown · USD · Source: Taopill</caption><thead><tr><th scope="col">Subnet</th><th scope="col">Company revenue<br /><small>30D annualized</small></th><th scope="col">Buybacks + Gamma<br /><small>30D annualized</small></th><th scope="col">Cumulative buybacks + Gamma</th><th scope="col">Company change<br /><small>vs prior snapshot</small></th></tr></thead><tbody>{rows.map(row => <tr key={row.netuid}><th scope="row"><strong>{row.name}</strong><small>SN{row.netuid} · {row.companyAnnualized === null ? "Company not reporting" : row.estimated ? "Source estimate" : "Team reported"}</small></th><td>{money(row.companyAnnualized)}</td><td>{money(row.buybacksAnnualized)}</td><td>{money(row.buybacksCumulative)}</td><td>{change(row)}</td></tr>)}</tbody></table>{rows.length === 0 ? <p>No matching subnets. Try another name or clear the filter.</p> : null}</div>
    </section>
  </>;
}
