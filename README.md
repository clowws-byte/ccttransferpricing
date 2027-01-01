# TNMM Calculator (Transfer Pricing)

Web app for Malaysian TNMM benchmarking: staff upload audited accounts, Google Gemini reads them (OCR on the server),
figures are reviewed and adjusted, comparables are tested, and the arm's length range is exported
to a formula-driven Excel workbook (two tabs: Calculation, Summary of Interquartile).

- Site: GitHub Pages, single `index.html` (built from `src/` with `python3 build.py`).
- Backend: Supabase project **Transfer Pricing** (`fqxxrqjrbhrifybzxvly`, Singapore).
  - Sign-in: staff sign in once in the **CCTaxLab portal** (same address, clowws-byte.github.io), and this
    app reads that session. The `tnmm-api` Edge Function re-checks the token with CCTaxLab on every call and
    allows only people who can see the TNMM application in CCTaxLab (Admin → Access), plus CCTaxLab admins.
    The application must be listed in CCTaxLab with a link containing `tnmm-benchmarking`.
  - `tnmm_jobs`: saved jobs keyed by CCTaxLab user id, reached only through the Edge Function.
  - PDFs, images, Word and PowerPoint files are uploaded to private Storage (tnmm-uploads), read by Gemini, then deleted.
    Excel and CSV files are still read in the browser. Text already read is reused for 14 days (same file, same browser) and for 14 days on the server (same file, same person), so the same file is not charged twice.
  - Edge Function `tnmm-api`: jobs, OCR, and mapping lines to the TNMM keys with Google Gemini.
    Secret `GEMINI_API_KEY` (also accepted: GOOGLE_API_KEY, GOOGLE_GEMINI_API_KEY, GEMINI_KEY).
    Optional `GEMINI_MODEL` (default gemini-flash-latest, then gemini-flash-lite-latest). `MISTRAL_API_KEY` is
    used only if no Gemini key is set, or for Word/PowerPoint files.
- Rules follow the `tnmm-benchmarking-v3` skill: IRBM-supported adjustments only; rejection tests are
  turnover >= 10% of the tested party, RPT sales (of turnover) and RPT purchases (of cost of sales, or total
  costs if there is none) each <= 20%, comparable FYE within the comparable period (-6/+6 or -7/+5 months,
  MTPG 2024 paras 4.5-4.7), plus the three manual tests.
  Net cost plus margin = normalised operating profit / total costs, where total costs = cost of sales +
  operating expenses less excluded items sitting in those lines (exceptional expense, investment property
  depreciation, non-trade forex loss, plus an optional "other" input); other operating income is not netted
  off costs (MTPG 2024 paras 3.57-3.58). Range is 37.5th-62.5th percentile with mid-point
  median (YA 2023+) or 25th-75th (before YA 2023). For YA 2023+, a tested party below the range gets the
  adjustment to the median for each PLI (never adjusted downwards). The Excel export mirrors the skill's
  `build_benchmark.py` layout.

# TP Server Check-Up (as at 30/11/2026)

Page: `tracker/index.html` (published at `/ccttransferpricing/tracker/`). Full-width list of every TP
documentation engagement line on the server, with filters (location, documentation type, status, final status,
payment, search) and fillable columns kept in Supabase: Signed Report in Server (Yes/No), Final Status
(Not Yet Started / WIP / Draft Sent / Final Sent), Initial and Final invoice number, amount (RM) and payment
collected (Yes/No/Waived). No and Client columns stay frozen while scrolling right. Edits are held until
Save (per line, or Save all changes; Discard reverts). A Logbook tab lists every saved change (field, from, to,
who, when) with filters and CSV download. The list downloads as CSV.

- Same sign-in as the TNMM Calculator (CCTaxLab session). Access follows CCTaxLab: approved staff who can see the
  TP Server Check-Up application in CCTaxLab (Admin → Visibility), plus admins. The function looks for the portal
  application whose link contains `ccttransferpricing/tracker` (override with the `TRACKER_PORTAL_URL_MATCH` secret).
- Edge Function `tp-tracker-api` (deployed with verify_jwt off; it checks the CCTaxLab token itself):
  `me`, `list`, `update` (fillable columns only, validated), `history`, `log` (logbook).
- Tables `tp_engagements` and `tp_engagement_log` (every edit, who and when); schema in `tracker/setup.sql`.
  No client data is stored in this repository.
- The page is a standalone file (not part of `build.py`).

# TPD Preparation

Page: `tpd/index.html` (published at `/ccttransferpricing/tpd/`). One entry per client and financial year for preparing
Malaysian transfer pricing documentation. It follows the skill in `skills/tpd-preparation`.

- **Overview**: client details, results, and issues the figures show by themselves (late completion, totals that do not agree, stale comparables).
- **Documents**: drop a zip, a folder or files. They are unzipped in the browser, identified and read by Gemini, and staff tick what to use. Files of any length are read in full, in parts of about 20 pages. Only the
  list of files and what was read are saved, never the files. Without the Gemini key, types are guessed from file names.
- **Checklist**: documents and steps from the skill, and open points with client questions to copy.
- **Accounts, Transactions**: figures, controlled transactions, financial assistance, customers and suppliers, and the threshold in paras 1.5, 1.7 and 11.12.
- **Tests**: tested party, 37.5th to 62.5th percentile range with mid-point median, rent per sq ft, loan interest.
- **Report**: text for each section, the Word draft in the house format, and internal Excel workpapers with live formulas.
- The industry analysis is not written by the app. It needs research with sources, so it is pasted in.

How it works:

- Same sign-in as the other pages (CCTaxLab session). Access: approved staff who can see an application in CCTaxLab whose
  link contains `ccttransferpricing/tpd` (override with the `TPD_PORTAL_URL_MATCH` secret), plus admins. Cases are shared by everyone with access.
- Edge Function `tpd-prep-api` (verify_jwt off; it checks the CCTaxLab token itself): `me`, `list`, `get`, `save` (refuses to
  overwrite a newer version), `archive`, `identify`, `read` and `draft` (Google Gemini).
- Gemini uses its own secret, `TPD_GEMINI_API_KEY`, and never falls back to the TNMM key. Optional `TPD_GEMINI_MODEL`.
  Files sent for reading are not stored. Staff tick each figure before it is used.
- Tables `tpd_cases` and `tpd_case_log`; schema in `tpd/setup.sql`. No client data is stored in this repository.
- `calc.js` holds the calculations (tests: `node tpd/tests/calc.test.js`), `docgen.js` the Word layout, `workpapers.js` the Excel file,
  `report-index.js` the Section 3 list. Libraries are in `tpd/vendor/`; ExcelJS loads from cdnjs. Not part of `build.py`.
