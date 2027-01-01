---
name: "tpd-preparation"
description: Prepare or roll forward a full Malaysian transfer pricing documentation (TPD/CTPD) report in Word, with workpapers, from the client folder and prior-year report. Not for reviewing a finished draft.
---

# Preparing a Malaysian TPD

Use when asked to prepare, draft, build, update or roll forward a TPD or CTPD, or to expand its industry analysis.
Related skills, if available: `tp-queries` (information request), `tnmm-benchmarking-v4` (benchmarking workbook), `tpd-review` (checking a finished draft).

## Deliverables

1. **The report (.docx)** in the house format, with the DRAFT watermark in the header but no "Draft" in the cover title. Read `references/house-format.md` before writing: it sets the section order, style, what goes in the body and what stays in the workpapers. Yellow `[Company to ...]` placeholders mark every missing fact.
2. **The workpapers (.xlsx)**, internal: Open points, tested party PLI, range, related party transactions and threshold, segment test, price comparison, prior-year figures, and a source log linking each outside fact to its link. Use live formulas.

Save both beside the client's files under new names. Never overwrite the prior-year report.
Start from the firm's most recent **final** copy for that client if there is one, not an earlier draft.
Internal concerns (late completion, prior-year errors, adverse estimates) go in Open points and in the reply, not in the report, because the report goes to the IRBM. The report must still not claim more than the evidence supports.

## Step 1: Read everything first

List the folder, then read:
- prior-year report (convert .doc to .docx; dump every paragraph and table with its index)
- audited accounts, with all notes. Scans have no text layer: render at 170-200 dpi, OCR, then **look at** the page image for every figure you use
- tax computation, management accounts, annual return, company profile
- the client's query replies and every attachment, including invoice listings, price comparisons, ageing, minutes and rebate notes
- the TP Rules and Guidelines in the folder. Check each paragraph you cite against that text. Search the web for later amendments

If audited accounts are missing, stop and ask. If something else is missing, continue with a placeholder.

## Step 2: Reconcile and scope

- Agree each related party amount across the related party note, the client's reconciliation and the listings. The audited figure prevails; log differences.
- Check that customer and supplier schedules add up to revenue and total purchases. Recompute every percentage, because client files often carry last year's denominators.
- Use restated prior-year comparatives where the accounts were reclassified.
- Hunt for transactions the client or last year's report missed: rent, guarantees given and received (contingent liabilities and borrowings notes), loans, interest-bearing trade credit, management fees, royalties. Rule 12(2) treats a guarantee as financial assistance. "N/A" in a query reply is not evidence.
- Trade balances arise from sales and purchases. Do not count them again: one sentence in Section 1.2, and nothing about them in Section 6. A balance that does not move and has no sales behind it may really be an advance: keep it in Open points and raise it in the reply. Dividends are outside scope.

| Test (Guidelines 2024) | Condition |
|---|---|
| Exempt, para 1.5 | Includes total controlled transactions of RM1 million or less, and certain solely domestic cases. Read para 1.5(d) in full |
| Full CTPD, para 1.7 | (a) gross business income above RM30 million **and** cross-border controlled transactions of RM10 million or more; **or** (b) controlled financial assistance above RM50 million |
| Minimum CTPD, para 11.12 | Neither exempt nor within para 1.7 |

**Timing, para 11.2.** The report is contemporaneous only if prepared before the tax return due date for that year of assessment. Get today's date and look up the due date. If it has passed, say so at the top of the reply. **Never backdate.** Leave the completion date as a placeholder.

## Step 3: Clean the prior-year report

Do not just change the years. Look for and log:
- text left over from another client or industry
- old rules, paragraph numbers or guideline dates
- wrong tax or registration numbers, and wrong company names in tables
- functions, capacity or "no intangibles" statements that this year's replies contradict
- a CUP rejection claiming no third-party dealings, when the client sells the same items to independent customers
- index items left blank or pointing to the wrong section. Rule 4(3) requires non-applicable items to be shown as such

List the prior-year items you updated in the workpapers and the reply. Leave any correction of the prior-year file to the partner.

## Step 4: Test the result

**Tested party.** Compute the PLI from the audited accounts. Exclude finance costs, interest, dividends and unrelated income such as rent. Keep recurring items such as trade foreign exchange and disposals of plant (paras 3.42-3.46). Keep the computation in the workpapers, ready to hand over. Use one definition of the cost base for the tested party and every comparable; if you use `tnmm-benchmarking-v4`, use its definition throughout.

**Range.** 37.5th to 62.5th percentile with `PERCENTILE.INC` (Example 2.2). The median is the mid-point of those two, not the statistical median. Recompute last year's range too; the exclusive function is a common error.

**Comparables.** Use year ends within 6 months of the tested party's (para 4.7). A search may be kept for three years if operations are unchanged, but the financial data must be updated yearly (para 11.5). **Never invent comparable data.** If current accounts are not supplied, use the latest figures on file, call the result provisional everywhere it appears, and add blank input cells for the new margins. Accept only companies with the tested party's main function: manufacturers for a manufacturer, distributors for a distributor. Check related party sales and purchases against the 20% test. With few companies left, say so, and check whether removing any one changes the conclusion.

**Look behind the company-wide margin.** Where independent sales are significant:
1. Estimate the PLI on related party sales alone, from item costs in the listings and a stated allocation of other costs. Show a second allocation basis.
2. Compare prices of the same item sold to related and independent customers, weighted by quantity. Correct any mislabelled related parties.
3. Compare actual price-to-cost ratios with the stated pricing policy.

If related sales look weaker than the company-wide result, put that near the top of the reply, and make the report's conclusion subject to a segmented account. Label the estimate as rough.

**Other transactions.** Management fee: benefit test, evidence for the *current* year, agreement, cost basis. Rent, paid or received: an agreement summary table for **every** property and an interquartile test of the rent per square foot. Loan: an agreement summary table and an interest rate test in its own sub-section. See "Fixed formats" in the house format. Guarantee: documents, amount used, reason no fee was charged.

## Step 5: Industry analysis

Write five full pages, researched for the review year. Users want it **comprehensive and built on real-life examples**: a named company, event, product or law, with a date and a figure, in almost every paragraph. A general statement with no example is not enough.

| Sub-section | Content |
|---|---|
| Introduction | What the products are. A supply chain table: stage, real-life example, the client's position. How competitors differ in where they earn their money |
| Global industry | Two or three market size estimates side by side, and the regional split. Then five to seven trends, one short paragraph each, opening with a plain sentence that states the finding ("Premium demand fell in Europe.") and built on one example. No bold in the text. Then a table of about eight real companies: business, result for the year, what it shows. End with one paragraph on what the results have in common |
| Malaysian industry | Short paragraphs, with no bold and no label at the start, on: demand; who holds the market; main customer group; economy and currency, with a worked price example; costs (wages, tax, energy) as bullets; the related manufacturing sector; competition, with named rivals; the client's own new product; counterfeits or enforcement, if relevant |
| Effect on the client | One paragraph of interpretation **before** the table, then a table linking each condition to the client's own figures, including its largest customers. State that cause has not been measured |
| SWOT, outlook, conclusion | The client's own numbers. What other companies plan for next year. Events after the year end, marked as such |

Choosing examples:
- Start with the client's direct competitors, then a listed company in its largest export market, a large low-cost producer, a company that had a bad year, and a Malaysian listed company
- Include both good and bad results. If rivals grew while the client declined, say so in the report, add a placeholder asking the client why, and raise it in the reply
- Use the client's own records for examples too: first sales date and amount of a new product, online sales, exports by country
- State clearly that the companies are context, not comparables. The same applies to an association's statement about sector margins
- Say what each example means for the client. Mark inference with "likely" or "may", not as fact
- Check whether a drop is real: a changed year end or a shorter period can explain it

Rules for sources:
- Every outside fact needs a source. List them, title and link, in one "#Sources:" footnote on the sub-section heading, links in black with no underline. No reference tags in the text
- **Only Section 5 has footnotes.** For outside facts in other sections, log the source in the workpapers and name it in the sentence if the report relies on the figure
- Prefer company reports, regulators and statistics agencies. Open the page behind a figure where you can; tell the user which you saw only as search extracts
- If sources disagree, show both, or give the range. Check that announced policies actually took effect in the year
- Paraphrase. Do not copy source sentences
- Check each figure against the source listed for it. Two figures about one company often come from two pages, and both must be listed

## Step 6: Write the report

Follow `references/house-format.md`. Write in short, plain paragraphs; users have found long analysis with many sub-sections and tables too complicated. Make sure it covers:
- the threshold table and a full list of controlled transactions for the year
- group information for Schedule 1 of the Rules
- the pricing policy, who sets it, and evidence that it was applied
- risk allocation, and functions, assets and risks of **each** associated person
- **risks assumed**, about two pages. Users want this comprehensive and built on the client's own real-life examples. No overview or rating table. For each risk: what it is and why the client bears it; what actually happened, with amounts and dates; how it was managed and what was insured. Cover market, inventory, production, warranty and product liability, brand and counterfeits, regulatory, credit, investment, foreign exchange, interest rate and liquidity. Good sources: the financial risk note and stock and receivables notes in the accounts; legal fees, insurance, bad debts, write-offs and penalties in the tax computation; credit note remarks for warranty claims and returns; marketing reports. Show a worked price example for foreign exchange. Name no private individuals, and do not name dealers with debt problems. A cost paid for something a related party owns, such as defending its trademark, goes in the text with a question to the client. Keep the allocation of risk table consistent
- causes of the year's profit movement, with amounts, the ratio analysis, and areas for improvement drawn from the client's own figures. Tell the user which suggestions are yours so that management can confirm them
- reasons for rejecting each method, consistent with the internal data

Do not state as fact anything only assumed about the client. Ask with a placeholder.

### Editing helper

Copy `scripts/tpd_lib.py` and `scripts/house_tables.py` from this skill's folder into the working directory. It needs python-docx, LibreOffice and pdftotext. It copies formatting from the base report, builds house-style tables, puts sources in footnotes, renumbers figures and rebuilds the contents pages.

```python
from tpd_lib import TPD
R = TPD('prior.docx', body=124, bullet=707, h2=127, h3=703, caption=137)  # sample paragraph indices
R.urls = {'maa': ('MAA, Market Review', 'https://...')}
R.set(135, 'New text. [[Company to confirm the basis]].')
R.replace_table(2, R.table([['Item', 'RM'], ['Sales', '1,000'], ['Total', '1,000']], [6500, 2202], num=(1,), bold=(2,)))
head = R.h2('Malaysian Industry')
body = R.para('Vehicle sales rose, as Figure 101 shows. {maa}') + [R.table(...)] + R.caption(101, 'Vehicle sales')
R.insert_after(140, R.source_note(head) + body)   # call source_note after writing the body
print(R.finish('draft.docx', tidy_from=122, tidy_to=1004, first_page_text='words found only on page 1'))
```

- Indices refer to the original file and stay valid while you edit. `delete(a, b)` also removes tables in between, so insert new blocks outside the range.
- Give new captions unused numbers from 100 and refer to them by those numbers. Existing captions keep their old ones. `finish` renumbers all.
- Build the fixed-format tables with `house_tables.py`, not by hand. It adds up totals and percentages and stops if the rows do not agree to the total:

```python
import house_tables as H
R.replace_table(1, H.controlled('CLIENT SDN. BHD.', 'FYE 2025', 50000000, [('Sales to related companies', 12000000)], [('Loan to related party', 500000)]))
R.replace_table(4, H.report_index(mne='4.5', ip='6.5', fin='6.1', assoc='7.6', tangible='Appendix A'))
R.replace_table(6, H.parties('Customers', 'FYE 2025', [('ABC Sdn Bhd', 'Malaysia', False, 30000000), ('Others', '', True, 12000000), ('Others', '', False, 8000000)], 50000000))
H.sales('FYE 2025', [('X', 'Malaysia', True, 700), ('Y', 'Indonesia', False, 300)], turnover=2000)
H.purchases('FYE 2025', [('Y', 500)], all_purchases=5000)
new = [H.agreement([('Address of the property', '...'), ('Landlord', '...'), ('Land area', '2,000 ft^2^'), ('Rental/ft^2^/month', '[[Company to provide]]')])]
t, lower, median, upper, own = H.rent_range([(6500, 2064), (4800, 4620)], 8500, 2250, 'CLIENT', 'FYE 2025')   # all listings: (rent, sq ft)
H.two_columns([['Related Party', 'FYE 2025\nRM'], ['X', '1,000'], ['Total interest received', '1,000']])
```

In these tables `^x^` prints a superscript and `[[x]]` a yellow placeholder.

- `finish` returns `unresolved` and `not_found`. Both must be empty. Fix split text by rewriting that paragraph with `set`.
- `{key}` is not printed. `source_note(head)` lists every source cited since the last call. `R.log` holds the claim, title and link of each citation: write it to the workpapers.
- The Disclaimer and Acceptance pages come last, after the final appendix. If the base report has them anywhere else, use `R.move_closing(first, last)`, and give `finish` `tidy_to=` the first closing line.
- Do not call `source_note` outside Section 5. Citations there still reach `R.log`, but clear `R.used` before Section 5 or they will appear in its first footnote.
- It needs a Word contents block and a list of figures in the base report. Without them, stop and adapt it.
- Contents pages take the house look (small capitals) once the user updates the fields in Word.
- To rewrite one section of a finished draft, set `tidy_from` to its heading and `tidy_to` to the next main heading, so that the user's layout elsewhere is left alone. New figures renumber the later ones: update the figure numbers quoted in the workpapers, and replace that section's rows in the source log.
- Text boxes, headers and footers are not touched. Update their dates and numbers separately.

## Step 7: Check

- Check that the DRAFT watermark is still there. It can be lost when the user saves their own copy
- Run the alignment pass last, on every draft: `from align import align; align('draft.docx', 'aligned.docx')` (copy `scripts/align.py` too). It gives text, tables, captions, lists and pictures one set of edges and indents, and changes no wording. Then look at the pages, because narrower tables may wrap. LibreOffice shows captions at the page margin; in Word they follow the indent
- Validate the .docx, convert it to PDF and **look at every page**: blank pages, headings alone at the bottom, cut tables, missing images
- Search the text for the old year, other clients' names, `??`, `[S` and stray `{`
- Run the "Final copy check" list in `references/house-format.md`
- Recalculate the workbook with no errors, and agree the PLI, range and totals to the report
- Confirm figure numbers quoted in Open points match the final report
- Before replacing a file in the user's folder, check that they have not edited it since. If they saved their own copy, work from that copy and save under a new name when it is open in Word

## Step 8: Reply

Say it is a draft and why. Give a small results table, then the issues to resolve in order of importance: late completion, stale comparables, weak related party margin, internal price gaps, undocumented transactions. Then list what changed from last year. Say that the workpapers are internal. Write the reply in sentences if the user prefers that.

## When the user returns a final copy

Compare it with your last draft, paragraph by paragraph and table by table. Separate three things: format and wording choices to follow next time, facts and figures that changed, and points that look like slips. Report the slips without editing the file. Update this skill with the choices only, never with client facts or with a slip.
