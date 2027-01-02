import { readFileSync } from "node:fs";
import { test as base, expect, type Page } from "@playwright/test";
import { keys, stamp, markets, candidates, validators, pagination, baskets, history, chart, cachedWallets } from "./contracts.mjs";

const test = base.extend<{ contracts: { failed: Set<string>; calls: string[] } }>({
  contracts: [async ({ page }, use) => {
    const failed = new Set<string>(), calls: string[] = [], unexpected: string[] = [], errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://127.0.0.1:4310") return route.abort(); // No third-party browser traffic or credentials.
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const path = url.pathname; calls.push(path);
      if (failed.has(path)) return route.fulfill({ status: 503, json: { error: "Smoke provider unavailable" } });
      if (path === "/api/backend/v1/screener" || path === "/api/market-status" || /^\/api\/subnets\/\d+\/news$/.test(path)) return route.continue();
      let value: unknown;
      if (path === "/api/gamma/activity") {
        const rows=Array.from({length:12},(_,i)=>({id:i+1,minted:12000-i*1000,spent:100*i,wallets:1,emission:0}));
        const period={rows,start:"2026-12-13",end:"2026-12-19",minted:78000,spent:6600,wallets:12,events:32,emission:0};
        value={time:Date.now(),block:9769500,week:period,previous:period,today:{...period,minted:4500},open:1234,names:{1:"A very long subnet name",12:"Other"},delayed:false};
      } else if (path === "/api/tao-burn") {
        value = {time:Date.now(),block:9769336,hash:"fixture",mode:"Burn",rate:18,usd:150,total:4678.045301905,
          supply:11848920.013362602,ceiling:20995321.954698095,remaining:9146401.941335493,latest:0.159080302,
          days:[{date:Date.now(),value:302.92}],daily:{burn:1039,minted:3600},
          detail:{total:0.138345,other:0.020735302,items:[{id:64,name:"Chutes",tax:0.1,reserve:2000},{id:4,name:"Targon",tax:0.038345,reserve:850}]}};
      } else if (path === "/api/subnet-shorts") {
        value = {asOf:Date.now(),block:9736263,longs:[{netuid:78,count:1,buying:1,borrowed:12,locked:100}],wallets:1,groups:[{netuid:78,count:1,alpha:10,proceeds:22,collateral:60}]};
      } else if (path === "/api/market-signals") value = {buying:{buy:url.searchParams.get("period")==="1h"?300:600,sell:400,asOf:new Date().toISOString(),count:markets.length,netuids:markets.map(row=>row.netuid).sort((a,b)=>a-b),methodVersion:3,scope:"all-non-root"},sectors:[{id:"compute",name:"Compute & Cloud"}],tags:[{netuid:51,sectors:["compute"]},{netuid:64,sectors:["compute"]}]};
      else if (path === "/api/tao-price") value = { usd: 250, updatedAt: Math.floor(Date.now() / 1000), source: "ci-contract-fixture" };
      else if (path === "/api/wallet-activity") {
        const transfer = url.searchParams.get("kind") === "transfers", older = url.searchParams.get("page") === "2";
        const tradeKind = url.searchParams.get("kind");
        if (tradeKind === "swaps" || tradeKind === "trades") return route.fulfill({ json: { rows: [{ id: "swap-fixture", extrinsic:"9000000-0001", timestamp:stamp, action:"Subnet swap", success:null, amount:null, from:null, to:null, swap: {fromToken:"SN51",toToken:"SN64",fromAmount:"12500000000",toAmount:"8000000000",taoValue:"6000000000"} }],nextPage:null,fetchedAt:stamp,source:"CI indexed swaps" } });
        value = { rows: [{ id: older ? "8999999-0001" : "9000000-0001", extrinsic: older ? "8999999-0001" : "9000000-0001", timestamp: stamp, action: transfer ? (older ? "Sent TAO" : "Received TAO") : "SubtensorModule.add_stake", success: transfer ? null : true, amount: transfer ? "6000000000" : null, from: transfer ? keys[1] : null, to: transfer ? keys[0] : null }], nextPage: older ? null : 2, fetchedAt: stamp, source: "CI indexed history" };
        if (transfer) (value as { rows: unknown[] }).rows.push({ id: "dust-transfer", amount: "50000", action: "Dust transfer" });
      }
      else if (path === "/api/tao-history") value = { data: [] };
      else if (/^\/api\/backend\/v1\/subnets\/\d+\/candles$/.test(path)) value = {...chart(url.searchParams.get("interval") || "1d"),method:"boundary"};
      else if (path === "/api/subnet-chart") value = chart(url.searchParams.get("interval") || "1d");
      else if (path === "/api/tao-chart") value = { ...chart(url.searchParams.get("interval") || "1d"), data: chart(url.searchParams.get("interval") || "1d").data.map(([time]) => ({ time, open: "250", high: "250", low: "250", close: "250" })) };
      else if (path === "/api/subnets/owner-sales") value = { netuid: Number(url.searchParams.get("netuid")), address: keys[0], asOf: stamp, ownerCheckedAt: stamp, complete: true, sales:[{id:"owner-sale",extrinsic:"9000000-0001",timestamp:stamp,swap:{fromToken:`SN${url.searchParams.get("netuid")}`,toToken:"TAO",fromAmount:"12500000000",toAmount:"6000000000",taoValue:"6000000000"}}], day: { alpha: "12500000000", tao: "6000000000", trades: 1, bought: { alpha: "25000000000", tao: "12000000000", trades: 2 }, netAlpha: "12500000000" }, week: { alpha: "25000000000", tao: "12000000000", trades: 2, bought: { alpha: "10000000000", tao: "5000000000", trades: 1 }, netAlpha: "-15000000000" } };
      else if (path === "/api/subnets/owners") value = { checkedAt: stamp, block: 9000000, owners: Object.fromEntries(Array.from({length:128},(_,i)=>[i+1,keys[0]])) };
      else if (path === "/api/validators") value = { data: validators, pagination, directoryTotal: 2 };
      else if (path === "/api/validators/recommendations") value = { netuid: 51, candidates, collectedAt: stamp, preparedAt: stamp, coverage: { permitHolders: 2, yieldRows: 2, directoryEntries: 2 } };
      else if (path === "/api/validators/yield-checks") value = { netuid: 51, state: "ready", result: { methodVersion: 4, checkedAt: stamp, rows: candidates.map(row => ({ hotkey: row.hotkey, providerBlock: row.yieldBlock, providerTimestamp: stamp, seven: { status: "consistent", chainApy: .3, chainApr: .26 }, thirty: { status: "consistent", chainApy: .3, chainApr: .26 } })) } };
      else if (path === "/api/validators/root") value = { data: baskets, hiddenChildren: 0, collectedAt: stamp };
      else if (path === "/api/validators/root/history") value = { data: history(url.searchParams.get("hotkey") === keys[1] ? 1 : 0) };
      else if (path === "/api/validators/root/recommendations") value = { matches: keys.map((hotkey, index) => ({ hotkey, name: `Smoke Validator ${index + 1}`, take: .09, totalReturn: .03, drawdown: -.0314 - index * .001, volatility: .001, concentration: 1, quoteGap: 0, topFive: 1, snapshot: stamp, identityTimestamp: stamp, operatingTimestamp: stamp, start: history()[60].day, end: history()[90].day })), excluded: [], reviewed: ["Smoke Validator 1", "Smoke Validator 2"], totalBaskets: 2, historyCandidates: 2, hiddenChildren: 0, historyEnd: history()[90].day, preparedAt: stamp };
      else { unexpected.push(`${route.request().method()} ${path}`); return route.fulfill({ status: 501, json: { error: "Unmocked smoke contract" } }); }
      if(path==="/api/subnets/owner-sales")Object.assign(value as object,{subnetBurns:{asOf:stamp,historyStart:new Date(Date.parse(stamp)-31*86400000).toISOString(),minimumAlpha:"100",day:{alpha:"507563600742",burns:2,complete:true},week:{alpha:"11404297663360",burns:20,complete:true},month:{alpha:"16704039876811",burns:43,complete:true}}});
      if(path==="/api/subnets/owner-sales")Object.assign(value as object,{month:{alpha:"100000000000",tao:"50000000000",trades:5,bought:{alpha:"500000000000",tao:"100000000000",trades:6},netAlpha:"400000000000"},burns:{asOf:stamp,historyStart:new Date(Date.parse(stamp)-4*86400000).toISOString(),minimumAlpha:"100",day:{alpha:"200000000000",burns:1,complete:true},week:{alpha:"300000000000",burns:2,complete:false},month:{alpha:"300000000000",burns:2,complete:false}}});
      return route.fulfill({ json: value });
    });
    await use({ failed, calls });
    expect(unexpected, "Unexpected internal APIs must be explicitly covered, not silently stubbed").toEqual([]);
    expect(errors, "Uncaught browser errors").toEqual([]);
  }, { auto: true }],
});

test("a reset subnet counter does not hide complete finalized network turnover", async ({ page }) => {
  await page.route("**/api/tao-history", route => route.fulfill({json:{data:[{time:Date.parse(stamp)/1000-3630,usd:250},{time:Date.parse(stamp)/1000-30,usd:250}]}}));
  await page.route("**/api/backend/v1/screener", route => route.fulfill({ json: {
    data: markets.map(row => ({ ...row, time: new Date().toISOString(), volume_24h_tao: row.netuid === 78 ? "-201640.896099794" : "10", name: row.netuid === 78 ? "Unknown" : row.name, price_tao: row.netuid === 78 ? "2" : row.price_tao })),
    cached_at: new Date().toISOString(),
  } }));
  await page.goto("/");
  const tile = page.getByRole("button", { name: "About 24h volume", exact: true }).locator("..");
  await expect(tile).toContainText(`Buys + sells · ${markets.length} subnets · 24 hours`);
  await expect(tile.locator("strong")).toHaveText("$250,000");
  const mover = page.getByRole("button", { name: "About Top mover", exact: true }).locator("..");
  await expect(mover.locator("strong")).toHaveText("SN78");
  const row = page.locator(".screener tbody tr").filter({ hasText: "SN78" });
  await expect(row.locator("td").nth(11)).toHaveText("—");
  await noOverflow(page);
});
const search = (page: Page) => page.getByRole("searchbox", { name: "Search subnets by name or subnet number" });

test('Rewind follows the Gamma evidence, hides show answers and loads the archive', async ({ page }) => {
  await page.goto('/subnet-news/timeline');
  const main = page.locator('main.rewind26');
  await expect(page.getByRole('link', {name: 'Timeline →'})).toHaveAttribute('aria-current', 'page');
  await expect(main.locator('.month')).toHaveCount(12);
  await main.locator('.route select').selectOption('gamma');
  await main.getByRole('button', { name: /First mint/ }).click();
  await expect(main.locator('a[href$="9477009-11"]')).toBeVisible();
  await main.getByRole('button', { name: /What happened next/ }).click();
  await expect(main.locator('a[href$="9477012-24"]')).toBeVisible();
  await main.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(main.locator('.fact')).toHaveCount(0);
  await main.getByRole('button', { name: /Reveal answer/ }).click();
  await expect(main.locator('.fact')).toContainText('0.417339334');
  await main.getByRole('button', { name: 'Movers', exact: true }).click();
  await expect(main.locator('.mover')).toHaveCount(6);
  await noOverflow(page);
  await main.getByRole('button', { name: 'Archive', exact: true }).click();
  await main.getByRole('searchbox').fill('Gamma');
  await expect(main.locator('.matches a').first()).toBeVisible();
  await noOverflow(page);
});

test('news archive search keeps filters in the URL, finds history and handles empty results', async ({ page }) => {
  await page.goto('/subnet-news/search');
  await page.getByRole('searchbox', { name: 'Keywords', exact: true }).fill('Vanta');
  await page.getByRole('combobox', { name: 'Subnet', exact: true }).selectOption('8');
  await page.getByRole('button', { name: 'Search archive' }).click();
  await expect(page).toHaveURL(/q=Vanta/);
  await expect(page.locator('article').first()).toContainText('SN8');
  await noOverflow(page);
  await page.getByRole('searchbox', { name: 'Keywords', exact: true }).fill('nonexistentuniquesearchphrase');
  await page.getByRole('button', { name: 'Search archive' }).click();
  await expect(page.getByRole('heading', { name: '0 matching stories' })).toBeVisible();
  await expect(page.getByText('No stories match these filters.', { exact: false })).toBeVisible();
});

test('recovery calculator keeps denominator math, invalid states and mobile controls clear', async ({ page }) => {
  await page.goto('/subnet-news/recovery-math');
  await expect(page.getByRole('heading', { name: 'A 50% drop needs a 100% comeback.' })).toBeVisible();
  await page.getByRole('button', { name: '75% decline', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('+300%');
  await page.getByRole('spinbutton', { name: 'Lower price', exact: true }).fill('0');
  await expect(page.getByRole('status')).toContainText('No finite gain');
  await page.getByRole('spinbutton', { name: 'Reference price', exact: true }).fill('');
  await expect(page.getByRole('status')).toContainText('Enter a positive reference price');
  await page.getByRole('button', { name: 'Reset example', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('+100%');
  await noOverflow(page);
});

test('split comparison preserves reviewed provenance, swaps choices and handles same subnet on mobile', async ({ page }) => {
  await page.goto('/subnet-news/split-compare');
  await expect(page.getByRole('heading', { name: 'Where do the emissions go?' })).toBeVisible();
  const a = page.getByRole('combobox', { name: 'Subnet A', exact: true });
  const b = page.getByRole('combobox', { name: 'Subnet B', exact: true });
  await expect(a).toHaveValue('92'); await expect(b).toHaveValue('118');
  await page.getByRole('button', { name: 'Swap A / B' }).click();
  await expect(a).toHaveValue('118'); await expect(b).toHaveValue('92');
  await b.selectOption('118');
  await expect(page.getByRole('status')).toContainText('Same subnet selected');
  await expect(page.locator('tbody tr').first()).toContainText('0.00 pp');
  await expect(page.getByText('Reviewed snapshot, not a live feed', { exact: true })).toBeVisible();
  await noOverflow(page);
});

test('TAO seasonality filters full months and reveals underlying years without mobile overflow', async ({ page }) => {
  await page.goto('/subnet-news/seasonality');
  await expect(page.getByRole('heading', { name: 'Does the month matter?' })).toBeVisible();
  const from = page.getByRole('combobox', { name: 'From year', exact: true });
  const through = page.getByRole('combobox', { name: 'Through year', exact: true });
  const latest = await through.inputValue();
  await from.selectOption(latest);
  await expect(page.getByRole('status')).toContainText(`${latest}–${latest}`);
  await page.getByRole('button', { name: 'Reset range', exact: true }).click();
  const november = page.locator('summary').filter({ hasText: 'November' });
  await november.click();
  await expect(november.locator('..')).toContainText('2023');
  await noOverflow(page);
  await expect(page.getByRole('navigation', { name: 'Subnet news tools' }).getByRole('link', { name: 'Seasonality', exact: false })).toHaveCount(0);
});
test('cached server snapshots hydrate safely after freshness expires',async({page})=>{
 await page.clock.install({time:new Date(Date.now()+20*60_000)});
 await page.goto('/');
 await expect(search(page)).toBeVisible();
 await expect(page.locator('.screener tbody tr').first()).toContainText('Delayed');
});
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
}

test("market search, clear and chart navigation retain useful chart controls", async ({ page, isMobile }) => {
  await page.goto("/");
  await search(page).fill("SN51");
  await expect(page.locator(".screener tbody tr")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Smoke Lium SN51", exact: true })).toBeVisible();
  await search(page).fill("no-subnet-has-this-name");
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(page.locator(".screener tbody tr")).toHaveCount(markets.length);
  await search(page).fill("SN51");
  await page.getByRole("link", { name: "Smoke Lium SN51", exact: true }).click();
  await expect(page).toHaveURL(/\/charts\/51/);
  const projects = page.getByRole("navigation", { name: "Subnet project links" });
  const firstLink = projects.getByRole("link").first();
  await expect(firstLink).toHaveAccessibleName("Website ↗");
  await expect(firstLink).toBeInViewport({ ratio: 0.95 });
  await expect(firstLink).toHaveAttribute("href", "https://lium.example/");
  await expect(firstLink).toHaveAttribute("target", "_blank");
  await expect(firstLink).toHaveAttribute("rel", "noopener noreferrer");
  await expect(projects.getByRole("link", { name: "GitHub ↗" })).toHaveAttribute("href", "https://github.com/example/lium");
  await expect(projects.getByRole("link", { name: "Discord ↗" })).toHaveAttribute("href", "https://discord.gg/example");
  await expect(projects.getByRole("link", { name: "Docs ↗" })).toHaveAttribute("href", "https://docs.lium.example/");
  await expect(projects.getByRole("link", { name: "X ↗" })).toHaveAttribute("href", "https://x.com/test_lium");
  const sections = page.getByRole("navigation", { name: "Subnet sections" });
  const websiteBox = (await firstLink.boundingBox())!;
  const chartBox = (await sections.getByRole("link", { name: "Chart", exact: true }).boundingBox())!;
  if (isMobile) expect(websiteBox.y + websiteBox.height).toBeLessThanOrEqual(chartBox.y);
  else expect(Math.abs(websiteBox.y - chartBox.y)).toBeLessThan(3);
  await expect(sections.getByRole("link", { name: /TaoFlows/ })).toHaveAttribute("href", "https://taoflows.app/flows?subnets=51");
  await expect(page.locator(".chart-plot canvas").first()).toBeVisible();
  await expect(page.locator(".chart-empty")).toHaveCount(0);
  await expect(page.locator(".trading-chart-host")).toHaveAttribute("aria-label", /[1-9]\d* sampled intervals/);
  if (isMobile) {
    const toolbar = page.getByRole("group", { name: "Quick chart controls", exact: true });
    await expect(toolbar.getByRole("combobox")).toHaveValue("1d");
    await expect(page.getByRole("button", { name: "Chart settings", exact: true })).toHaveAttribute("aria-expanded", "false");
    expect((await page.locator(".chart-plot").boundingBox())!.y).toBeLessThan(500);
    await toolbar.getByRole("combobox").selectOption("1w");
    await toolbar.getByRole("button", { name: "TAO", exact: true }).click();
    await expect(toolbar.getByRole("button", { name: "TAO", exact: true })).toHaveAttribute("aria-pressed", "true");
  } else {
    await page.getByRole("button", { name: "Weekly candles", exact: true }).click();
    await page.getByRole("group", { name: "Chart currency", exact: true }).getByRole("button", { name: "TAO", exact: true }).click();
  }
  await expect(page.locator(".chart-plot-context")).toContainText("TAO");
  const jump=page.getByRole("link",{name:"Market snapshot ↓",exact:true});
  await expect(jump).toHaveAttribute("href","#subnet-market-snapshot");await jump.click();
  const snapshot=page.getByRole("region",{name:"Subnet market information",exact:true});
  await expect(snapshot.getByRole("heading",{name:"Market snapshot",exact:true})).toBeInViewport();
  expect((await snapshot.boundingBox())!.y).toBeGreaterThan(80);
  const ownerActivity = page.getByRole("region", { name: "Owner wallet alpha activity", exact: true });
  await expect(ownerActivity).toContainText("Net buying");
  await expect(ownerActivity).toContainText("+12.5");
  await ownerActivity.getByRole("group",{name:"Owner activity period",exact:true}).getByRole("button",{name:"7D",exact:true}).click();
  await expect(ownerActivity).toContainText("Net selling");
  await expect(ownerActivity).toContainText("−15");
  const newsJump=page.getByRole("link",{name:"Recent news ↓",exact:true});await expect(newsJump).toHaveAttribute("href","#subnet-recent-news");await newsJump.click();
  const news=page.getByRole("region",{name:"Recent news & history",exact:true});await expect(news.getByRole("heading",{name:"Recent news & history",exact:true})).toBeInViewport();expect((await news.boundingBox())!.y).toBeGreaterThan(80);
  await noOverflow(page);
});

test("extreme yield disclosure keeps uncapped data and does not navigate the table row", async ({ page, isMobile }) => {
  await page.goto("/"); await search(page).fill("SN103");
  if (isMobile) await page.getByRole("link", { name: "Smoke Subnet 103 SN103", exact: true }).click();
  const cell = isMobile ? page.getByRole("region",{name:"Subnet market information",exact:true}).locator("dl>div").filter({has:page.getByText("Staker APY · est.",{exact:true})}) : page.locator(".apy-cell");
  await expect(cell).toContainText("20,000%"); await expect(cell).toContainText("530% APR");
  await expect(cell).toContainText("Potentially unstable");
  await cell.locator("summary").click();
  await expect(cell.locator("details")).toHaveAttribute("open", "");
  await expect(cell).toContainText("not a specific validator");
  await expect(page).toHaveURL(isMobile ? /\/charts\/103/ : "/");
  await cell.locator("summary").press("Enter");
  await expect(cell.locator("details")).not.toHaveAttribute("open", "");
  await expect(page).toHaveURL(isMobile ? /\/charts\/103/ : "/"); await noOverflow(page);
});

test("subnet recommendations show net yield and fail closed when sources fail", async ({ page, contracts }) => {
  await page.goto("/validators");
  await page.getByRole("combobox", { name: "Choose your subnet", exact: true }).selectOption("51");
  await page.getByRole("button", { name: "Find my validator →", exact: true }).click();
  const finder = page.locator('[aria-labelledby="validator-finder-title"]');
  await expect(finder.getByRole("heading", { name: "Smoke Validator 2", exact: true })).toBeVisible();
  await expect(finder).toContainText("Past 30-day staking growth");
  await expect(finder).toContainText("100 alpha became about 102.18 alpha."); // Invert the net APY once; do not deduct take again.
  await expect(finder).toContainText("30% APY"); // Retained in the evidence details.
  contracts.failed.add("/api/validators/recommendations");
  await page.getByRole("button", { name: "Find my validator →", exact: true }).click();
  await expect(finder.getByRole("alert")).toContainText("We could not verify a current choice");
  await expect(finder.getByRole("heading", { name: "Smoke Validator 2", exact: true })).toHaveCount(0);
  await noOverflow(page);
});

test("finder shows three visible choices and discloses a shorter verified shortlist", async ({ page }) => {
  let count = 4;
  await page.route("**/api/validators/recommendations?*", route => {
    const current = new Date().toISOString();
    const options = Array.from({ length: count }, (_, index) => ({ ...candidates[0], hotkey: `${keys[0].slice(0, -1)}${index + 1}`, name: `Choice ${index + 1}`, yieldBasis: "nominator-net", take: index * .01, timestamps: Array(4).fill(current) }));
    return route.fulfill({ json: { netuid: 2, candidates: options, collectedAt: current, coverage: { permitHolders: count, yieldRows: count, directoryEntries: count } } });
  });
  await page.goto("/validators");
  await page.getByRole("combobox", { name: "Choose your subnet", exact: true }).selectOption("2");
  const submit = page.getByRole("button", { name: "Find my validator →", exact: true });
  await submit.click();
  const finder = page.locator('[aria-labelledby="validator-finder-title"]');
  const options = finder.getByRole("article", { name: /Validator option/ });
  await expect(options).toHaveCount(3);
  for (let index = 0; index < 3; index++) {
    await expect(options.nth(index)).toBeVisible();
    await expect(options.nth(index).getByRole("link", { name: "View validator →", exact: true })).toBeVisible();
    await expect(options.nth(index).getByRole("button", { name: "Copy staking hotkey", exact: true })).toBeVisible();
    await expect(options.nth(index)).toContainText("Yield measured:");
  }
  await expect(finder).toContainText("Three validator options");
  await noOverflow(page);
  count = 2;
  await submit.click();
  await expect(options).toHaveCount(2);
  await expect(finder).toContainText("Only 2 options meet the evidence requirements; three could not be verified.");
  await noOverflow(page);
});

test("hourly yield and fresh activity produce a dated choice; stale evidence explains the blocker", async ({ page }) => {
  let expired = false;
  await page.route("**/api/validators/recommendations?*", route => {
    const current = new Date().toISOString();
    const measured = new Date(Date.now() - (expired ? 121 : 67) * 60_000).toISOString();
    return route.fulfill({ json: { netuid: 2, candidates: candidates.map(row => ({ ...row, yieldBasis: "nominator-net", timestamps: [measured, current, current, current] })), collectedAt: current, preparedAt: current, coverage: { permitHolders: 2, yieldRows: 2, directoryEntries: 2 } } });
  });
  await page.goto("/validators");
  await page.getByRole("combobox", { name: "Choose your subnet", exact: true }).selectOption("2");
  const submit = page.getByRole("button", { name: "Find my validator →", exact: true });
  await submit.click();
  const finder = page.locator('[aria-labelledby="validator-finder-title"]');
  await expect(finder.getByRole("heading", { name: "Smoke Validator 2", exact: true })).toBeVisible();
  await expect(finder).toContainText("Yield measured:");
  await expect(finder).toContainText("Not verified");
  await expect(finder).not.toContainText("100 alpha became");
  await expect(finder).toContainText("30% reported");
  await noOverflow(page);
  expired = true;
  await submit.click();
  await expect(finder.getByRole("heading", { name: "Not enough current evidence to rank", exact: true })).toBeVisible();
  await expect(finder).toContainText("Active validator paths were found");
  await expect(finder.getByText("Required snapshots missing, over two hours old or invalid", { exact: true }).first()).toBeVisible();
  await expect(finder.getByRole("button", { name: "Copy staking hotkey", exact: true })).toHaveCount(0);
  await noOverflow(page);
});

test("root capital and TWR views name their series and reuse loaded history", async ({ page, contracts }) => {
  await page.goto("/validators/root");
  const compare = page.locator('[aria-labelledby="root-compare-title"]');
  await compare.locator("select").nth(0).selectOption(keys[0]); await compare.locator("select").nth(1).selectOption(keys[1]);
  await compare.getByRole("button", { name: "Compare baskets", exact: true }).click();
  await expect(compare.getByRole("columnheader", { name: "Capital drawdown · NAV/share", exact: true })).toBeVisible();
  await expect(compare).toContainText("-3.14%");
  const reads = contracts.calls.filter(path => path === "/api/validators/root/history").length;
  await compare.getByRole("button", { name: "Total return · TWR", exact: true }).click();
  await expect(compare.getByRole("columnheader", { name: "Total-return drawdown · TWR", exact: true })).toBeVisible();
  await expect(compare).toContainText("A 0% TWR drawdown does not mean");
  expect(contracts.calls.filter(path => path === "/api/validators/root/history")).toHaveLength(reads);
  await page.getByRole("button", { name: "Find root recommendations", exact: true }).click();
  await expect(page.locator('[aria-labelledby="root-recommend-title"]')).toContainText("Capital drawdown · NAV/share (daily closes): -3.14%");
  await noOverflow(page);
});

test("saved wallets persist, remove individually and clear completely", async ({ page }) => {
  await page.addInitScript(({ wallets }) => {
    if (sessionStorage.getItem("smoke-seeded")) return;
    localStorage.setItem("shizzy:wallet-cache:v1", JSON.stringify({ wallets, savedAt: new Date().toISOString() }));
    sessionStorage.setItem("smoke-seeded", "true");
  }, { wallets: cachedWallets });
  await page.goto("/wallet-tracker");
  await expect(page.locator(".wallet-remove")).toHaveCount(2);
  await page.getByRole("button", { name: `View recent transactions for wallet ${keys[0]}`, exact: true }).click();
  const activity = page.getByRole("region", { name: "Selected wallet recent activity", exact: true });
  const transfers = activity.getByRole("region", { name: "TAO transfers", exact: true });
  const signed = activity.getByRole("region", { name: "Signed transactions", exact: true });
  await expect(activity.getByRole("region", {name:"Subnet swaps",exact:true})).toContainText("12.5 SN51 → 8 SN64");
  await expect(transfers).toContainText("Received TAO");
  await expect(transfers).toContainText("5 TAO or more");
  await expect(transfers).not.toContainText("Dust transfer");
  await expect(signed).toHaveCount(0);
  await activity.getByText("Advanced transactions",{exact:true}).click();
  await expect(signed).toContainText("SubtensorModule.add_stake");
  await transfers.getByRole("button", { name: "Older →", exact: true }).click();
  await expect(transfers).toContainText("Sent TAO");
  await expect(signed).toContainText("Page 1");
  await noOverflow(page);
  await page.getByRole("button", { name: "Close wallet activity", exact: true }).click();
  await page.locator(".wallet-remove").first().click();
  await expect(page.locator(".wallet-remove")).toHaveCount(1);
  await page.reload(); await expect(page.locator(".wallet-remove")).toHaveCount(1);
  await page.getByRole("button", { name: "Clear saved wallets & cache", exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem("shizzy:wallet-cache:v1"))).toBeNull();
  await page.reload(); await expect(page.locator(".wallet-remove")).toHaveCount(0); await noOverflow(page);
});

test("wallet activity throttle stays readable and can recover on retry", async ({ page }) => {
  await page.addInitScript(({ wallets }) => localStorage.setItem("shizzy:wallet-cache:v1", JSON.stringify({ wallets, savedAt: new Date().toISOString() })), { wallets: cachedWallets });
  let throttle = true;
  await page.route("**/api/wallet-activity?**", route => throttle ? route.fulfill({ status: 429, headers: { "Retry-After": "60" }, json: { error: "Too many data requests. Please wait 60 seconds and try again." } }) : route.fallback());
  await page.goto("/wallet-tracker");
  await page.getByRole("button", { name: `View recent transactions for wallet ${keys[0]}`, exact: true }).click();
  const activity = page.getByRole("region", { name: "Selected wallet recent activity", exact: true });
  const transfers = activity.getByRole("region", { name: "TAO transfers", exact: true });
  await expect(transfers).toContainText("Please wait 60 seconds");
  await noOverflow(page);
  throttle = false;
  await transfers.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(transfers).toContainText("Received TAO");
  await noOverflow(page);
});

test("archived unavailable evidence is not clickable and partner referrals remain intact", async ({ page }) => {
  await page.goto("/subnet-news/2026-08-11");
  await expect(page.locator(".news-source-unavailable")).toHaveCount(5);
  await expect(page.locator('a[href*="/api/backend/v1/subnets/"][href*="/prices"]')).toHaveCount(0);
  await noOverflow(page); await page.goto("/partners");
  await expect(page.locator('a[href="https://saygm.com/r/qm2gl6jx"]')).toBeVisible();
  await expect(page.locator('a[href="https://engy.ai/r/ShizzyUnchained"]')).toBeVisible();
  const btcc=page.locator('a[href="https://partner.btcc.com/us/c/SHIZZY/94759937"]');
  await expect(btcc).toContainText('SHIZZY');
  await expect(btcc).toHaveAttribute('rel',/sponsored/);
  const kraken=page.locator('#kraken');
  await expect(kraken).toHaveAttribute('href','https://invite.kraken.com/JDNW/bi12c5ws');
  await expect(kraken).toHaveAttribute('rel',/sponsored/);
  await expect(kraken).toContainText('random reward of up to $300');
  await expect(kraken).toContainText('$200 deposit and $200 in trades');
  await expect(kraken).toContainText('Eligibility, deadlines, and regional terms apply');
  await kraken.scrollIntoViewIfNeeded();
  await expect.poll(() => kraken.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.partner-note')).toContainText('commission or referral reward');
  const swarm = page.getByRole("article", { name: "Swarm Inner Circle" });
  await expect(swarm.getByRole("link")).toHaveCount(2);
  await expect(page.locator('a[href*="whop.com/"]')).toHaveCount(2);
  for (const [name, href] of [
    ["Monthly $69.99", "https://whop.com/checkout/plan_tdbMr6iww3bwi?a=lilacmatrix7d"],
    ["Yearly $670", "https://whop.com/checkout/plan_eLm8VcX0aVA9t?a=lilacmatrix7d"],
  ]) {
    const plan = swarm.getByRole("link", { name, exact: true });
    await expect(plan).toBeVisible();
    await expect(plan).toHaveAttribute("href", href);
    await expect(plan).toHaveAttribute("rel", /sponsored/);
  }
  await expect(swarm).toContainText("commission");
  await expect(swarm).not.toContainText(/early bird|\$49\b/i);
  const desktop = (page.viewportSize()?.width ?? 0) > 760;
  const portrait = swarm.locator(':scope > div[aria-hidden="true"]');
  await expect(portrait).toBeVisible({ visible: desktop });
  if (desktop) await expect(portrait).toHaveCSS("background-image", /swarm-early-bird\.webp/);
  const copyWidth = await swarm.getByRole("heading").evaluate(el => el.clientWidth / el.closest("article")!.clientWidth);
  expect(copyWidth).toBeGreaterThan(desktop ? 0.5 : 0.8);
  await expect(page.locator(".partner-banner")).toHaveCount(9); await noOverflow(page);
});

test("shared privacy footer opens readable notice and wallet controls remain reachable", async ({ page }) => {
  await page.goto("/partners");
  await page.getByRole("contentinfo", { name: "Privacy and contact" }).getByRole("link", { name: "Privacy & data", exact: true }).click();
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy & data", exact: true })).toBeVisible();
  await expect(page.locator("main")).toContainText("eligible for deletion after 24 hours");
  await expect(page.locator("main")).toContainText("do not issue a server-side deletion request");
  await noOverflow(page);
  await page.getByRole("navigation", { name: "Privacy topics" }).getByRole("link", { name: "On your device", exact: true }).click();
  await expect(page).toHaveURL("/privacy#storage");
  await page.getByRole("link", { name: "Wallet Tracker", exact: true }).click();
  await expect(page).toHaveURL("/wallet-tracker");
  await expect(page.getByRole("contentinfo", { name: "Privacy and contact" })).toBeVisible();
  await noOverflow(page);
});

test("sector discovery supports overlap, search, unknown slots and subnet navigation", async ({ page }) => {
  await page.goto("/sectors");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bittensor");
  await page.getByRole("button", { name: "Robotics & Physical AI 6", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "subnets found" })).toContainText("6 subnets found");
  await expect(page.getByRole("link", { name: "OpenRoboto", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Swarm", exact: true })).toBeVisible();
  await noOverflow(page);
  await page.getByRole("searchbox", { name: "Find a subnet", exact: true }).fill("SN80");
  const card=page.getByRole("article").filter({ hasText: "OpenRoboto" });
  await expect(card).toHaveCount(1);
  await card.getByRole("button", { name: "Computer Vision", exact: true }).click();
  await expect(card).toBeVisible();
  await page.getByRole("searchbox", { name: "Find a subnet", exact: true }).fill("no matching sector subnet");
  await expect(page.getByRole("heading", { name: "No matches in this view", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Show all subnets", exact: true }).click();
  await page.getByRole("searchbox", { name: "Find a subnet", exact: true }).fill("SN113");
  await expect(page.getByRole("article")).toContainText("Unknown");
  await expect(page.getByRole("article")).toContainText("Unclassified");
  await page.getByRole("searchbox", { name: "Find a subnet", exact: true }).fill("SN80");
  await page.getByRole("link", { name: "Chart & subnet details", exact: true }).click();
  await expect(page).toHaveURL("/charts/80");
});

 test("market signals show indexed buy volume, share period controls and filter sector deep links",async({page})=>{
 await page.goto("/");const signals=page.getByRole("region",{name:"Market signals",exact:true});await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();await expect(signals.getByRole("heading",{name:"Strongest",exact:true})).toBeVisible();await expect(signals.getByRole("heading",{name:"Weakest",exact:true})).toBeVisible();await expect(signals.getByText(/rising · .* falling.*against TAO/)).toBeVisible();await expect(signals.getByText("Average move against TAO · 24H",{exact:true})).toBeVisible();await expect(signals.getByRole("group",{name:"Market signal period",exact:true})).toHaveCount(0);const surgePeriod=signals.getByRole("group",{name:"Trading Surge period",exact:true});await expect(surgePeriod.getByRole("button",{name:"1H",exact:true})).toHaveAttribute("aria-pressed","true");await surgePeriod.getByRole("button",{name:"24H",exact:true}).click();await expect(surgePeriod.getByRole("button",{name:"24H",exact:true})).toHaveAttribute("aria-pressed","true");await expect(page.getByRole("button").filter({hasText:"Markets rising · USD"})).toBeVisible();await expect(page.getByRole("button").filter({hasText:"Weakest mover · USD"})).toBeVisible();await page.getByRole("group",{name:"Display currency",exact:true}).getByRole("button",{name:"TAO",exact:true}).click();await expect(page.getByRole("button").filter({hasText:"Markets rising · TAO"})).toBeVisible();await expect(page.getByRole("button").filter({hasText:"Weakest mover · TAO"})).toBeVisible();await expect(signals.getByText(/Average move against TAO/)).toBeVisible();await page.getByRole("group",{name:"Display currency",exact:true}).getByRole("button",{name:"USD",exact:true}).click();await signals.getByRole("group",{name:"Buyers and Sellers period",exact:true}).getByRole("button",{name:"1H",exact:true}).click();await expect(signals.getByText("43% buy volume",{exact:true})).toBeVisible();await signals.getByRole("group",{name:"Buyers and Sellers period",exact:true}).getByRole("button",{name:"24H",exact:true}).click();await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();await signals.getByRole("button",{name:"Buyers vs Sellers details",exact:true}).click();const detail=page.getByRole("dialog",{name:"Buyers vs Sellers",exact:true});await expect(detail.getByText(/not the number of traders/)).toBeVisible();await detail.getByRole("button",{name:"Close market signal details"}).click();for (const name of ["Sector Heat", "Trading Surge"]) {await signals.getByRole("button",{name:`${name} details`,exact:true}).click();const panel=page.getByRole("dialog",{name,exact:true});await expect(panel.getByRole("heading",{name,exact:true})).toBeVisible();if(name==="Sector Heat"){await expect(panel.getByRole("button",{name:"1H",exact:true})).toHaveCount(0);await expect(panel.getByRole("heading",{name:"All covered sectors · 24H",exact:true})).toBeVisible();}await panel.getByRole("button",{name:"Close market signal details"}).click();}await noOverflow(page);await page.goto("/sectors?sector=robotics");await expect(page.getByRole("heading",{name:"Robotics & Physical AI",exact:true})).toBeVisible();await expect(page.getByRole("status").filter({hasText:"subnets found"})).toContainText("6 subnets found");
 });

test("owner wallet opens subnet alpha sales instead of general wallet transfers",async({page,contracts})=>{await page.goto("/charts/51");await page.getByRole("button",{name:"View SN51 owner alpha sales",exact:true}).click();const dialog=page.getByRole("dialog",{name:"Owner alpha sales",exact:true});await expect(dialog.getByText("12.5 α sold",{exact:true})).toHaveCount(2);await expect(dialog.getByRole("link",{name:"View transaction",exact:false})).toBeVisible();await expect(dialog.getByText("TAO transfers",{exact:true})).toHaveCount(0);expect(contracts.calls.filter(p=>p==="/api/wallet-activity")).toHaveLength(0);await noOverflow(page);await dialog.getByRole("button",{name:"Close owner alpha sales",exact:true}).click();await expect(dialog).not.toBeVisible();});

test("latest news opens the full edition and retains the archive", async ({ page }) => {
  await page.goto("/subnet-news");
  await expect(page.getByText("Bittensor Daily News",{exact:true})).toBeVisible();
  const edition=page.getByRole("combobox",{name:"Choose news edition"});
  const dates=await edition.locator("option").evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value));
  expect(dates.length).toBeGreaterThan(70);
  const brief=JSON.parse(readFileSync(`content/subnet-news/${dates[0]}.json`,"utf8"));
  const developing=JSON.parse(readFileSync("content/developing-news.json","utf8"));
  const advance=developing.date > brief.date ? developing.story : undefined;
  const editionBody=page.locator(`[aria-label="News edition ${brief.date}"]`);
  const count=await editionBody.locator(".news-item").count();
  const items=[...brief.highlights,...brief.ecosystem,...brief.subnets.flatMap((subnet: {updates:unknown[]})=>subnet.updates)];
  const unique=[...new Map(items.map(item=>[JSON.stringify(item),item])).values()];
  expect(count).toBe(unique.length);
  await expect(page.locator(".news-item")).toHaveCount(count + (advance ? 1 : 0));
  await expect(page.locator("#developing")).toHaveCount(advance ? 1 : 0);
  if (advance) {
    await expect(page.locator("#developing time")).toHaveAttribute("datetime",developing.updatedAt);
    await expect(page.locator("#developing .news-sources a")).toHaveCount(advance.sources.length);
    await expect(page.getByText("Previous edition",{exact:true})).toBeVisible();
  }
  const headline=page.getByRole("heading",{level:1});
  await expect(headline).toBeVisible();
  const headlineBounds=await headline.boundingBox();
  expect(headlineBounds!.y).toBeLessThan(520);
  for(const item of advance ? [advance,...unique] : unique){
    const story=page.locator(".news-item").filter({has:page.getByRole("heading",{name:item.headline,exact:true})});
    const paragraphs = item.summary.split(/\r?\n\s*\r?\n/).map((p:string) => p.trim()).filter(Boolean);
    await expect(story.locator("p.story-copy")).toHaveText(paragraphs);
    if (item.technicalDetails) {
      const details = story.locator("details.news-details");
      await expect(details.locator("p")).toBeHidden();
      await details.locator("summary").click();
      await expect(details.locator("p")).toBeVisible();
      await expect(details.locator("p")).toHaveText(item.technicalDetails);
      await details.locator("summary").click();
    }
  }
  if (brief.storyOrder) {
    await expect(headline).toHaveText(advance?.headline ?? brief.storyOrder[0]);
    expect(await editionBody.locator(".news-item h1, .news-item h3").allTextContents()).toEqual(brief.storyOrder);
    expect(await page.locator(".news-item h1, .news-item h3").allTextContents()).toEqual(advance ? [advance.headline,...brief.storyOrder] : brief.storyOrder);
  }
  await expect(page.getByRole("region",{name:"Main story"}).getByRole("heading",{level:1})).toHaveCount(1);
  if (brief.date >= "2026-12-26") {
    const textLayout = await page.locator(".news-item").evaluateAll(articles => articles.every(article => {
      const paragraphs = Array.from(article.querySelectorAll("p.story-copy"));
      return paragraphs.length >= 2 && paragraphs.every((p, i) =>
        parseFloat(getComputedStyle(p).fontSize) >= 16 &&
        (i === 0 || p.getBoundingClientRect().top - paragraphs[i-1].getBoundingClientRect().bottom >= 8)
      );
    }));
    expect(textLayout, "Every story, including briefs, needs readable paragraphs and visible breaks").toBe(true);
  }
  await expect(page.getByRole("heading",{name:"The lead story",exact:true})).toHaveCount(0);
  await noOverflow(page);
  await page.goto(`/subnet-news/${dates[0]}`);
  await expect(page.locator("#developing")).toHaveCount(0);
  await expect(page.locator(".news-item")).toHaveCount(count);
  if (brief.storyOrder) await expect(page.getByRole("heading",{level:1})).toHaveText(brief.storyOrder[0]);
  await page.getByRole("combobox",{name:"Choose news edition"}).selectOption(dates[1]);
  await expect(page).toHaveURL(new RegExp(`/subnet-news/${dates[1]}$`));
  await expect(page.getByText("From the archive",{exact:true})).toBeVisible();
  await noOverflow(page);
});

test("canceled Carbon stream stays out of upcoming, recent videos and replays", async ({ page }) => {
  await page.goto("/video");
  const upcoming=page.getByRole("region",{name:"Upcoming livestreams",exact:true});
  await expect(upcoming.getByRole("button",{name:/Engineer the Real World/})).toHaveCount(0);
  await expect(page.getByRole("region",{name:"Shizzy livestream announcement"})).toHaveCount(0);
  await expect(page.locator(".video-library").getByRole("button",{name:/Leadpoet’s Latest/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/Engineer the Real World/})).toHaveCount(0);
  await expect(page.locator(".video-library").getByRole("button",{name:/AI on Your Terms/})).toHaveCount(1);
  const replays=page.getByRole("region",{name:"Livestream replays",exact:true});
  await expect(replays.getByRole("button",{name:/Leadpoet’s Latest/})).toHaveCount(1);
  await expect(replays.getByRole("button",{name:/Engineer the Real World/})).toHaveCount(0);
  await expect(replays.getByRole("button",{name:/AI on Your Terms/})).toHaveCount(1);
  await expect(upcoming.getByRole("button",{name:/AI on Your Terms/})).toHaveCount(0);
  await expect(page.locator(".video-frame iframe")).toHaveAttribute("src",/kkAABx0rW7I/);
  await expect(page.locator(".video-caption")).toContainText("19:22 · Public video · December 31, 2026");
  await expect(page.locator(".video-library").getByRole("button",{name:/Bounce Over/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/Elon Musk Is Watching/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/Bittensor vs\. Anthropic/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/Why I’m TAO Only/})).toHaveCount(1);
  await expect(replays.getByRole("button",{name:/Are We Buying the Bottom/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/TAO’s Last Stand/})).toHaveCount(1);
  await replays.getByRole("button",{name:/Crypto Crash: More Pain/}).click();
  await expect(page.locator(".video-frame iframe")).toHaveAttribute("src",/Dr1coVZkXpo/);
  await expect(page.locator(".video-library").getByRole("button",{name:/Can TAO Hold/})).toHaveCount(1);
  await expect(page.locator(".video-library").getByRole("button",{name:/REAX Is Moving/})).toHaveCount(1);
  await replays.getByRole("button",{name:/Leadpoet’s Latest/}).click();
  await expect(page.locator(".video-frame iframe")).toHaveAttribute("src",/q2pGNLUvCm4/);
  await expect(replays.getByRole("button",{name:/Yanez/})).toHaveCount(2);
  await replays.getByRole("button",{name:/Next Chapter with Mog Machine/}).click();
  await expect(page.locator(".video-frame iframe")).toHaveAttribute("src",/XDiDAzoJRjU/);
  await replays.getByRole("button",{name:/AI That Remembers/}).click();
  await expect(page.locator(".video-frame iframe")).toHaveAttribute("src",/wzHca8OFDlk/);
  await expect(replays.getByRole("button",{name:/Gets Expressive/})).toHaveCount(1);
  await expect(upcoming.getByRole("button",{name:/Gets Expressive/})).toHaveCount(0);
  await expect(upcoming.getByRole("button",{name:/Yanez/})).toHaveCount(0);
  await expect(page.locator(".video-caption")).toContainText("Now playing");
  await expect(page.locator('.video-library a[href*="dGwR6XOE9tU"], .live-library a[href*="dGwR6XOE9tU"]')).toHaveCount(0);
  await noOverflow(page);
});

test("video archive keeps older uploads, member links and completed interviews searchable", async ({ page }) => {
  await page.goto("/video");
  const uploads = page.locator(".video-library");
  const replays = page.getByRole("region", { name: "Livestream replays", exact: true });
  for (const shelf of [uploads, replays]) {
    const ids = await shelf.locator("button img").evaluateAll(images =>
      images.map(img => decodeURIComponent(img.getAttribute("src") ?? "").match(/\/vi\/([\w-]{11})\//)?.[1])
    );
    expect(ids).not.toContain(undefined);
    expect(new Set(ids).size).toBe(ids.length);
  }
  const latest = await uploads.locator("button").filter({has: page.locator(".members-badge")}).first().locator("img").getAttribute("src");
  const memberId = decodeURIComponent(latest ?? "").match(/\/vi\/([\w-]{11})\//)?.[1];
  expect(memberId).toBeTruthy();
  await expect(page.locator(".membership-preview")).toHaveAttribute("href", "https://www.youtube.com/watch?v=" + memberId);
  const search = page.getByRole("searchbox", { name: /Find an episode/ });
  for (const [term, id] of [["12/30/26", "jwmjMZDTfUY"], ["12/1/26", "Slfdag0UzcI"], ["11/13/26", "gksV5Yb8gRI"], ["11/10/26", "Tm55CufIcCM"]]) {
    await search.fill(term);
    await uploads.getByRole("button", { name: /Members only/ }).click();
    await expect(page.locator(".member-video-link")).toHaveAttribute("href", "https://www.youtube.com/watch?v=" + id);
    await expect(page.locator(".video-frame iframe")).toHaveCount(0);
  }
  for (const [term, id, shelf] of [
    ["Will Everyone Get Their TAO Back?", "kkAABx0rW7I", uploads],
    ["Bittensor Confirms Attack", "z3qHsVtzCw4", uploads],
    ["Bounce Over", "k63l1HwS-nw", uploads],
    ["KubeTEE", "tMxTUG4sNGQ", replays], ["Crucible Labs", "PUXz-fWrV2I", replays],
    ["Attune SN58", "3i9F3_Ku8Fo", replays], ["Goodbye RESI", "sj4hnxnmQEM", replays],
    ["Emergency Live Bittensor", "c_u83dKJSbA", replays], ["Kensington", "Ks696rfT1jU", uploads],
    ["Quantum Resistance, Subnet Shorting", "h4xKIvMecHo", uploads],
  ] as const) {
    await search.fill(term);
    await shelf.getByRole("button").click();
    await expect(page.locator(".video-frame iframe")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/" + id + "?rel=0");
  }
  await noOverflow(page);
});

test("upcoming interviews show in date order and open the correct YouTube event", async ({ page }) => {
  await page.goto("/video");
  const upcoming = page.getByRole("region", { name: "Upcoming livestreams", exact: true });
  const cards = upcoming.getByRole("button");
  await expect(cards).toHaveText([/Autonomy SN44.*January 6, 2027 · 11:00 AM ET/, /REAX Labs.*January 7, 2027 · 12:00 PM ET/]);
  await expect(page.locator(".video-library, [aria-labelledby='livestream-replays']").getByRole("button", { name: /Autonomy SN44|REAX Labs/ })).toHaveCount(0);
  const search = page.getByRole("searchbox", { name: /Find an episode/ });
  for (const [term, subnet, id] of [["BotBench", "44", "7l30ZTBM74E"], ["Florian", "92", "Qn8GF71CcJY"]]) {
    await search.fill(term);
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("SN" + subnet);
    await cards.click();
    await expect(page.locator(".video-frame iframe")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/" + id + "?rel=0");
    await expect(page.getByRole("link", { name: "Set a reminder on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=" + id);
    await noOverflow(page);
  }
});

test("Balls supports search, paused dragging, legacy links and chart details", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/bubbles?currency=tao");
  await expect(page).toHaveURL(/\/market-visuals\?currency=tao$/);
  await expect(page.locator("#longs summary")).toContainText("12 τ");
  const shorts = page.getByRole("region",{name:"Subnet shorts",exact:true});
  await expect(shorts.locator("summary")).toContainText("Value owed1 τ");
  await expect(shorts.locator("summary")).toContainText("+21 τ");
  await expect(page.getByRole("heading",{level:1,name:"Market Visuals",exact:true})).toBeVisible();
  const map=page.getByRole("region",{name:"Interactive subnet ball map",exact:true});
  await expect(map.locator(".pool-pocket")).toHaveCount(4);
  await expect.poll(()=>map.locator(".bubble-field").evaluate(el=>{const r=el.getBoundingClientRect();if(window.innerWidth<=700){
    return r.height>=420 && r.right<=window.innerWidth && getComputedStyle(el).touchAction.includes("pan-y") &&
      getComputedStyle(el.querySelector(".pool-pockets")!).display==="none" &&
      r.height*el.clientWidth>=el.querySelectorAll(".market-bubble").length*2400;
  }
  return r.top>=0&&r.bottom<=window.innerHeight;})).toBe(true);
  await expect(map.locator(".market-bubble")).toHaveCount(markets.length);
  await expect(map.getByRole("button",{name:"Resume motion",exact:true})).toBeVisible();
  await map.getByRole("searchbox",{name:"Find a subnet",exact:true}).fill("SN51");
  await expect(map.locator(".search-dimmed")).toHaveCount(markets.length-1);
  const bubble=map.getByRole("button",{name:/^SN51 Smoke Lium,/});
  await bubble.scrollIntoViewIfNeeded();
  const before=await bubble.boundingBox();
  await expect(map.locator("canvas.ball-canvas")).toBeVisible();
  await page.mouse.move(before!.x+before!.width/2,before!.y+before!.height/2);
  await page.mouse.down();
  await page.mouse.move(before!.x+before!.width/2+65,before!.y+before!.height/2+40,{steps:12});
  await page.mouse.up();
  await expect.poll(()=>bubble.boundingBox()).not.toEqual(before);
  await expect(page.getByRole("complementary",{name:"SN51 details",exact:true})).toHaveCount(0);
  // Dragging can move the ball below the phone viewport on the scrollable map.
  await bubble.scrollIntoViewIfNeeded();
  const clicked=await bubble.boundingBox();
  if (await page.evaluate(()=>navigator.maxTouchPoints>0)) await page.touchscreen.tap(clicked!.x+clicked!.width/2,clicked!.y+clicked!.height/2);
  else await page.mouse.click(clicked!.x+clicked!.width/2,clicked!.y+clicked!.height/2);
  const details=page.getByRole("complementary",{name:"SN51 details",exact:true});
  await expect(details).toContainText("Smoke Lium");
  await expect(details.getByRole("button",{name:"Open subnet chart"})).toBeVisible();
  await page.getByRole("button",{name:"Close subnet details",exact:true}).click();
  await map.getByRole("button",{name:"Clear search",exact:true}).click();
  await map.getByRole("button",{name:"Reset layout",exact:true}).click();
  await expect(map.locator(".market-bubble")).toHaveCount(markets.length);
  await noOverflow(page);
  await bubble.press("Enter");
  await details.getByRole("button",{name:"Open subnet chart"}).click();
  await expect(page).toHaveURL(/\/charts\/51/);
});


test("full ball map frame profile", async ({ page }, testInfo) => {
  // Shared CI machines can stall animation frames. Bound each sample in wall
  // time too, so starvation produces a useful failed assertion, not a hung test.
  test.setTimeout(60000);
  const session=await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate",{rate:4});
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/market-visuals");
  await expect(page.locator(".bubble-field[data-ready=true] .market-bubble")).toHaveCount(128);
  const measure=()=>page.evaluate(()=>new Promise<{frames:number;meanMs:number;p95Ms:number;styleMutations:number}>(resolve=>{
    const intervals:number[]=[];let start=0,last=0,styleMutations=0,frameId=0,finished=false;
    const observer=new MutationObserver(rows=>{styleMutations+=rows.length;});
    observer.observe(document.querySelector(".bubble-field")!,{subtree:true,attributes:true,attributeFilter:["style"]});
    const finish=()=>{if(finished)return;finished=true;clearTimeout(deadline);cancelAnimationFrame(frameId);
      observer.disconnect();const sorted=[...intervals].sort((a,b)=>a-b);
      resolve({frames:intervals.length,meanMs:intervals.length?intervals.reduce((a,b)=>a+b,0)/intervals.length:0,p95Ms:sorted[Math.floor(sorted.length*.95)]??0,styleMutations});};
    const deadline=setTimeout(finish,5000);
    const frame=(now:number)=>{if(!start)start=now;if(last)intervals.push(now-last);last=now;
      if(now-start<3000){frameId=requestAnimationFrame(frame);return;}
      finish();};
    frameId=requestAnimationFrame(frame);
  }));
  const profile=await measure();
  console.log(`BALL_PROFILE ${testInfo.project.name} ${JSON.stringify(profile)}`);
  await testInfo.attach("ball-frame-profile",{body:JSON.stringify(profile,null,2),contentType:"application/json"});
  await session.send("Emulation.setCPUThrottlingRate",{rate:1});const native=await measure();
  console.log(`BALL_NATIVE ${testInfo.project.name} ${JSON.stringify(native)}`);
  await testInfo.attach("ball-native-frame-profile",{body:JSON.stringify(native,null,2),contentType:"application/json"});
  expect(profile.frames).toBeGreaterThan(0);
  expect(native.frames,"Native-rate sampling must receive animation frames").toBeGreaterThan(0);
  expect(profile.styleMutations,"Animation must not change every ball DOM style each frame").toBeLessThan(512);
});


test("trading card loads honestly and retains a timestamped snapshot during an outage",async({page})=>{
 await page.clock.install();
 let release:()=>void=()=>{};const first=new Promise<void>(resolve=>{release=resolve;});let calls=0,failed=false;
 await page.route("**/api/market-signals",async route=>{calls++;if(calls===1)await first;if(failed)return route.fulfill({json:{buying:null,sectors:[],tags:[]}});return route.fallback();});
 await page.goto("/");const signals=page.getByRole("region",{name:"Market signals",exact:true});
 await expect(signals.getByText("Loading trading data",{exact:false})).toBeVisible();
 await expect(signals.getByText("Trading data unavailable",{exact:true})).toHaveCount(0);
 release();await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();
 failed=true;await page.clock.fastForward(60000);
 await expect(signals.getByText(/Refresh delayed/)).toBeVisible();await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();
 failed=false;await page.clock.fastForward(15000);await expect(signals.getByText(/Refresh delayed/)).toHaveCount(0);
 failed=true;await page.clock.fastForward(16*60000);await expect(signals.getByText("delayed, not live",{exact:false})).toBeVisible();await page.clock.fastForward(345*60000);await expect(signals.getByText("Trading data unavailable",{exact:true})).toBeVisible();
 await expect(signals.getByText("60% buy volume",{exact:true})).toHaveCount(0);
 const response=await page.request.get("/api/market-signals?period=24h");expect((await response.json()).buying).toBeNull();expect(response.headers()["cache-control"]).toBe("no-store");
});


test("hourly trading refresh retries independently and never substitutes daily totals",async({page})=>{
 await page.clock.install();let release:()=>void=()=>{};const first=new Promise<void>(resolve=>{release=resolve;});let calls=0,failed=false;
 await page.route(url=>url.pathname==="/api/market-signals"&&url.searchParams.get("period")==="1h",async route=>{calls++;if(calls===1)await first;if(failed)return route.fulfill({status:503,json:{buying:null}});return route.fallback();});
 await page.goto("/");const signals=page.getByRole("region",{name:"Market signals",exact:true}),period=signals.getByRole("group",{name:"Buyers and Sellers period",exact:true});
 await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();await period.getByRole("button",{name:"1H",exact:true}).click();
 await expect(signals.getByText("Loading hourly trades",{exact:false})).toBeVisible();await expect(signals.getByText("60% buy volume",{exact:true})).toHaveCount(0);
 release();await expect(signals.getByText("43% buy volume",{exact:true})).toBeVisible();failed=true;await page.clock.fastForward(60000);
 await expect(signals.getByText(/Refresh delayed/)).toBeVisible();await expect(signals.getByText("43% buy volume",{exact:true})).toBeVisible();
 failed=false;await page.clock.fastForward(15000);await expect(signals.getByText(/Refresh delayed/)).toHaveCount(0);
 await period.getByRole("button",{name:"24H",exact:true}).click();await expect(signals.getByText("60% buy volume",{exact:true})).toBeVisible();
 await period.getByRole("button",{name:"1H",exact:true}).click();await expect(signals.getByText("43% buy volume",{exact:true})).toBeVisible();
 const previous=calls;await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));await expect.poll(()=>calls).toBeGreaterThan(previous);
 failed=true;await page.clock.fastForward(16*60000);await expect(signals.getByText("delayed, not live",{exact:false})).toBeVisible();await page.clock.fastForward(345*60000);await expect(signals.getByText("Trading data unavailable",{exact:true})).toBeVisible();await expect(signals.getByText("43% buy volume",{exact:true})).toHaveCount(0);
});

test("owner activity exposes a month and separates verified burns from trading",async({page})=>{
 await page.goto("/charts/51");const panel=page.getByRole("region",{name:"Owner wallet alpha activity",exact:true});await expect(panel.getByRole("heading",{name:"Owner wallet buys, sells & burns",exact:true})).toBeVisible();
 await panel.getByRole("group",{name:"Owner activity period",exact:true}).getByRole("button",{name:"30D",exact:true}).click();
 await expect(panel.getByText("Last 30 days",{exact:true})).toBeVisible();await expect(panel.getByText("300 α or more",{exact:true}).first()).toBeVisible();await expect(panel.getByText("+400 α",{exact:true}).first()).toBeVisible();await expect(panel).toContainText("partial history");await expect(panel).toContainText("Burns through");
 await noOverflow(page);
});

test("charts without project links keep section jumps and the TAO chart has neither", async ({ page }) => {
  await page.goto("/charts/52");
  await expect(page.getByRole("navigation", { name: "Subnet sections" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Subnet project links" })).toHaveCount(0);
  await page.goto("/charts/tao");
  await expect(page.getByRole("heading", { name: "Bittensor", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: /^Subnet (sections|project links)$/ })).toHaveCount(0);
});

test("subnet research stays compact and preserves advanced metrics without extra owner requests",async({page})=>{
 let ownerRequests=0;page.on("request",request=>{if(request.url().includes('/api/subnets/owner-sales?'))ownerRequests++;});
 await page.goto('/charts/51');
 const snapshot=page.getByRole('region',{name:'Subnet market information',exact:true});
 await expect(snapshot.getByText('FDV',{exact:true})).toBeVisible();
 await expect(snapshot.getByText('Dereg. payout',{exact:true})).toBeVisible();
 await expect(snapshot.getByText('Staked / outstanding alpha',{exact:true})).not.toBeVisible();
 await snapshot.getByText('More metrics & staking basis',{exact:true}).click();
 await expect(snapshot.getByText('Payout vs market price',{exact:true})).toBeVisible();
 await expect(snapshot.getByText('Staked / outstanding alpha',{exact:true})).toBeVisible();
 const owner=page.getByRole('region',{name:'Owner wallet alpha activity',exact:true});
 await expect(owner.getByText('Net buying',{exact:true})).toBeVisible();const before=ownerRequests;
 await owner.getByRole('button',{name:'30D',exact:true}).click();
 await expect(owner.getByText('+400 α',{exact:true}).first()).toBeVisible();expect(ownerRequests).toBe(before);
 await owner.getByText('Exact amounts, transactions & coverage',{exact:true}).click();
 await expect(owner.getByText(/Burns through/)).toBeVisible();
 await page.getByRole('link',{name:'Owner activity ↓',exact:true}).click();
 await expect(page.getByRole('region',{name:'Subnet owner research',exact:true})).toBeInViewport();
 await noOverflow(page);
});

test('compact subnet news keeps every loaded story and reveals older pages immediately',async({page})=>{
 const entry=(n:number)=>({id:`news-${n}`,date:'2026-10-24',kind:'news',name:'Lium',status:'verified',rating:3,headline:`Retained story ${n}`,summary:`Full preserved update ${n}`,sources:[]});
 await page.route('**/api/subnets/51/news?offset=*',route=>{const older=new URL(route.request().url()).searchParams.get('offset')!=='0';return route.fulfill({json:{entries:older?[entry(6)]:[1,2,3,4,5].map(entry),total:6,nextOffset:older?null:5,archiveThrough:'2026-10-24'}});});
 await page.goto('/charts/51');const news=page.getByRole('region',{name:'Recent news & history',exact:true});
 await expect(news.getByRole('heading',{name:'Retained story 3',exact:true})).toBeVisible();
 await expect(news.getByRole('heading',{name:'Retained story 4',exact:true})).toHaveCount(0);
 await news.getByRole('button',{name:'Show 2 more updates',exact:true}).click();
 await expect(news.getByRole('heading',{name:'Retained story 5',exact:true})).toBeVisible();
 await news.getByRole('button',{name:'Load older updates',exact:true}).click();
 await expect(news.getByRole('heading',{name:'Retained story 6',exact:true})).toBeVisible();
 await expect(news.getByRole('heading',{name:'Retained story 1',exact:true})).toBeVisible();await noOverflow(page);
});

test('owner holdings are dated, exact on expansion and hidden for a different current owner',async({page})=>{
 const holding={address:keys[0],registeredAt:1,alphaRaw:'685444757179017',lockedAlphaRaw:'655356695260173',unstakableAlphaRaw:'30088061918844',freeTaoRaw:'217058340',frozenTaoRaw:'0',rootTaoRaw:'273004165'};
 await page.route('**/api/subnets/owners',route=>route.fulfill({json:{checkedAt:new Date().toISOString(),block:9357545,owners:{51:keys[0]},holdings:{block:9357545,hash:'0xabc',asOf:stamp,source:'Finalized fixture',evidence:'/evidence/test.json',subnets:{51:holding}}}}));
 await page.goto('/charts/51');const panel=page.getByRole('region',{name:'Owner wallet holdings',exact:true});
 await expect(panel.getByText('685,444.76 α',{exact:true})).toBeVisible();await expect(panel.getByText('0.22 TAO',{exact:true})).toBeVisible();
 await panel.getByText('Exact balances & snapshot evidence',{exact:true}).click();await expect(panel).toContainText('685,444.757179017');await expect(panel).toContainText('Finalized block 9,357,545');await noOverflow(page);
 await page.route('**/api/subnets/owners',route=>route.fulfill({json:{checkedAt:new Date().toISOString(),block:9357546,owners:{51:keys[1]},holdings:{block:9357545,hash:'0xabc',asOf:stamp,source:'Finalized fixture',evidence:'/evidence/test.json',subnets:{51:holding}}}}));
 await page.reload();const updated=page.getByRole('region',{name:'Owner wallet holdings',exact:true});await expect(updated).toContainText('No daily holdings snapshot matches');await expect(updated.getByText('685,444.76 α',{exact:true})).toHaveCount(0);
});

test('all-wallet subnet burns switch periods without additional requests and retain owner scope',async({page,contracts})=>{
 await page.goto('/charts/8');const activity=page.getByRole('region',{name:'Owner wallet alpha activity',exact:true}),burns=activity.getByRole('region',{name:'Subnet burns · all wallets',exact:true});
 await expect(activity.getByText('Owner-wallet burns',{exact:true}).first()).toBeVisible();
 await expect(burns.getByText('507.56 α',{exact:true})).toBeVisible();const before=contracts.calls.filter(p=>p==='/api/subnets/owner-sales').length;
 await activity.getByRole('button',{name:'7D',exact:true}).click();await expect(burns.getByText('11,404.3 α',{exact:true})).toBeVisible();
 await activity.getByRole('button',{name:'30D',exact:true}).click();await expect(burns.getByText('16,704.04 α',{exact:true})).toBeVisible();await expect(burns).toContainText('43 qualifying burns');
 expect(contracts.calls.filter(p=>p==='/api/subnets/owner-sales').length).toBe(before);await expect(burns.getByRole('link',{name:'Burn history ↗',exact:true})).toHaveCount(0);await noOverflow(page);
});


test('snapshot metrics keep units and exact owner evidence while sharing the owner request',async({page,contracts})=>{
 const holding={address:keys[0],registeredAt:1,alphaRaw:'600000000000',lockedAlphaRaw:'25000000000',unstakableAlphaRaw:'575000000000',freeTaoRaw:'1000000000',frozenTaoRaw:'0',rootTaoRaw:'0',ownerEmissionPerDayRaw:'1296000000000',alphaOutEmissionRaw:'1000000000',ownerWeightRaw:'3320329489486196244'};
 await page.route('**/api/subnets/owners',route=>route.fulfill({json:{checkedAt:stamp,block:9000000,owners:{51:keys[0]},holdings:{block:9000000,hash:'0xabc',asOf:stamp,source:'Finalized fixture',evidence:'/evidence/test.json',subnets:{51:holding}},burns:{asOf:stamp,historyStart:new Date(Date.parse(stamp)-31*86400000).toISOString(),subnets:{51:{alphaRaw:'1234567890123',events:2,complete:true}}}}}));
 let requests=0;page.on('request',r=>{if(new URL(r.url()).pathname==='/api/subnets/owners')requests++;});
 await page.goto('/charts/51?currency=tao');
 const snapshot=page.getByRole('region',{name:'Subnet market information',exact:true});
 const fact=(label:string)=>snapshot.locator('dl>div').filter({has:page.getByText(label,{exact:true})});
 await expect(fact('FDV')).toContainText('τ2.1M');
 await expect(fact('Current alpha supply')).toContainText('110,000 α');
 await expect(fact('Owner / day · est.')).toContainText('1,296 α / day');
 await expect(fact('Owner / day · est.')).toContainText('τ129.6');
 await expect(fact('Verified burns · 30D')).toContainText('1,234.57 α');
 await expect(fact('Locked alpha')).toContainText('25 α');
 await expect(page.getByRole('region',{name:'Owner wallet holdings',exact:true})).toContainText('600 α');
 expect(requests).toBe(1);
 await snapshot.getByText('Sources, calculations & exact amounts',{exact:true}).click();
 await expect(snapshot).toContainText('1,234.567890123');
 await expect(snapshot.getByRole('link',{name:'Transactions & coverage ↗'})).toHaveCount(0);
 await snapshot.getByText('Sources, calculations & exact amounts',{exact:true}).click();
 if(test.info().project.name.startsWith('phone'))await page.setViewportSize({width:375,height:844});
 await page.getByRole('link',{name:'Market snapshot ↓',exact:true}).click();
 await expect.poll(async()=>Math.round((await snapshot.boundingBox())?.y??-1)).toBeGreaterThan(140);
 await page.screenshot({path:`../research-oct25/snapshot-viewport-${test.info().project.name}.png`});
 await noOverflow(page);
});


test("removed beginner guide returns to market without navigation links",async({page})=>{
 await page.goto('/start-here');
 await expect(page).toHaveURL(/\/$/);
 await expect(page.locator('a[href="/start-here"]')).toHaveCount(0);
});

test("owner activity rejects trades attributed to a different coldkey",async({page})=>{
 await page.route('**/api/subnets/owner-sales?**',route=>route.fulfill({json:{netuid:51,address:keys[1]}}));
 await page.goto('/charts/51');
 const activity=page.getByRole('region',{name:'Owner wallet alpha activity',exact:true});
 await expect(activity).toContainText('Owner activity temporarily unavailable');
 await expect(activity.getByText('Net buying',{exact:true})).toHaveCount(0);
 await expect(activity.getByRole('link',{name:'View wallet transfers & transactions ↗',exact:true})).toHaveAttribute('href',`https://taostats.io/account/${keys[0]}/transactions`);
});

test("TAO returns has its own news tab, sourced calendar and contained mobile scrolling",async({page})=>{
 await page.goto('/subnet-news');
 await expect(page.getByRole('link',{name:'TAO Returns →',exact:true})).toBeInViewport();
 await page.getByRole('link',{name:'TAO Returns →',exact:true}).click();
 await expect(page).toHaveURL(/\/subnet-news\/tao-returns$/);
 await expect(page.getByRole('heading',{name:'TAO monthly returns',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'TAO Returns →',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('link',{name:'Daily news',exact:true})).not.toHaveAttribute('aria-current','page');
 await expect(page.getByRole('table')).toContainText('2023');
 await expect(page.getByRole('table')).toContainText('YTD');
 await expect(page.getByRole('link',{name:'Compare TAO historical prices on CoinGlass ↗',exact:true})).toHaveAttribute('href','https://www.coinglass.com/currencies/TAO/historical-data');
 await expect(page.getByRole('main')).toContainText('not USD');
 await noOverflow(page);
 await page.screenshot({path:`../tao-returns-2026-11-01/returns-${test.info().project.name}.png`});
});

test("watchlist persists selected subnet slots and removes without a wallet",async({page})=>{
 await page.goto('/subnet-news/watchlist');
 await expect(page.getByText('Your watchlist is empty.',{exact:false})).toBeVisible();
 await page.getByRole('combobox',{name:'Choose subnet',exact:true}).selectOption('8');
 await page.getByRole('button',{name:'Add to watchlist',exact:true}).click();
 await expect(page.getByRole('article',{name:'SN8 watchlist card',exact:true})).toContainText('Vanta');
 await page.reload();
 await expect(page.getByRole('article',{name:'SN8 watchlist card',exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Choose subnet',exact:true}).selectOption('8');
 await page.getByRole('button',{name:'Add to watchlist',exact:true}).click();
 await expect(page.getByRole('article',{name:'SN8 watchlist card',exact:true})).toHaveCount(1);
 await noOverflow(page);
 await page.getByRole('button',{name:'Remove SN8',exact:true}).click();
 await page.reload();
 await expect(page.getByText('Your watchlist is empty.',{exact:false})).toBeVisible();
});



test("holding returns switch periods and exclude filtered missing observations",async({page})=>{
 await page.goto('/subnet-news/holding-periods');
 await expect(page.getByRole('heading',{name:'What did holding TAO actually return?',exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Holding period',exact:true}).selectOption('12');
 await expect(page.getByRole('table')).toContainText('Completed 12-month holding periods');
 await page.getByLabel('Ending from',{exact:true}).fill('2099-01');
 await expect(page.getByText('No complete holding periods match these filters.',{exact:true})).toBeVisible();
 await expect(page.getByRole('status')).toContainText('median —');
 await page.getByRole('button',{name:'Reset dates',exact:true}).click();
 await expect(page.getByRole('table').locator('tbody tr')).not.toHaveCount(0);
 await noOverflow(page);
});

test("split finder retains exact filters in URL and displays reviewed vectors",async({page})=>{
 const reviewed=JSON.parse(readFileSync(new URL('../../app/data/etao.json',import.meta.url),'utf8'));
 await page.goto('/subnet-news/split-finder');
 await expect(page.getByRole('heading',{name:`${Object.keys(reviewed.weights).length} matching subnets`,exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Allocation',exact:true}).selectOption('2');
 await page.getByLabel('Maximum %',{exact:true}).fill('0');
 await page.getByRole('button',{name:'Find splits',exact:true}).click();
 await expect(page).toHaveURL(/slot=2&min=0&max=0/);
 await expect(page.getByRole('table').locator('tbody tr')).not.toHaveCount(0);
 await expect(page.getByRole('main')).toContainText('not revenue, adoption or investment rankings');
 await noOverflow(page);
 await page.goto('/subnet-news/split-finder?q=unfindable-subnet-xyz');
 await expect(page.getByRole('heading',{name:'0 matching subnets',exact:true})).toBeVisible();
 await expect(page.getByRole('main')).toContainText('Missing values are not zero');
});

test("toolkit answers research questions and opens a working tool on mobile",async({page})=>{
 await page.goto('/subnet-news');
 await page.getByRole('link',{name:'Bittensor Toolkit →',exact:true}).click();
 await expect(page).toHaveURL(/\/subnet-news\/toolkit$/);
 await expect(page.getByRole('link',{name:'Bittensor Toolkit →',exact:true})).toHaveAttribute('aria-current','page');
 await expect(page.getByRole('link',{name:'Daily news',exact:true})).not.toHaveAttribute('aria-current','page');
 await expect(page.getByRole('main').getByRole('article')).toHaveCount(6);
 await expect(page.getByRole('main')).toContainText('Enabled status, service listings and actual usage are reported separately.');
 await page.getByRole('navigation',{name:'Toolkit categories'}).getByRole('link',{name:'Check what changed on chain ↓',exact:true}).click();
 await expect(page).toHaveURL(/#chain$/);
 await expect(page.getByRole('heading',{name:'Check what changed on chain',exact:true})).toBeInViewport();
 await noOverflow(page);
 await page.screenshot({path:`../brand-workday-2026-11-02/toolkit-${test.info().project.name}.png`,fullPage:true});
 await page.getByRole('main').getByRole('link',{name:'Gamma →',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Gamma tracker',level:1,exact:true})).toBeVisible();
});


test("eTAO shows burn and recycle allocations alongside reward recipients", async ({ page }) => {
  await page.goto("/subnet-news/etao");
  const allocationSnapshot = JSON.parse(readFileSync(new URL("../../app/data/etao.json", import.meta.url), "utf8"));
  const coverage = page.getByRole("region", { name: "Chain coverage" });
  const status = coverage.locator("summary");
  await expect(status).toContainText(`${Object.keys(allocationSnapshot.weights).length} subnets monitored`);
  await expect(status).toContainText("Checked every 15 minutes");
  await expect(status).toContainText("Last updated");
  await expect(status).toContainText("View verification details");
  await expect(coverage.locator("details")).not.toHaveAttribute("open");
  await expect(coverage.locator("a").first()).toBeHidden();
  await expect(page.getByRole("heading", { name: "Latest changes" })).toBeVisible();
  await expect(page.getByRole("article").first().locator("p")).toContainText(/More for|Less for|rounded/);
  await noOverflow(page);
  await status.click();
  await expect(coverage.getByRole("link", { name: "Transaction verification evidence" })).toHaveAttribute("href", allocationSnapshot.targetedReview.evidence);
  await noOverflow(page);
  for (const [name, review] of [
    ["Indexed review evidence", allocationSnapshot.indexedReview],
    ["Latest block-by-block evidence", allocationSnapshot.eventReview],
  ] as const) {
    const link = coverage.getByRole("link", { name });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", review.evidence);
    const evidence = await page.request.get(review.evidence);
    expect(evidence.ok()).toBeTruthy();
    expect(await evidence.json()).toMatchObject({ complete: true, toBlock: review.toBlock });
  }
  await status.press("Enter");
  await expect(coverage.locator("a").first()).toBeHidden();
  await page.getByRole("link", { name: "Find a subnet’s current split" }).click();
  await expect(page.getByLabel("Find a subnet", { exact: true })).toBeInViewport();
  const change = allocationSnapshot.changes.find((row: { after: string[] }) => BigInt(row.after[0]) > BigInt(0));
  expect(change, "Exercise a real reviewed nonzero burn allocation").toBeTruthy();
  const transaction = page.getByRole("article").filter({ has: page.getByRole("link", { name: new RegExp(`^Transaction ${change.block}-${change.extrinsic} `) }) });
  for (const label of ["Burn", "Recycle", "Owner", "Validators", "Miners"]) {
    await expect(transaction.getByRole("button", { name: `Explain ${label}`, exact: true })).toBeVisible();
  }
  const percent = `${(Number(change.after[0]) / 18446744073709551615 * 100).toFixed(2)}%`;
  await expect(transaction.locator("dl > div").filter({ has: page.getByRole("button", { name: "Explain Burn", exact: true }) })).toContainText(percent);
  const burnHelp = transaction.getByRole("button", { name: "Explain Burn", exact: true });
  await burnHelp.focus();
  await expect(page.getByRole("tooltip")).toContainText("Burned alpha still counts toward total issuance");
  await burnHelp.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  const recycleHelp = transaction.getByRole("button", { name: "Explain Recycle", exact: true });
  await recycleHelp.click();
  await expect(page.getByRole("tooltip")).toContainText("removed from outstanding alpha and total issuance");
  const tipBounds = await page.getByRole("tooltip").boundingBox();
  expect(tipBounds).toBeTruthy();
  expect(tipBounds!.x).toBeGreaterThanOrEqual(0);
  expect(tipBounds!.x + tipBounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await recycleHelp.press("Escape");
  await page.getByLabel("Find a subnet", { exact: true }).fill(`SN${change.netuid}`);
  const current = page.getByRole("article").filter({ has: page.getByRole("heading", { name: new RegExp(`^SN${change.netuid} .*${change.name}$`) }) }).last();
  await expect(current.locator("dl > div").filter({ has: page.getByRole("button", { name: "Explain Burn", exact: true }) })).toContainText(percent);
  await expect(page.getByRole("main")).not.toContainText("slots remain zero");
  await expect(page.getByRole("main")).toContainText("does not prove a specific amount has already been destroyed");
});


test("TAO burn tracker replaces the old page, switches units and filters pools",async({page})=>{
  await page.goto("/subnet-news/burns");
  await expect(page).toHaveURL(/\/subnet-news\/tao-burn$/);
  await expect(page.getByRole("link",{name:"TAO Burn →",exact:true})).toHaveAttribute("aria-current","page");
  await expect(page.getByRole("link",{name:"Burns →",exact:true})).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("4,678.0453");
  await expect(page.getByRole("main")).toContainText("1,039.00 τ");
  await page.getByRole("button",{name:"USD",exact:true}).click();
  await expect(page.getByRole("main")).toContainText("$155,850.00");
  await page.getByRole("searchbox",{name:"Search by subnet name or number"}).fill("sn64");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("Chutes");
  await noOverflow(page);
});

test("all heat map tiles show an unclipped SN and percentage at each period",async({page})=>{
  // Fixture has all three TAO returns but no seven-day USD price history.
  await page.goto("/market-visuals?currency=tao");
  const map=page.getByRole("region",{name:"Subnet heat map"});
  const tiles=map.locator("button[title]");
  await expect(tiles).toHaveCount(128);
  for(const p of ["1D","1H","1W"]){
    await map.getByRole("button",{name:p,exact:true}).click();
    await expect.poll(()=>tiles.evaluateAll(buttons=>buttons.filter(button=>{
      const box=button.getBoundingClientRect();
      const labels=[button.querySelector("strong"),button.querySelector("b")];
      return !/^SN\d+$/.test(labels[0]?.textContent||"") || !/%$/.test(labels[1]?.textContent||"") ||
        labels.some(label=>{
          const r=label!.getBoundingClientRect();
          return !r.width || !r.height || r.left<box.left || r.right>box.right || r.top<box.top || r.bottom>box.bottom;
        });
    }).length)).toBe(0);
  }
  await page.getByRole("button",{name:"USD",exact:true}).click();
  await expect(tiles.getByText("N/A",{exact:true})).toHaveCount(128);
  await noOverflow(page);
});

test("Gamma separates service status from activity and simplifies news navigation",async({page})=>{
 await page.goto('/subnet-news/gamma');
 const tracker=page.getByRole("region",{name:"Gamma tracker"});
 await expect(tracker.locator("li")).toHaveCount(10);
 await tracker.getByRole("button",{name:"Today",exact:true}).click();
 await expect(tracker).toContainText("$4,500.00");
 await tracker.getByRole("button",{name:"Last week",exact:true}).click();
 await expect(tracker).toContainText("$78,000.00");
 await tracker.getByRole("button",{name:"Used",exact:true}).click();
 await expect(tracker.locator("li").first()).toContainText("SN12");
 await tracker.getByRole("button",{name:"Show all 12 subnets"}).click();
 await expect(tracker.locator("li")).toHaveCount(12);
 await expect(tracker).toContainText("$1,234.00");
 await noOverflow(page);
 const nav=page.getByRole('navigation',{name:'Subnet news tools'});
 await expect(nav.getByRole('link')).toHaveCount(8);
 await expect(nav.getByRole('link',{name:'Timeline →',exact:true})).toHaveAttribute('href','/subnet-news/timeline');
 await expect(nav.getByRole('link',{name:'Gamma →',exact:true})).toHaveAttribute('aria-current','page');
 await expect(nav.getByRole('link',{name:/Watchlist|Recovery|Split|Seasonality|Holding/})).toHaveCount(0);
 const gamma=JSON.parse(readFileSync(new URL('../../app/data/gamma.json',import.meta.url),'utf8'));
 await expect(page.locator('main article')).toHaveCount(gamma.subnets.length);
 await page.getByRole('searchbox',{name:'Find a subnet'}).fill('engy');
 await expect(page.getByRole('region',{name:'Who accepts Gamma?'}).locator('details')).toHaveCount(1);
 await page.getByRole('searchbox',{name:'Find a subnet'}).fill('');
 await page.getByLabel('Service registered only',{exact:true}).check();
 await expect(page.getByRole('region',{name:'Who accepts Gamma?'}).locator('details')).toHaveCount(gamma.subnets.filter((s: {services: unknown[]})=>s.services.length>0).length);
 await page.getByLabel('Service registered only',{exact:true}).uncheck();
 await page.screenshot({path:`../gamma-redesign-${test.info().project.name}.png`,fullPage:true});
 await expect(page.locator('#sn80')).toContainText('Service registered');
 await expect(page.locator('#sn81')).toContainText('No registered service found');
 await expect(page.locator('#sn53')).toContainText('Mint/spend activity verified');
 await page.locator('#sn25 summary').filter({hasText:'Service identities'}).click();
 await expect(page.locator('#sn25 details').filter({hasText:'5CyQFykV'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Which subnet is buying another subnet’s service?',exact:true})).toBeVisible();
 await page.getByText('Daily accounting: alpha burned, wallets and comparison gaps',{exact:true}).click();
 await expect(page.getByRole('region',{name:'Daily Gamma usage'})).toContainText('Spending vs yesterday');
 await noOverflow(page);
});


test("trading scores never treat missing return history as a flat market", async ({ page }) => {
  await page.route('**/api/backend/v1/screener', route => route.fulfill({json:{data:markets.map(row => row.netuid === 51 ? {...row,price_10m_tao:null,price_1h_tao:null,price_24h_tao:null,time_1h:null,time_24h:null} : row)}}));
  await page.goto('/charts/51?currency=TAO');
  const signals=page.locator('.trading-signals');
  await expect(signals).toContainText('Incomplete price history');
  await expect(signals).toContainText('1d unavailable');
  await expect(signals).toContainText('Incomplete market history');
  await expect(signals).not.toContainText('Positive alignment');
  await expect(signals).not.toContainText('1d +0.00%');
  await noOverflow(page);
});

test("revenue distinguishes missing sales, estimates and buybacks with working filters",async({page})=>{
 await page.goto('/subnet-news/revenue');
 await expect(page.getByRole('heading',{name:'Bittensor revenue',exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Revenue →',exact:true})).toHaveAttribute('aria-current','page');
 await page.getByRole('searchbox',{name:'Find a subnet'}).fill('chutes');
 await expect(page.locator('tbody tr')).toHaveCount(1);
 await expect(page.locator('tbody')).toContainText('Not reported');
 await page.getByLabel('With company figures only').check();
 await expect(page.locator('tbody tr')).toHaveCount(0);
 await page.getByRole('searchbox',{name:'Find a subnet'}).fill('saygm');
 const revenue=JSON.parse(readFileSync(new URL('../../app/data/revenue.json',import.meta.url),'utf8'));
 const saygm=revenue.rows.find((row:{netuid:number})=>row.netuid===28);
 if (saygm.companyAnnualized === null) {
  await expect(page.locator('tbody tr')).toHaveCount(0);
  await page.getByLabel('With company figures only').uncheck();
  await expect(page.locator('tbody')).toContainText('Company not reporting');
  await expect(page.locator('tbody')).toContainText('Not reported');
  await expect(page.locator('tbody')).not.toContainText('Source estimate');
 } else {
  await expect(page.locator('tbody')).toContainText('Source estimate');
 }
 if (!revenue.previous) await expect(page.locator('tbody')).toContainText('No comparison yet');
 await page.getByRole('searchbox',{name:'Find a subnet'}).fill('');
 await page.getByLabel('With company figures only').uncheck();
 await page.getByLabel('Sort by').selectOption('buybacksAnnualized');
 const topBuyer=[...revenue.rows].sort((a,b)=>(b.buybacksAnnualized ?? -1)-(a.buybacksAnnualized ?? -1))[0];
 await expect(page.locator('tbody tr').first()).toContainText(topBuyer.name);
 await expect(page.getByRole('link',{name:'Download this dated snapshot'})).toHaveAttribute('href',/\/evidence\/revenue\/\d{4}-\d{2}-\d{2}\.json$/);
 await noOverflow(page);
});
