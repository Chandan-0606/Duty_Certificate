# MSBTE / CWIT Duty Certificate Generator

Offline-ready web dashboard for generating, previewing, batch-managing, and exporting MSBTE Practical/Oral **Duty Certificates** with the official Cusrow Wadia Institute of Technology (CWIT) letterhead.

**Live App (GitHub Pages):** https://chandan-0606.github.io/Duty_Certificate/

## Features
- **Form & Live A4 Preview**: Fill person details with quick presets, recent-entry autocomplete, and lockable common fields (Office Order No., Dates, Times, Place).
- **Working Table**: Spreadsheet-style inline editable table for multi-person data entry, Excel/CSV paste import, CSV export, row duplication, and selective batch export.
- **Direct Vector PDF Export (`Download .PDF`)**: Generates clean single or multi-page A4 PDFs offline without needing the print dialog.
- **Word Export (`Download .DOCX`)**: Generates formatted single or multi-page `.docx` files with the embedded CWIT crest logo and double-rule letterhead.
- **Print Support (`Print`)**: Exact A4 print styling (`@page { size: A4 portrait; margin: 0; }`).

## Running Locally
1. Double-click `Open Duty Certificate Generator.bat`, **or**
2. Run:
   ```bash
   node server.js
   ```
   and open http://localhost:3456/ in your browser.
