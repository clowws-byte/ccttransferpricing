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

# TP Documentation workbench

Page: `tpd/index.html` (published at `/ccttransferpricing/tpd/`). One entry per client and financial year for
preparing Malaysian transfer pricing documentation (TP Rules 2023 / MTPG 2024):

- **Overview**: audited income statement, operating profit and margin (before and after royalty) reconciled to PBT,
  documentation threshold (full / minimum CTPD / not required, MTPG paras 1.5, 1.7, 1.8, 11.12), open items.
- **Sources**: PDFs (scanned ones sent to the AI as page images), Word and Excel files are read in the browser; the text
  is kept in Supabase and Google Gemini extracts the FS figures, client query replies, loan statement rates or
  benchmark data for staff to check and apply.
- **Transactions**: controlled transaction schedule (with an "In FS" flag) and financial assistance movements with a
  b/f + additions − repayments = c/f check.
- **Tests**: group benchmark sets (37.5th–62.5th percentile with PERCENTILE.INC, mid-point median, optional OM→FCMU
  conversion), royalty, management fee mark-up, intercompany loan interest vs Bank Negara ALR.
- **Benchmarking**: local comparables, arm's length range, tested party position and indicative adjustment to median.
- **Review**: AI review of a drafted section against the client year's facts.
- **Word draft**: AI-drafted narrative (from the prior-year TPD and group template uploaded in Sources) and a Word
  report built in the browser (docx), with placeholders highlighted.

- Same sign-in as the other pages (CCTaxLab session). Access: approved staff who can see the TP Documentation
  application in CCTaxLab (Admin → Visibility; its link must contain `ccttransferpricing/tpd`, override with the
  `TPD_PORTAL_URL_MATCH` secret), plus admins. Client years are shared by everyone with access.
- Edge Function `tpd-api` (verify_jwt off; checks the CCTaxLab token itself): `me`, `list`, `save` (refuses to
  overwrite another person's newer save), `delete`, `files`, `file_put`, `file_text`, `file_delete`, `ai` (Gemini,
  same `GEMINI_API_KEY` / `GEMINI_MODEL` secrets as `tnmm-api`).
- Tables `tpd_jobs` and `tpd_files`; schema in `tpd/setup.sql`. No client data is stored in this repository.
- Standalone folder (not part of `build.py`). `calc.js` holds the calculations, `docgen.js` the Word layout;
  pdf.js, mammoth and docx are kept in `tpd/vendor/`, SheetJS loads from cdnjs.
