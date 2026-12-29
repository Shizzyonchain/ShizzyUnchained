"use client";
import { useState } from "react";
import { emissionLabels, emissionPercent, type GammaAllocation } from "../../lib/etao";
import { EmissionLabel } from "./emission-label";
import styles from "./page.module.css";

export function EmissionDirectory({ weights, names, gamma = {} }: {
  gamma?: Record<string, GammaAllocation[]>;
  weights: Record<string, string[]>;
  names: Record<string, string>;
}) {
  const [search, setSearch] = useState("");
  const rows = Object.entries(weights).sort(([a], [b]) => Number(a) - Number(b))
    .filter(([id]) => `SN${id} ${names[id] || ""}`.toLowerCase().includes(search.toLowerCase().trim()));
  return <>
    <label className={styles.search}>Find a subnet
      <input type="search" placeholder="Subnet number or name" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <p role="status">{rows.length} {rows.length === 1 ? "subnet" : "subnets"} shown</p>
    <div className={styles.directory}>
      {rows.map(([id, weights]) => <article key={id}>
        <h3>SN{id}{names[id] && names[id] !== `SN${id}` ? ` · ${names[id]}` : ""}</h3>
        <dl>
          {emissionLabels.map((label, i) => <div key={label}>
            <dt><EmissionLabel label={label} /></dt><dd>{emissionPercent(weights[i])}</dd>
          </div>)}
          {gamma[id]?.map(row => <div key={`gamma-${row.netuid}`}>
            <dt>Gamma → SN{row.netuid}{names[String(row.netuid)] ? ` · ${names[String(row.netuid)]}` : ""}</dt>
            <dd>{emissionPercent(row.weight)}</dd>
          </div>)}
        </dl>
      </article>)}
    </div>
  </>;
}
