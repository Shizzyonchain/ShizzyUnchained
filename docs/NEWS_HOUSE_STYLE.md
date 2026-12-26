# Bittensor Daily News house style

Owner request, November 10, 2026: clear rules and one coherent news page. Read this before writing, ordering or reviewing an edition. This is the canonical editorial and presentation standard. It supersedes older instructions that sort the feed mechanically by stars. It does not replace `NEWS_STAR_RUBRIC.md`, source-review requirements, the publishing cutoff, approval rules or release checks.

## 1. Choose the front page, then write it

One main headline per edition. Choose it after reviewing the whole coverage window, not from the first account scanned or the order in a source array. Compare significance, verified substance, reader consequences, novelty and timeliness. A completed network change, substantial usable product, material incident or evidenced adoption normally outranks a recap of a fund's views. Important original research can lead when its evidence and consequences warrant it. No person, fund or subnet owns the lead slot.

Use explicit `storyOrder` under `NEWS_EDITORIAL_ORDER.md`. Stars measure significance; verification describes evidence; running order expresses editorial judgment. Those are three different decisions. Never inflate stars to obtain placement. Apply the current rubric, including at least four stars for a verified substantive team/project name change and the existing competition/video exceptions.

For November 10: Gamma and SN58's announced robotics-data offering lead; explain the separate network activation and subnet offering together without calling availability paid adoption. Major subnet changes follow. Sami Kassab, Stillcore and Yuma belong in substantive research coverage with their claims attributed. Smaller operational updates follow; minor briefs finish the report. Preserve every existing story and source.

## 2. A consistent reading path

The page hierarchy is masthead and edition date, selected lead, other major developments, research and analysis, useful operational news, minor briefs/watchlist, then methodology, coverage and archive. Group related developments so readers understand one story instead of encountering disconnected fragments. Omit empty sections rather than fill quotas. Keep all selected stories accessible in the full daily edition.

The main headline has the strongest visual emphasis. Secondary stories share a consistent heading size; briefs are visibly subordinate. The dated edition, latest page, homepage news promotion and single daily X roundup must agree on the lead. Tool navigation, promotions and coverage machinery must not overwhelm the first story. Preserve tool access and archive navigation. This is the presentation standard for page changes, not a claim that every section has already been implemented in the renderer.

## 3. The same story structure everywhere

Give each headline a separate editorial pass. Lead with the strongest verified reason to tune in. That could be a recognizable person actually joining a debate, a surprising result, a dollar amount, a new product or a change in who gets paid. Keep the verified SN before the subnet name. Read the headline on its own. Does it tell the audience who did what and give them a reason to hear the story?

The plain-language rewrite belongs in the paragraphs. Keep the hook in the headline when simplifying the body. When Elon Musk directly replied to SN3 Teutonic’s experiment, his participation belonged up front. Never turn a reply into an endorsement, partnership or fight. When editing published copy, preserve existing strong headlines unless there is a specific reason to change them.

Owner correction, December 26, 2026. Shizzy reads the edition live. Write for a listener hearing the project name for the first time. Apply this to the lead, all other stories, briefs, registrations, burns and same-day additions. A viewer who joins halfway through must be able to follow the next item without reading earlier ones.

Open with the most useful fact or a real problem someone faces. Give the project one plain line of background where it helps. Then explain what changed, how it works, who feels it and what that person can do or understand now. Keep each thought easy to speak in one breath. Use everyday words, natural transitions and contractions where they fit. Keep the host’s own opinions separate from sourced reporting.

When a change is hard to picture, use a concrete example. If a download used up 37 minutes of a one-hour test, say the competitor had 23 minutes left to compete. If a pay rate needs six continuous hours online, explain the first hour, the full rate and what happens after a disconnect. Explain essential terms at first use. Tell the reader what a score measures, what it is compared with and why that difference matters. Label invented examples clearly and check the arithmetic.

Use as much space as the story needs. The old one- or two-sentence brief target no longer applies. Put a blank line between ideas in the summary, with at least two distinct paragraphs per story starting December 26. Both daily pages and search display these breaks. Give the explanation in the story itself so it works without the star note or source links. Use the star note to explain the significance or limit in fresh language. Avoid repeating the headline, inventing a price implication or filling space with generic commentary.

Keep dates, amounts, old and new values, units, uncertainty and attribution accurate. In research, separate practice from a fresh test and explain what changed between the two. In protocol news, distinguish a proposal from code and actual use. Put supporting technical evidence in the optional `technicalDetails` string when it would interrupt the story. Readers can expand it in the edition. Include the required registration event block, UTC time, covered range and counts there when they do not appear in the main paragraphs. Keep plain-language counts, dates, impact and meaningful caveats in the visible story.

Before release, read every item as spoken copy. Could a new viewer repeat what happened, who it affects and why it matters after hearing it once? Where would the host have to stop to explain a term, number or implication? Rewrite there and repeat the check, including the briefs. Verify actual paragraph breaks on desktop and phone. Record this review in the dated editorial audit and repeat it on each later addition. Structural tests can catch a missing paragraph. Only an editorial review can assess the explanation.

The reader should learn the news before encountering source-access logs, extrinsic indices or rating justification. Retain essential evidence links and concise qualifications in the story; keep detailed provenance, verification logs and coverage gaps in the audit/coverage notes. Remove internal instructions such as 'merge this lead' or 'reconcile pending' from public copy. No em dashes or generic financial-disclaimer padding.

## 4. Distinguish the kind of reporting

Use these classifications in the editorial audit and identify them clearly in public wording. Future visible section/type labels must use these meanings consistently:

- News: an established event or attributed announcement. Say 'announces', 'plans' or 'reports' when that is the verified fact, rather than implying execution.
- Research: another party's study, thesis, estimates or reported fund performance. Name the author/firm, date, scope, method and limitations that affect interpretation. Do not present a published estimate as independently audited revenue.
- Analysis: our evidence-based explanation of implications. Separate established facts from our inference and explain the connection.
- Opinion: a person's judgment or conviction, explicitly attributed. Shizzy's voice remains welcome; do not pass it off as an independently established fact.
- Watchlist: a useful unresolved development or future event, with the specific uncertainty or scheduled date.

A sourced report that a fund made a claim can be verified while the underlying claim remains unconfirmed. Explain that distinction near the claim. Preserve confidence/status fields; a label alone does not repair overconfident wording. Do not classify every institutional source as a hedge fund: verify its actual role and the speaker's affiliation.

## 5. Updates, corrections and chronology

Preserve the first publication time and actual event date. Display reader-friendly Eastern times with the timezone; keep exact ISO/UTC evidence in the audit. Date late-found news explicitly. A new fact or reordered lead is an update. A factual mistake requires a visible correction explaining what was wrong and what is now correct, with the actual correction time. Do not erase a previous factual correction when adding a later update.

Do not use `correctedAt`/`correctionNote` for a routine reorder. Those existing fields mean factual correction. Any separate public update timestamp/history needs schema and rendering support before use. Until implemented, retain routine editorial changes in the dated audit rather than mislabelling them. Preserve historical editions; do not rewrite them merely to impose today's style.

## 6. Required editorial sign-off

Add an `editorialReview` object to each new dated audit with actual review time, overall DONE/BLOCKED status, selected lead and rationale, lead alternatives considered, complete ordered headlines, and per-story classification, section and disposition. Record whether the page/roundup lead agrees, copy is reader-facing, research claims are attributed, event/publication times are accurate, source gaps are disclosed, and substantive corrections are explained. Record actual desktop/phone checks or an explicit gap. Do not prefill DONE.

Before release read the page as a reader: can someone identify the day's main development, understand it without knowing the jargon, distinguish fact from interpretation, and find supporting evidence? Check the first several headlines together, not isolated cards. Existing automated ordering/schema tests complement this review; they do not prove editorial quality. Carry blocked items forward and report material omissions under the existing alert policy. Do not create another roundup or extra automation for a layout correction.

## Research basis and limits

Reviewed November 10, 2026. These are our adapted house rules, not claims about another newsroom's private editorial process or a review of every newspaper. Public homepage observations concern hierarchy and labels, not verification of their unrelated stories.

- [Financial Times](https://www.ft.com/): prominent lead, short supporting description, related coverage and editorial selections.
- [Wall Street Journal](https://www.wsj.com/): top-story hierarchy and supporting summaries, with market data distinct from the story list.
- [Guardian](https://www.theguardian.com/international): separate news and opinion navigation.
- [Washington Post standards](https://www.washingtonpost.com/policies-and-standards/): distinguish evidence-based analysis from opinion.
- [Reuters standards](https://reutersagency.com/about/standards-values/): prioritize accuracy, sourcing and transparent correction.
- [AP standards](https://www.ap.org/about/news-values-and-principles/telling-the-story/): make factual corrections visible to readers.

The New York Times homepage was inaccessible during this review; no claim is made that its current layout was inspected. No paywall, account or permission changes were made.
