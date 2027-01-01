# House format, taken from a finished final copy

Follow this unless the client's own prior-year report clearly differs or the user says otherwise.

## Order of the report

Cover, contents, list of figures, list of abbreviations, then:

| Section | Sub-sections |
|---|---|
| 1 Executive Summary | Company Background; Controlled Transaction (singular); Documentation Threshold; Selection and Application of the Most Appropriate Transfer Pricing Method; Conclusion |
| 2 Purpose, Scope and Use | Introduction; Scope and Use; Application of Malaysia TP Guidelines |
| 3 Report Index | one table: Schedules 1, 2 and 3 of the Rules against section numbers |
| 4 Company and Business Overview | Introduction; Group; Group history; Group companies (landscape table and chart); Multinational Enterprise Group Information; Company Overview (Business Strategy; Management and Shareholding); Products; Major Customers; Major Suppliers; Organization Structure |
| 5 Industry Analysis | Introduction; Global industry; Malaysian industry; Effect of the year's conditions on the client; SWOT; Industry Outlook; Conclusion |
| 6 Controlled Transactions and Pricing Policies | one sub-section for each type of transaction |
| 7 Functions, Risks and Assets Analysis | Introduction; Functions Performed (one per department); Asset Employed; Risks Assumed; Allocation and Control of Risk; Functional Overview of Associated Persons; Characterisation |
| 8 Financial Analysis | Financial Statements; Financial Performance during the Review Period; Financial Ratio Analysis; Areas for Improvement; Conclusion |
| 9 Economic Analysis | Introduction; Selection of the Methodology; five methods described; Assessment of each method; Summary of Methods Selected; Tested Party; Comparable Fiscal Year; Profit Level Indicator; Database Search Process; Benchmarking Study; Conclusion |
| Appendix A | Internal Price Comparison |
| Appendix B | Detailed analysis of the shortlisted comparable companies |
| Appendix C | Rental Search: date, address, distance, rent, area and rent per square foot of each listing |
| Closing pages | Disclaimer on letterhead (one page), then the Acceptance page with signature block and Report Date. These are **the last pages of the report, after all the appendices**. Start the Disclaimer with a page break, not blank lines. Letterhead lines start at the left margin, level with the word DISCLAIMER, all bold: company name Arial 12; company number and "(Incorporated in Malaysia)" Arial 8; "Transfer Pricing Documentation" and the year-end line Arial 10 |

Length: about 41 to 45 numbered pages. Each main section starts on a new page.

## Style

| Item | Setting |
|---|---|
| Page | A4 portrait, margins about 2.3 cm top, 2 cm bottom, 2.54 cm sides. Landscape only for the group companies table and chart |
| Body | Arial 9 pt, justified, one blank line between paragraphs |
| Headings | Levels 1 and 2 Arial 10 pt bold; level 3 Arial 9 pt bold; numbered 1. / 1.1. / 1.1.1. **All headings: line spacing 1.0**, no space before or after, never a fixed line height |
| Tables | **One look for every table, appendices included:** Arial 8.5 pt, line spacing 1.0, no space before or after. **No vertical lines anywhere.** Same left and right edge as the body text (indent 567, right edge at the page margin), cell padding 60. Header bold and centred between solid lines, solid line under the last row. Figures right-aligned. No lines between rows in figure tables; light dotted lines between rows in text tables. Totals bold with a thin line above and below. `scripts/align.py` applies this. Then check column widths: no split words or numbers, and no page left with two or three lines |
| Captions | Below the table, 8 pt bold, not italic, starting at the left edge of the table: "Figure N: ..." |
| Indents | Headings 1 and 2: number at 0, text at 567. Heading 3: number at 567, title at 1418. **All** body text at 567, so text under a level 3 heading starts in line with the heading number, not with its title. Footnote sources: number at 0, text and wrapped lines at 340. Bullets one step of 284 further in, ticks two steps. (i) lists: number, then text at 426 further in, with no bullet as well |
| Cover | No page footer or page number. "Strictly Private & Confidential" at the top right, level with the right edge of the firm's address block below. No "Draft" in the title. Bold, left aligned: "Transfer Pricing Documentation"; "For Financial Year Ended DD MONTH YEAR" on one line; a blank line; company name in capitals. All three Arial 12. Company number in square brackets below, Arial 8. The text box is stored twice in the file (text box and fallback): change both |
| Numbers | RM without decimals in tables; percentages to two decimals; negatives in brackets |
| Page numbers | Roman for the front pages, then 1 onwards from the Executive Summary |
| Placeholders | `[Company to ...]` highlighted yellow |

## Content choices

- **Current year only** in Sections 1, 4, 6 and 7: controlled transactions, customers, suppliers, headcount, related party sales, purchases, fees and fixed assets. Two-year figures belong in Section 8. Keep the prior-year figures in the workpapers.
- Customer and supplier tables: see "Fixed formats" below.
- **Footnotes appear only in Section 5.** Sources go in one footnote on the sub-section heading, headed "#Sources:", as a numbered list of title and link. Links are black and not underlined. No [S1] tags in the text or tables, and no source list in the body. In any other section, keep the source in the workpapers and name it in the sentence if the report relies on the figure.
- Weave examples into the paragraph. Do not start with a label such as "Example - Company X".
- Section 5 is five full pages, sources included, with a real-life example in almost every paragraph. No bold in the paragraphs: only headings, table headers and captions are bold. Tables: supply chain, market size, about eight companies, conditions against the client's figures, SWOT. Do not let one last paragraph run on to a new page.
- Section 8 is two pages: the two statements, two or three short paragraphs on what changed with amounts, one grouped ratio table (profitability, liquidity, efficiency, gearing), one paragraph for each group, areas for improvement as (i) to (v) ending in semicolons, and a short conclusion. No comparison with other companies.
- Explain each rejected method in its own short sub-section of prose, not in a table, ending "The CUP method is rejected as the primary method" or similar.
- Put the part-number price comparison in Appendix A, not in Section 6. Mention its coverage in the CUP paragraph.
- Leave out of the body: notes to the accounts references, prior-year update list, trade balance table, tested party computation and the list of documents relied on. Keep them in the workpapers. See "Omissions to raise" below.

## Fixed formats

Keep these layouts exactly. `scripts/house_tables.py` builds them. Replace the words in capitals.

**1.2 Controlled Transaction**
- Opening: "This report focuses on testing the arm's length nature of CLIENT's related party transactions ("controlled transactions") during the financial year ended DATE. A summary of the controlled transactions undertaken by CLIENT during the review period is shown below."
- Table: company name on the left of the header, "FYE YEAR / RM" on the right. Then Gross revenue in bold; "Controlled transactions under para 1.7 (a)"; a numbered list; Total in bold. If there is financial assistance, repeat with "Controlled transactions under para 1.7 (b)".
- Caption: "Figure 1: CLIENT's gross revenue and total controlled transactions during the review period"
- Closing: "Trade balances with related parties arise from the sales and purchases above, they are not counted again as separate transactions. Dividends received (RM...) and paid (RM...) are returns on equity and are outside the scope of this analysis." Mention only dividends that exist.
- Only cross-border transactions count towards the RM10 million test. If the list includes domestic items, add a sentence giving the cross-border total, so that it agrees with the threshold table.

**3 Report Index**
- First paragraph: "According to Paragraph 4(3) of TP Rules 2023, CLIENT shall indicate the non-applicability of the information, data or documents requested in TP Rules 2023 that is not applicable to the Company during the review period."
- Second paragraph: "Figure N below sets out where each item required under rule 4(2) and Schedules 1 to 3 of the TP Rules 2023 is addressed, and the reason where an item is not applicable." Then one sentence with the reasons for the items marked "-".
- The full list of items for Schedules 1, 2 and 3, one row each, numbered (i), (A) and (a). Do not merge or shorten items. Group headings span both columns.
- The Sections column is centred: "Section 6", "Sections 4, 5", "Appendix A", "Nil in FYE YEAR", "None - Section 4.5" or "-". Take the numbers from this report, never from another client's.

**4.8 Major Customers and 4.9 Major Suppliers** (headings without the client's name)
- Customers opening: "Figure N below shows CLIENT's key customers. Related party customers accounted for X% of revenue in FYE YEAR."
- Suppliers opening: "Figure N below shows CLIENT's key suppliers. Related party purchases were X% of total purchases in FYE YEAR. Total purchases comprise ..." with the amount of each category. The categories must add up to the total.
- One blank line, then the table. Columns: No.; Customers or Suppliers; Country; Related / Non-related; FYE YEAR / RM.
- The five or six largest names, then "Others" related and "Others" non-related, with the country left blank. Take countries from the client's records.
- Last three rows in bold, each with a line below: "Total turnover" or "Total cost"; "% of related parties transactions"; "% of non-related parties transactions".
- Captions: "Figure N: Major customers for FYE YEAR" and "Figure N: Major suppliers for FYE YEAR". Check the year.
- If "Others" holds something larger than a named customer, such as cash sales, say so in the opening. If two similar supplier names may be one company, ask the client.

**Sales to and purchases from related parties (Section 6)**
- Sales table: Related party; Country; FYE YEAR / RM. Largest first. Then "Total sales to related parties" in bold, "Domestic related parties' transaction", "Cross-border related parties' transaction" and "% of related parties transaction / turnover". Caption: "Sales to related parties during the review period".
- Purchases table: Related party; FYE YEAR / RM. Then "Total purchases from related parties" in bold and "Related party purchases as % of total". Note any discount beside the name. Caption: "Purchases from related parties during the review period".
- No product column. Describe the main products, and for purchases the countries, in one sentence below the table.
- The domestic and cross-border split must agree with the threshold table, and the percentages with Sections 4.8 and 4.9.

**Financial assistance (Section 6)**
- Columns: Related party; Nature; Balance b/f; Addition; Repayment; Balance c/f. Not "Added" or "Reduced". Put a waiver or write-off in its own "Write-off" column, never under Repayment, and agree the row totals.

**Rental, paid or received (Section 6)**
- A table of the rent for the year by landlord or tenant, then for **each** property one paragraph naming the agreement, its date and term, followed by a "Summary of Agreement" table: Address of the property; Landlord; Tenant; Period of tenancy; Purpose; Land area; Rental; Rental/ft²/month. Do this every year, even if nothing changed.
- Then an interquartile test for each property: Upper quartile, Median, Lower quartile, then the client in bold, with a caption "Summary of the range of rental per square feet for property located at PLACE". Upper and lower are the 62.5th and 37.5th percentiles under the TP Rules 2023, labelled as such, and the median is their mid-point. Do not use only the lowest and highest rent found.
- Check that the upper figure is larger than the lower one, and that the listings are for the same kind and size of property, with no duplicate.
- State which side a result outside the range affects. For a tenant, rent above the range raises its expenses; for a landlord, rent below the range lowers its income. Say that the search does not support the rent, ask for a valuation, and put the ringgit effect in the workpapers and the reply.
- If the tenancy in force is missing, show the last one on file, say how the rent continued, and add a placeholder. No floor area or search: placeholder, never a guess.

**Interest received or paid (Section 6, its own sub-section)**
- Amount table by related party with the total; "Function / Description" table of the loan terms: Lender; Borrower; Currency; Amount; Inception; Expected maturity; Purpose; Interest rate per annum; Principal and interest payment method. Include every later amendment, waiver or write-off. Read the supplementary agreement itself.
- Interest rate test: rate charged against the average lending rate of Bank Negara Malaysia **for the same period**, never last year's rate. If the terms changed in the year, use one row for each period.
- Conclusion on the rate, then on any waiver or write-off. Check whether the interest written off includes this year's charge. Do not write "commercially reasonable" when interest was waived without support.
- Use one name for the direction: "received" when the client is the lender.
- The balance and movement of the loan stay under Financial Assistance, with a cross-reference.

**Other agreements**, such as a licence: always a summary table of the terms as well.

## Benchmarking section

- When the tested party is a manufacturer, accept only manufacturers. Do not keep dealers or traders to reach a larger number.
- **Selection of Relevant Profit Level Indicator (Section 9.8), always this layout** (`house_tables.formula`): (1) one sentence citing paragraphs 3.39 to 3.41 of the Guidelines; (2) "We selected PLI", with reasons from the client's own facts, and why the other two bases (sales, total costs or assets) were not selected; (3) "The formula used to calculate the PLI is as follows:" and the fraction; (4) "Whereby, the financials of the companies have to be adjusted for non-business income and expenses...", then three bullets, one blank line apart: non-operating income / expenses; one-off income / expenses; finance cost. Add the client's amounts to each. The PLI follows the client and the benchmarking study, not the sample: do not switch between operating margin and total cost margin to match a layout.
- **Search table (Section 9.9), always this layout** (`house_tables.search_criteria`): header Search Process / Content; rows Comparable search, Database used, Categories/keywords searched, No. of initial companies identified, Rejection criteria (four bullets, then "Other reasons: ceased operation and dormant."), Final comparable. Caption "Database search criteria". Below it: "The search identified N companies, of which N were eliminated for the following reasons:" and five bullets with the number in brackets, no blank lines between them. The number rejected for each reason must add up to found less accepted.
- Appendix B covers only the companies whose accounts were reviewed in detail: name, principal activity, combined related party %, Selected or Rejected, reason. State the rejection tests first, for example (a) not a manufacturer, (b) related party sales and purchases above 20% of revenue. Say that companies screened out earlier are not listed.
- After changing the accepted companies, update every place that depends on them: counts, search text, Section 9 table and note, range, executive summary, conclusion and Appendix B.
- Show each margin under the financial year it really comes from. Do not head a column with the review year if the accounts are older.

## Conclusion wording

Use the same text in Sections 1.5 and 9.11, filled in from the workpapers:

> Based on the benchmarking analysis, the total cost mark-up of the comparable independent companies falls within an arm's length range of X% to Y%, with a median of Z%. [CLIENT] achieved N% for the financial year ended [year], which is [below / within / above] that range.

Then one paragraph on what this means given the functions, assets and risks. Two limits:
- Match the characterisation in Section 7. Do not write "routine manufacturing functions" for a full-fledged manufacturer.
- Write "consistent with the arm's length principle" only when the year's comparable data is in and nothing in the file points the other way, such as Appendix A prices below independent prices or a weak related party segment. Otherwise say what the conclusion is subject to.

## Omissions to raise

The reviewer may shorten the report. That is their decision, but tell them when a removal has a consequence:
- **Guarantees and other financial assistance.** Rule 12(2) treats these as financial assistance, so they are controlled transactions. Keep them in the draft. If the reviewer takes them out, record it in Open points; the threshold table must not show "-" for an amount that exists.
- **Tested party computation.** Schedule 2 asks for the calculations. If it is not in the report, make sure it is ready to hand over.
- **Company-wide result.** If the segmented account note is removed, the point stays open in the workpapers.
- **Report index.** "-" alone does not show why an item is not applicable (rule 4(3)). Give the reasons in the sentence above the table, and check that each reason is true for this client. Never point to a section or appendix that has been removed.

## Final copy check

Run this when the user says a copy is final, and report what you find. Do not edit their final copy unless asked.
- Yellow placeholders and square brackets still in the text
- Trade balances mentioned in Section 6, or bold phrases in Section 5
- A rental or loan with no agreement table or no test
- A table pasted as a picture: rebuild it as a real table with a caption
- Tables wider than the text, captions away from their table, or uneven indents: run `scripts/align.py`
- Footnotes outside Section 5, or links that are blue or underlined
- Leftover source tags such as [S20], or "#Sources:" inside a link
- Section and figure references in the text and the report index that no longer match
- The same company, count or range stated differently in Sections 1, 9 and Appendix B
- Notes carried over from last year, such as "financial year [last year] accounts were not available"
- Contents, list of figures and figure numbers updated in Word (select all, F9)
- Spelling in headings, capital letters in the contents page, sentences without a full stop
- Report Date blank or earlier than the work was done. Never fill it in or backdate it
