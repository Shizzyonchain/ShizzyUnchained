import type { ScreenerRow } from "./dashboard";
import { subnetProjectLinks } from "./lib/subnet-project-links";
import styles from "./subnet-navigation.module.css";

export function SubnetNavigation({ subnet, netuid }: { subnet?: ScreenerRow; netuid: number }) {
  const links = subnet?.netuid === netuid ? subnetProjectLinks(subnet) : [];
  return (
    <div className={styles.toolbar}>
      {links.length > 0 && (
        <nav className={styles.projects} aria-label="Subnet project links" key={netuid}>
          {links.map(({ label, href }) => (
            <a key={label} className={label === "Website" ? styles.website : undefined}
              href={href} target="_blank" rel="noopener noreferrer" title={href}>
              {label === "Website" && (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="12" cy="12" r="10" />
                  <ellipse cx="12" cy="12" rx="4" ry="10" />
                  <path d="M2 12h20" />
                </svg>
              )}
              {label} ↗
            </a>
          ))}
        </nav>
      )}
      <nav className="subnet-research-nav" aria-label="Subnet sections">
        <a href="#subnet-price-chart">Chart</a>
        <a href="#subnet-market-snapshot">Market snapshot ↓</a>
        <a href="#subnet-owner-activity">Owner activity ↓</a>
        <a href="#subnet-recent-news">Recent news ↓</a>
        <a className="subnet-flow-link" href={`https://taoflows.app/flows?subnets=${netuid}`} target="_blank" rel="noopener noreferrer"
          aria-label={`View SN${netuid} buys and sells on TaoFlows (opens in a new tab)`}>TaoFlows ↗</a>
      </nav>
    </div>
  );
}
