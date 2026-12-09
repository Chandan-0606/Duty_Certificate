(() => {
  "use strict";

  const STORAGE_KEYS = {
    DRAFT: "dcg_draft_v2",
    BATCH: "dcg_batch_v1",
    FORMAT: "dcg_format_v2",
    HISTORY: "dcg_history_v1"
  };

  const SAMPLE_ENTRY = {
    salutationMode: "Mr./Mrs./Miss",
    fullName: "Arun Z. Raykar",
    designation: "Lecturer",
    institute: "SRCOE, Lonikand, Pune",
    insttCode: "1685",
    orderNo: "CWIT / DEC00008 / W-2026 / APP / 572 / 3",
    orderDate: "24/11/2026",
    workedAs: "Evaluator and Moderator",
    fromTime: "08:00",
    fromAmPm: "AM",
    fromDate: "30/11/2026",
    toTime: "05:00",
    toAmPm: "PM",
    toDate: "30/11/2026",
    place: "",
    certDate: ""
  };

  const DEFAULT_FORMAT = {
    font: "Times New Roman",
    fontSize: 12,
    lineHeight: 1.75,
    instLabel: "MSBTE Instt. Code No.",
    topMargin: 14,
    signSpace: 24,
    certTitle: "Duty Certificate",
    signTitle: "Signature of Principal / Chief Officer in Charge",
    showLetterhead: true,
    boldValues: false,
    boldTitle: true,
    underlineBlank: true
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const formFields = [
    "salutationMode",
    "fullName",
    "designation",
    "institute",
    "insttCode",
    "orderNo",
    "orderDate",
    "workedAs",
    "fromTime",
    "fromAmPm",
    "fromDate",
    "toTime",
    "toAmPm",
    "toDate",
    "place",
    "certDate"
  ];

  let batch = [];
  let selectedRows = new Set();
  let workspaceMode = "form"; // "form" | "table"
  let formatSettings = { ...DEFAULT_FORMAT };
  let previewMode = "single"; // "single" | "batch"
  let historyData = { names: [], institutes: [], codes: [], orders: [] };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function showStatus(msg) {
    const el = $("statusMessage");
    el.textContent = msg;
    clearTimeout(showStatus._t);
    showStatus._t = setTimeout(() => {
      el.textContent = "";
    }, 3200);
  }

  // Convert YYYY-MM-DD <-> DD/MM/YYYY
  function isoToDisplay(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function displayToIso(str) {
    const m = String(str || "").trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!m) return "";
    const d = m[1].padStart(2, "0");
    const mo = m[2].padStart(2, "0");
    return `${m[3]}-${mo}-${d}`;
  }

  function getEntryFromForm() {
    const entry = {};
    for (const key of formFields) {
      entry[key] = $(key).value.trim();
    }
    return entry;
  }

  function setFormFromEntry(entry) {
    for (const key of formFields) {
      if (entry[key] !== undefined) {
        $(key).value = entry[key];
      }
    }
    syncNativePickers();
    saveDraft();
    renderPreview();
  }

  function syncNativePickers() {
    document.querySelectorAll(".native-date-picker").forEach((picker) => {
      const target = $(picker.dataset.for);
      const iso = displayToIso(target.value);
      picker.value = iso || "";
    });
  }

  function saveDraft() {
    localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(getEntryFromForm()));
  }

  function saveBatch(skipTableRender = false) {
    localStorage.setItem(STORAGE_KEYS.BATCH, JSON.stringify(batch));
    updateBatchCounters(skipTableRender);
  }

  function saveFormat() {
    localStorage.setItem(STORAGE_KEYS.FORMAT, JSON.stringify(formatSettings));
  }

  function recordHistory(entry) {
    const pushUnique = (arr, val) => {
      const v = (val || "").trim();
      if (!v) return arr;
      return [v, ...arr.filter((x) => x !== v)].slice(0, 25);
    };
    historyData.names = pushUnique(historyData.names, entry.fullName);
    historyData.institutes = pushUnique(historyData.institutes, entry.institute);
    historyData.codes = pushUnique(historyData.codes, entry.insttCode);
    historyData.orders = pushUnique(historyData.orders, entry.orderNo);
    localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(historyData));
    renderDatalists();
  }

  function renderDatalists() {
    const fillList = (id, items) => {
      const dl = $(id);
      if (!dl) return;
      dl.innerHTML = items.map((v) => `<option value="${escapeHtml(v)}"></option>`).join("");
    };
    fillList("recentNames", historyData.names);
    fillList("recentInstitutes", historyData.institutes);
    fillList("recentCodes", historyData.codes);
    fillList("recentOrders", historyData.orders);
  }

  function getFormatFromControls() {
    return {
      font: $("fmtFont").value,
      fontSize: Number($("fmtFontSize").value) || 12,
      lineHeight: Number($("fmtLineHeight").value) || 1.75,
      instLabel: $("fmtInstLabel").value,
      topMargin: Number($("fmtTopMargin").value) || 14,
      signSpace: Number($("fmtSignSpace").value) || 24,
      certTitle: $("fmtCertTitle").value.trim() || DEFAULT_FORMAT.certTitle,
      signTitle: $("fmtSignTitle").value.trim() || DEFAULT_FORMAT.signTitle,
      showLetterhead: $("fmtShowLetterhead").checked,
      boldValues: $("fmtBoldValues").checked,
      boldTitle: $("fmtBoldTitle").checked,
      underlineBlank: $("fmtUnderlineBlank").checked
    };
  }

  function applyFormatToControls(fmt) {
    $("fmtFont").value = fmt.font;
    $("fmtFontSize").value = String(fmt.fontSize);
    $("fmtLineHeight").value = String(fmt.lineHeight);
    $("fmtInstLabel").value = fmt.instLabel;
    $("fmtTopMargin").value = String(fmt.topMargin);
    $("fmtTopMarginVal").textContent = `${fmt.topMargin} mm`;
    $("fmtSignSpace").value = String(fmt.signSpace);
    $("fmtSignSpaceVal").textContent = `${fmt.signSpace} mm`;
    $("fmtCertTitle").value = fmt.certTitle || DEFAULT_FORMAT.certTitle;
    $("fmtSignTitle").value = fmt.signTitle;
    $("fmtShowLetterhead").checked = fmt.showLetterhead !== false;
    $("fmtBoldValues").checked = !!fmt.boldValues;
    $("fmtBoldTitle").checked = !!fmt.boldTitle;
    $("fmtUnderlineBlank").checked = !!fmt.underlineBlank;
  }

  function formatFillSpan(value, extraClass = "") {
    const trimmed = (value || "").trim();
    if (!trimmed) {
      return `<span class="${extraClass} cert-placeholder-empty">&nbsp;</span>`;
    }
    return `<span class="${extraClass}">${escapeHtml(trimmed)}</span>`;
  }

  function buildCertificateHtml(entry, fmt) {
    const fontCss = fmt.font === "Calibri"
      ? '"Calibri", "Segoe UI", Arial, sans-serif'
      : '"Times New Roman", Times, Georgia, serif';

    const pageStyle = [
      `--cert-font: ${fontCss}`,
      `--cert-font-size: ${fmt.fontSize}pt`,
      `--cert-line-height: ${fmt.lineHeight}`,
      `--cert-top-margin: ${fmt.topMargin}mm`,
      `--cert-sign-space: ${fmt.signSpace}mm`,
      `--cert-value-weight: ${fmt.boldValues ? 700 : 400}`,
      `--cert-title-weight: ${fmt.boldTitle ? 700 : 400}`
    ].join("; ");

    const prefix = entry.salutationMode || "Mr./Mrs./Miss";
    const name = entry.fullName || "";
    const desig = entry.designation || "";
    const inst = entry.institute || "";
    const code = entry.insttCode || "";
    const orderNo = entry.orderNo || "";
    const orderDate = entry.orderDate || "";
    const workedAs = entry.workedAs || "";
    const fromTime = entry.fromTime || "";
    const fromAmPm = entry.fromAmPm || "AM/PM";
    const fromDate = entry.fromDate || "";
    const toTime = entry.toTime || "";
    const toAmPm = entry.toAmPm || "AM/PM";
    const toDate = entry.toDate || "";
    const place = entry.place || "";
    const certDate = entry.certDate || "";

    // Line 1: Name (switches to inline wrap automatically if unusually long)
    const line1Html = name.length <= 40
      ? `<div class="cert-line">
           <span class="cert-label">This is to certify that ${escapeHtml(prefix)}</span>
           ${formatFillSpan(name, "cert-fill")}
         </div>`
      : `<div class="cert-flow">
           This is to certify that ${escapeHtml(prefix)}
           ${formatFillSpan(name, "cert-inline-fill")}
         </div>`;

    // Line 2: Designation & Institute
    const line2Html = (desig.length <= 20 && inst.length <= 36)
      ? `<div class="cert-line">
           <span class="cert-label">Designation</span>
           ${formatFillSpan(desig, "cert-fill-fixed")}
           <span class="cert-label">of Institute</span>
           ${formatFillSpan(inst, "cert-fill")}
         </div>`
      : `<div class="cert-flow">
           Designation ${formatFillSpan(desig, "cert-inline-fill")}
           of Institute ${formatFillSpan(inst, "cert-inline-fill")}
         </div>`;

    // Lines 3-4: Code & Official Assignment text
    const line3Html = `<div class="cert-flow">
      ${escapeHtml(fmt.instLabel)} ${formatFillSpan(code, "cert-inline-box")}
      has attended this Institute in respect of official assignment of MSBTE as per MSBTE/RBTE/POLYTECHNIC Office Order
    </div>`;

    // Line 5: Office Order No.
    const line4Html = orderNo.length <= 64
      ? `<div class="cert-line">
           <span class="cert-label">No.</span>
           ${formatFillSpan(orderNo, "cert-fill")}
         </div>`
      : `<div class="cert-flow">
           No. ${formatFillSpan(orderNo, "cert-inline-fill")}
         </div>`;

    // Line 6: Order Dated & Worked As
    const line5Html = (orderDate.length <= 16 && workedAs.length <= 38)
      ? `<div class="cert-line">
           <span class="cert-label">Dated</span>
           ${formatFillSpan(orderDate, "cert-inline-box date")}
           <span class="cert-label">and worked as</span>
           ${formatFillSpan(workedAs, "cert-fill")}
         </div>`
      : `<div class="cert-flow">
           Dated ${formatFillSpan(orderDate, "cert-inline-box date")}
           and worked as ${formatFillSpan(workedAs, "cert-inline-fill")}
         </div>`;

    // Lines 7-8: From / To Time & Date
    const line6Html = `<div class="cert-flow">
      From ${formatFillSpan(fromTime, "cert-inline-box time")}
      ${escapeHtml(fromAmPm)} of Date ${formatFillSpan(fromDate, "cert-inline-box date")}
      To ${formatFillSpan(toTime, "cert-inline-box time")}
      ${escapeHtml(toAmPm)} of Date ${formatFillSpan(toDate, "cert-inline-box date")}
    </div>`;

    const placeHasVal = place.trim().length > 0;
    const certDateHasVal = certDate.trim().length > 0;
    const placeClass = (placeHasVal || fmt.underlineBlank) ? "cert-footer-fill underlined" : "cert-footer-fill";
    const dateClass = (certDateHasVal || fmt.underlineBlank) ? "cert-footer-fill underlined" : "cert-footer-fill";

    const logoSrc = (window.CWIT_LOGO && window.CWIT_LOGO.pngBase64)
      ? `data:image/png;base64,${window.CWIT_LOGO.pngBase64}`
      : "CWIT-logo-1.png";

    const letterheadHtml = fmt.showLetterhead !== false
      ? `<header class="cert-letterhead">
          <div class="cert-lh-top">
            <img class="cert-lh-logo" src="${logoSrc}" alt="CWIT Logo" />
            <p class="cert-lh-society">MODERN EDUCATION SOCIETY&rsquo;S</p>
            <p class="cert-lh-college">CUSROW WADIA INSTITUTE OF TECHNOLOGY,</p>
            <p class="cert-lh-city">PUNE &ndash; 411 001</p>
            <p class="cert-lh-contact">TEL. (020) 26164814, FAX: (020) 26161310.</p>
            <p class="cert-lh-contact"><strong>E-mail</strong>: cwitpune1@gmail.com / <strong>Website</strong> : www.cwit.mespune.org</p>
          </div>
          <div class="cert-lh-double-rule"></div>
        </header>`
      : "";

    const certHeading = fmt.certTitle || "Duty Certificate";

    return `
      <article class="certificate-page" style="${pageStyle}">
        ${letterheadHtml}
        <h2 class="cert-title">${escapeHtml(certHeading)}</h2>
        <div class="cert-body">
          ${line1Html}
          ${line2Html}
          ${line3Html}
          ${line4Html}
          ${line5Html}
          ${line6Html}
        </div>
        <footer class="cert-footer">
          <div class="cert-place-date-group">
            <div class="cert-place-row">
              <span>Place:</span>
              ${placeHasVal
                ? `<span class="${placeClass}">${escapeHtml(place)}</span>`
                : (fmt.underlineBlank ? `<span class="${placeClass} cert-placeholder-empty">&nbsp;</span>` : "")}
            </div>
            <div class="cert-date-row">
              <span>Date:</span>
              ${certDateHasVal
                ? `<span class="${dateClass}">${escapeHtml(certDate)}</span>`
                : (fmt.underlineBlank ? `<span class="${dateClass} cert-placeholder-empty">&nbsp;</span>` : "")}
            </div>
          </div>
          <div class="cert-signature-row">
            <div class="cert-signature-block">${escapeHtml(fmt.signTitle)}</div>
          </div>
        </footer>
      </article>
    `;
  }

  function renderPreview() {
    const printArea = $("printArea");
    if (previewMode === "batch") {
      if (batch.length === 0) {
        printArea.innerHTML = `<div class="empty-state no-print" style="max-width:420px;margin-top:40px;background:#fff;">
          Your batch queue is empty. Switch to <strong>Current Certificate</strong> or click <strong>+ Add to Batch</strong> to queue certificates.
        </div>`;
        return;
      }
      printArea.innerHTML = batch.map((entry) => buildCertificateHtml(entry, formatSettings)).join("");
    } else {
      const current = getEntryFromForm();
      printArea.innerHTML = buildCertificateHtml(current, formatSettings);
    }
  }

  function updateBatchCounters(skipTableRender = false) {
    const count = String(batch.length);
    $("batchCountBadge").textContent = count;
    $("tabBatchCount").textContent = count;
    $("previewBatchCount").textContent = count;
    $("tableCountBadge").textContent = count;
    renderBatchList();
    if (!skipTableRender) {
      renderWorkingTable();
    } else {
      updateTableSelectionInfo();
    }
  }

  function renderBatchList() {
    const listEl = $("batchList");
    if (batch.length === 0) {
      listEl.innerHTML = `<div class="empty-state">No certificates in batch yet. Fill the form and click <strong>+ Add to Batch</strong>.</div>`;
      return;
    }

    listEl.innerHTML = batch.map((item, idx) => {
      const name = item.fullName || "(Unnamed)";
      const sub = [item.designation, item.institute, item.fromDate].filter(Boolean).join(" • ");
      return `
        <div class="batch-item" data-index="${idx}">
          <div class="batch-item-info">
            <div class="batch-item-title">${idx + 1}. ${escapeHtml(name)}</div>
            <div class="batch-item-sub">${escapeHtml(sub || "No details")}</div>
          </div>
          <div class="batch-item-actions">
            <button type="button" class="btn btn-xs btn-secondary" data-action="load" data-index="${idx}" title="Load into form to edit">Edit</button>
            <button type="button" class="btn btn-xs btn-danger-ghost" data-action="delete" data-index="${idx}" title="Remove from batch">&times;</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function setWorkspaceMode(mode) {
    workspaceMode = mode;
    const isTable = mode === "table";
    $("mainWorkspace").hidden = isTable;
    $("tableWorkspace").hidden = !isTable;
    $("btnModeForm").classList.toggle("active", !isTable);
    $("btnModeForm").setAttribute("aria-selected", String(!isTable));
    $("btnModeTable").classList.toggle("active", isTable);
    $("btnModeTable").setAttribute("aria-selected", String(isTable));
    if (isTable) {
      renderWorkingTable();
    }
  }

  function getTableTargetEntries() {
    const indices = selectedRows.size > 0
      ? [...selectedRows].filter((i) => i >= 0 && i < batch.length).sort((a, b) => a - b)
      : batch.map((_, i) => i);
    return indices.map((i) => batch[i]);
  }

  function updateTableSelectionInfo() {
    const validSelected = [...selectedRows].filter((i) => i >= 0 && i < batch.length).length;
    const total = batch.length;
    const infoEl = $("tblSelectionInfo");
    if (infoEl) {
      infoEl.textContent = validSelected > 0
        ? `${validSelected} of ${total} selected`
        : `${total} row${total === 1 ? "" : "s"}`;
    }
    const selectAllEl = $("tblSelectAll");
    if (selectAllEl) {
      selectAllEl.checked = total > 0 && validSelected === total;
      selectAllEl.indeterminate = validSelected > 0 && validSelected < total;
    }
  }

  function buildAmPmSelectHtml(field, idx, currentVal) {
    const val = currentVal || "AM/PM";
    const opts = ["AM", "PM", "AM/PM"].map((opt) =>
      `<option value="${opt}"${val === opt ? " selected" : ""}>${opt}</option>`
    ).join("");
    return `<select data-row="${idx}" data-field="${field}">${opts}</select>`;
  }

  function buildPrefixSelectHtml(idx, currentVal) {
    const val = currentVal || "Mr./Mrs./Miss";
    const opts = ["Mr./Mrs./Miss", "Mr.", "Mrs.", "Miss", "Dr.", "Prof."].map((opt) =>
      `<option value="${escapeHtml(opt)}"${val === opt ? " selected" : ""}>${escapeHtml(opt)}</option>`
    ).join("");
    return `<select data-row="${idx}" data-field="salutationMode">${opts}</select>`;
  }

  function renderWorkingTable() {
    const tbody = $("workingTableBody");
    if (!tbody) return;

    // Clean stale selections
    for (const idx of [...selectedRows]) {
      if (idx < 0 || idx >= batch.length) selectedRows.delete(idx);
    }

    if (batch.length === 0) {
      tbody.innerHTML = `<tr><td colspan="19" style="padding:28px;text-align:center;color:#64748b;">
        No rows in Working Table yet. Click <strong>+ Add Row</strong> or <strong>Paste Excel / CSV</strong> above to get started.
      </td></tr>`;
      updateTableSelectionInfo();
      return;
    }

    tbody.innerHTML = batch.map((row, idx) => {
      const checked = selectedRows.has(idx);
      return `
        <tr data-row="${idx}" class="${checked ? "row-selected" : ""}">
          <td class="col-check"><input type="checkbox" class="tbl-row-check" data-row="${idx}" ${checked ? "checked" : ""} /></td>
          <td class="col-num">${idx + 1}</td>
          <td class="col-prefix">${buildPrefixSelectHtml(idx, row.salutationMode)}</td>
          <td class="col-name"><input type="text" data-row="${idx}" data-field="fullName" value="${escapeHtml(row.fullName)}" placeholder="Full Name" list="recentNames" /></td>
          <td class="col-desig"><input type="text" data-row="${idx}" data-field="designation" value="${escapeHtml(row.designation)}" placeholder="Designation" list="designationList" /></td>
          <td class="col-inst"><input type="text" data-row="${idx}" data-field="institute" value="${escapeHtml(row.institute)}" placeholder="Institute Name" list="recentInstitutes" /></td>
          <td class="col-code"><input type="text" data-row="${idx}" data-field="insttCode" value="${escapeHtml(row.insttCode)}" placeholder="Code" list="recentCodes" /></td>
          <td class="col-worked"><input type="text" data-row="${idx}" data-field="workedAs" value="${escapeHtml(row.workedAs)}" placeholder="Worked As" list="workedAsList" /></td>
          <td class="col-order"><input type="text" data-row="${idx}" data-field="orderNo" value="${escapeHtml(row.orderNo)}" placeholder="Office Order No." list="recentOrders" /></td>
          <td class="col-date"><input type="text" data-row="${idx}" data-field="orderDate" value="${escapeHtml(row.orderDate)}" placeholder="DD/MM/YYYY" /></td>
          <td class="col-time"><input type="text" data-row="${idx}" data-field="fromTime" value="${escapeHtml(row.fromTime)}" placeholder="08:00" /></td>
          <td class="col-ampm">${buildAmPmSelectHtml("fromAmPm", idx, row.fromAmPm)}</td>
          <td class="col-date"><input type="text" data-row="${idx}" data-field="fromDate" value="${escapeHtml(row.fromDate)}" placeholder="DD/MM/YYYY" /></td>
          <td class="col-time"><input type="text" data-row="${idx}" data-field="toTime" value="${escapeHtml(row.toTime)}" placeholder="05:00" /></td>
          <td class="col-ampm">${buildAmPmSelectHtml("toAmPm", idx, row.toAmPm)}</td>
          <td class="col-date"><input type="text" data-row="${idx}" data-field="toDate" value="${escapeHtml(row.toDate)}" placeholder="DD/MM/YYYY" /></td>
          <td class="col-place"><input type="text" data-row="${idx}" data-field="place" value="${escapeHtml(row.place)}" placeholder="Place" /></td>
          <td class="col-date"><input type="text" data-row="${idx}" data-field="certDate" value="${escapeHtml(row.certDate)}" placeholder="DD/MM/YYYY" /></td>
          <td class="col-actions sticky-right">
            <div class="tbl-row-actions">
              <button type="button" class="btn btn-xs btn-primary" data-tbl-action="pdf" data-row="${idx}" title="Download PDF for this person">PDF</button>
              <button type="button" class="btn btn-xs btn-secondary" data-tbl-action="docx" data-row="${idx}" title="Download Word DOCX for this person">DOCX</button>
              <button type="button" class="btn btn-xs btn-secondary" data-tbl-action="view" data-row="${idx}" title="Open in Form &amp; Preview">View</button>
              <button type="button" class="btn btn-xs btn-ghost" data-tbl-action="dup" data-row="${idx}" title="Duplicate row">Dup</button>
              <button type="button" class="btn btn-xs btn-danger-ghost" data-tbl-action="del" data-row="${idx}" title="Delete row">&times;</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

    updateTableSelectionInfo();
  }

  function importRowsToBatch(rawText, hasHeader) {
    let rows = parseDelimitedText(rawText);
    if (hasHeader && rows.length > 0) {
      rows = rows.slice(1);
    }
    if (rows.length === 0) return 0;

    const base = batch.length > 0 ? batch[batch.length - 1] : getEntryFromForm();
    let imported = 0;
    for (const r of rows) {
      const name = (r[0] || "").trim();
      if (!name) continue;
      const entry = {
        salutationMode: base.salutationMode || "Mr./Mrs./Miss",
        fullName: name,
        designation: r[1] || base.designation,
        institute: r[2] || base.institute,
        insttCode: r[3] || base.insttCode,
        workedAs: r[4] || base.workedAs,
        orderNo: r[5] || base.orderNo,
        orderDate: r[6] || base.orderDate,
        fromTime: r[7] || base.fromTime,
        fromAmPm: r[8] || base.fromAmPm,
        fromDate: r[9] || base.fromDate,
        toTime: r[10] || base.toTime,
        toAmPm: r[11] || base.toAmPm,
        toDate: r[12] || r[9] || base.toDate,
        place: r[13] !== undefined && r[13] !== "" ? r[13] : base.place,
        certDate: r[14] !== undefined && r[14] !== "" ? r[14] : base.certDate
      };
      recordHistory(entry);
      batch.push(entry);
      imported++;
    }
    saveBatch();
    return imported;
  }

  function exportEntriesToCsv(entries) {
    const csvCell = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const header = "Name,Designation,Institute,InsttCode,WorkedAs,OrderNo,OrderDate,FromTime,FromAMPM,FromDate,ToTime,ToAMPM,ToDate,Place,CertDate";
    const lines = entries.map((e) => [
      e.fullName, e.designation, e.institute, e.insttCode, e.workedAs,
      e.orderNo, e.orderDate, e.fromTime, e.fromAmPm, e.fromDate,
      e.toTime, e.toAmPm, e.toDate, e.place, e.certDate
    ].map(csvCell).join(","));
    return [header, ...lines].join("\r\n") + "\r\n";
  }

  function downloadPdfForEntries(entries) {
    if (typeof window.exportDutyCertificatesToPdf !== "function") {
      alert("PDF exporter script not loaded.");
      return;
    }
    if (entries.length === 0) {
      alert("Nothing to export.");
      return;
    }
    entries.forEach(recordHistory);
    const blob = window.exportDutyCertificatesToPdf(entries, formatSettings);
    const filename = entries.length === 1
      ? makeSafeFilename(entries[0].fullName || "Duty_Certificate") + ".pdf"
      : `Duty_Certificates_Batch_${entries.length}.pdf`;
    triggerDownload(blob, filename);
    showStatus(`Downloaded ${filename}`);
  }

  function downloadDocxForEntries(entries) {
    if (typeof window.exportDutyCertificatesToDocx !== "function") {
      alert("DOCX exporter script not loaded.");
      return;
    }
    if (entries.length === 0) {
      alert("Nothing to export.");
      return;
    }
    entries.forEach(recordHistory);
    const blob = window.exportDutyCertificatesToDocx(entries, formatSettings);
    const filename = entries.length === 1
      ? makeSafeFilename(entries[0].fullName || "Duty_Certificate") + ".docx"
      : `Duty_Certificates_Batch_${entries.length}.docx`;
    triggerDownload(blob, filename);
    showStatus(`Downloaded ${filename}`);
  }

  function printEntries(entries) {
    if (entries.length === 0) {
      alert("Nothing to print.");
      return;
    }
    entries.forEach(recordHistory);
    $("printArea").innerHTML = entries.map((entry) => buildCertificateHtml(entry, formatSettings)).join("");
    window.print();
    renderPreview();
  }
  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
  }

  function setPreviewMode(mode) {
    previewMode = mode;
    $("btnViewSingle").classList.toggle("active", mode === "single");
    $("btnViewBatch").classList.toggle("active", mode === "batch");
    renderPreview();
  }

  // Parse CSV or Excel TSV rows
  function parseDelimitedText(text) {
    const lines = text
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);

    if (lines.length === 0) return [];

    // Auto-detect tab vs comma
    const delimiter = lines[0].includes("\t") ? "\t" : ",";

    return lines.map((line) => {
      if (delimiter === "\t") {
        return line.split("\t").map((c) => c.trim());
      }
      const cols = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === "," && !inQuotes) {
          cols.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cols.push(cur.trim());
      return cols;
    });
  }

  function clearPersonFields() {
    const keepOrder = $("lockOrder").checked;
    const keepSchedule = $("lockSchedule").checked;
    const keepFooter = $("lockFooter").checked;

    $("fullName").value = "";
    $("designation").value = "";
    $("institute").value = "";
    $("insttCode").value = "";
    $("workedAs").value = "";

    if (!keepOrder) {
      $("orderNo").value = "";
      $("orderDate").value = "";
    }
    if (!keepSchedule) {
      $("fromTime").value = "";
      $("fromDate").value = "";
      $("toTime").value = "";
      $("toDate").value = "";
    }
    if (!keepFooter) {
      $("place").value = "";
      $("certDate").value = "";
    }

    syncNativePickers();
    saveDraft();
    renderPreview();
    setPreviewMode("single");
    $("fullName").focus();
    showStatus("Ready for next person");
  }

  function wireEvents() {
    // Prevent accidental form submission
    $("certForm").addEventListener("submit", (e) => e.preventDefault());

    // Live input listeners
    formFields.forEach((id) => {
      const el = $(id);
      el.addEventListener("input", () => {
        if (id === "fromDate" && $("syncToDate").checked) {
          $("toDate").value = $("fromDate").value;
        }
        syncNativePickers();
        saveDraft();
        if (previewMode === "single") renderPreview();
      });
      el.addEventListener("change", () => {
        if (id === "fromDate" && $("syncToDate").checked) {
          $("toDate").value = $("fromDate").value;
        }
        syncNativePickers();
        saveDraft();
        if (previewMode === "single") renderPreview();
      });
    });

    // Native date picker -> DD/MM/YYYY text field
    document.querySelectorAll(".native-date-picker").forEach((picker) => {
      picker.addEventListener("change", () => {
        const target = $(picker.dataset.for);
        const formatted = isoToDisplay(picker.value);
        if (formatted) {
          target.value = formatted;
          if (picker.dataset.for === "fromDate" && $("syncToDate").checked) {
            $("toDate").value = formatted;
          }
          saveDraft();
          if (previewMode === "single") renderPreview();
        }
      });
    });

    // Quick chips
    document.querySelectorAll(".chip-row").forEach((row) => {
      const targetId = row.dataset.target;
      row.querySelectorAll(".chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          $(targetId).value = chip.textContent.trim();
          saveDraft();
          if (previewMode === "single") renderPreview();
        });
      });
    });

    // Today button for certificate date
    $("btnTodayDate").addEventListener("click", () => {
      const now = new Date();
      const d = String(now.getDate()).padStart(2, "0");
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const y = now.getFullYear();
      $("certDate").value = `${d}/${m}/${y}`;
      syncNativePickers();
      saveDraft();
      if (previewMode === "single") renderPreview();
    });

    // Workspace mode switcher
    $("btnModeForm").addEventListener("click", () => setWorkspaceMode("form"));
    $("btnModeTable").addEventListener("click", () => setWorkspaceMode("table"));

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Preview mode pills
    $("btnViewSingle").addEventListener("click", () => setPreviewMode("single"));
    $("btnViewBatch").addEventListener("click", () => setPreviewMode("batch"));

    // Zoom
    $("zoomSelect").addEventListener("change", () => {
      $("printArea").style.zoom = $("zoomSelect").value;
    });

    // Header actions
    $("btnLoadSample").addEventListener("click", () => {
      setFormFromEntry(SAMPLE_ENTRY);
      setPreviewMode("single");
      showStatus("Sample data loaded");
    });

    $("btnClearPerson").addEventListener("click", clearPersonFields);

    $("btnAddToBatch").addEventListener("click", () => {
      const entry = getEntryFromForm();
      if (!entry.fullName) {
        alert("Please enter the person's Full Name before adding to batch.");
        $("fullName").focus();
        return;
      }
      recordHistory(entry);
      batch.push(entry);
      saveBatch();
      showStatus(`Added "${entry.fullName}" to batch (${batch.length})`);
    });

    // Batch item actions
    $("batchList").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      const action = btn.dataset.action;
      if (action === "delete") {
        batch.splice(idx, 1);
        saveBatch();
        if (previewMode === "batch") renderPreview();
      } else if (action === "load") {
        setFormFromEntry(batch[idx]);
        switchTab("form");
        setPreviewMode("single");
        showStatus(`Loaded #${idx + 1} into form`);
      }
    });

    $("btnPreviewBatch").addEventListener("click", () => setPreviewMode("batch"));

    $("btnClearBatch").addEventListener("click", () => {
      if (batch.length === 0) return;
      if (!confirm(`Remove all ${batch.length} certificates from the batch queue?`)) return;
      batch = [];
      saveBatch();
      if (previewMode === "batch") renderPreview();
      showStatus("Batch cleared");
    });

    // Bulk import
    $("btnImportBulk").addEventListener("click", () => {
      const raw = $("bulkPasteInput").value.trim();
      if (!raw) {
        alert("Please paste rows from Excel or CSV first.");
        return;
      }
      let rows = parseDelimitedText(raw);
      if ($("bulkHasHeader").checked && rows.length > 0) {
        rows = rows.slice(1);
      }
      if (rows.length === 0) {
        alert("No data rows found to import.");
        return;
      }
      const base = getEntryFromForm();
      let imported = 0;
      for (const r of rows) {
        const name = (r[0] || "").trim();
        if (!name) continue;
        const entry = {
          salutationMode: base.salutationMode || "Mr./Mrs./Miss",
          fullName: name,
          designation: r[1] || base.designation,
          institute: r[2] || base.institute,
          insttCode: r[3] || base.insttCode,
          workedAs: r[4] || base.workedAs,
          orderNo: r[5] || base.orderNo,
          orderDate: r[6] || base.orderDate,
          fromTime: r[7] || base.fromTime,
          fromAmPm: r[8] || base.fromAmPm,
          fromDate: r[9] || base.fromDate,
          toTime: r[10] || base.toTime,
          toAmPm: r[11] || base.toAmPm,
          toDate: r[12] || r[9] || base.toDate,
          place: r[13] !== undefined && r[13] !== "" ? r[13] : base.place,
          certDate: r[14] !== undefined && r[14] !== "" ? r[14] : base.certDate
        };
        recordHistory(entry);
        batch.push(entry);
        imported++;
      }
      saveBatch();
      $("bulkPasteInput").value = "";
      setPreviewMode("batch");
      showStatus(`Imported ${imported} certificate(s) to batch`);
    });

    $("btnDownloadCsvTemplate").addEventListener("click", () => {
      const header = "Name,Designation,Institute,InsttCode,WorkedAs,OrderNo,OrderDate,FromTime,FromAMPM,FromDate,ToTime,ToAMPM,ToDate,Place,CertDate";
      const sample = `"Arun Z. Raykar","Lecturer","SRCOE, Lonikand, Pune","1685","Evaluator and Moderator","CWIT / DEC00008 / W-2026 / APP / 572 / 3","24/11/2026","08:00","AM","30/11/2026","05:00","PM","30/11/2026","Pune",""`;
      const blob = new Blob([header + "\r\n" + sample + "\r\n"], { type: "text/csv;charset=utf-8" });
      triggerDownload(blob, "Duty_Certificate_Batch_Template.csv");
    });

    // Format controls
    [
      "fmtFont",
      "fmtFontSize",
      "fmtLineHeight",
      "fmtInstLabel",
      "fmtTopMargin",
      "fmtSignSpace",
      "fmtCertTitle",
      "fmtSignTitle",
      "fmtShowLetterhead",
      "fmtBoldValues",
      "fmtBoldTitle",
      "fmtUnderlineBlank"
    ].forEach((id) => {
      const el = $(id);
      const evt = el.type === "range" || el.type === "text" ? "input" : "change";
      el.addEventListener(evt, () => {
        formatSettings = getFormatFromControls();
        $("fmtTopMarginVal").textContent = `${formatSettings.topMargin} mm`;
        $("fmtSignSpaceVal").textContent = `${formatSettings.signSpace} mm`;
        saveFormat();
        renderPreview();
      });
    });

    $("btnResetFormat").addEventListener("click", () => {
      formatSettings = { ...DEFAULT_FORMAT };
      applyFormatToControls(formatSettings);
      saveFormat();
      renderPreview();
      showStatus("Format reset to defaults");
    });

    // Working Table inline editing
    $("workingTableBody").addEventListener("input", (e) => {
      const el = e.target;
      if (el.dataset && el.dataset.row !== undefined && el.dataset.field) {
        const idx = Number(el.dataset.row);
        if (batch[idx]) {
          batch[idx][el.dataset.field] = el.value;
          saveBatch(true);
        }
      }
    });

    $("workingTableBody").addEventListener("change", (e) => {
      const el = e.target;
      if (el.classList.contains("tbl-row-check")) {
        const idx = Number(el.dataset.row);
        if (el.checked) selectedRows.add(idx);
        else selectedRows.delete(idx);
        const tr = el.closest("tr");
        if (tr) tr.classList.toggle("row-selected", el.checked);
        updateTableSelectionInfo();
        return;
      }
      if (el.dataset && el.dataset.row !== undefined && el.dataset.field) {
        const idx = Number(el.dataset.row);
        if (batch[idx]) {
          batch[idx][el.dataset.field] = el.value;
          saveBatch(true);
        }
      }
    });

    // Working Table row buttons
    $("workingTableBody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-tbl-action]");
      if (!btn) return;
      const idx = Number(btn.dataset.row);
      const act = btn.dataset.tblAction;
      if (!batch[idx]) return;

      if (act === "pdf") {
        downloadPdfForEntries([batch[idx]]);
      } else if (act === "docx") {
        downloadDocxForEntries([batch[idx]]);
      } else if (act === "view") {
        setFormFromEntry(batch[idx]);
        setPreviewMode("single");
        setWorkspaceMode("form");
        showStatus(`Viewing #${idx + 1}: ${batch[idx].fullName || "Certificate"}`);
      } else if (act === "dup") {
        batch.splice(idx + 1, 0, { ...batch[idx] });
        selectedRows.clear();
        saveBatch();
      } else if (act === "del") {
        batch.splice(idx, 1);
        selectedRows.clear();
        saveBatch();
      }
    });

    $("tblSelectAll").addEventListener("change", (e) => {
      selectedRows.clear();
      if (e.target.checked) {
        batch.forEach((_, idx) => selectedRows.add(idx));
      }
      renderWorkingTable();
    });

    $("btnTblAddRow").addEventListener("click", () => {
      const template = batch.length > 0 ? batch[batch.length - 1] : getEntryFromForm();
      const newRow = {
        salutationMode: template.salutationMode || "Mr./Mrs./Miss",
        fullName: "",
        designation: "",
        institute: "",
        insttCode: "",
        workedAs: template.workedAs || "",
        orderNo: template.orderNo || "",
        orderDate: template.orderDate || "",
        fromTime: template.fromTime || "08:00",
        fromAmPm: template.fromAmPm || "AM",
        fromDate: template.fromDate || "",
        toTime: template.toTime || "05:00",
        toAmPm: template.toAmPm || "PM",
        toDate: template.toDate || "",
        place: template.place || "",
        certDate: template.certDate || ""
      };
      batch.push(newRow);
      saveBatch();
      const newIdx = batch.length - 1;
      const nameInput = document.querySelector(`#workingTableBody input[data-row="${newIdx}"][data-field="fullName"]`);
      if (nameInput) nameInput.focus();
    });

    $("btnTblAddFromForm").addEventListener("click", () => {
      const entry = getEntryFromForm();
      recordHistory(entry);
      batch.push(entry);
      saveBatch();
    });

    $("btnTblFillCommon").addEventListener("click", () => {
      if (batch.length < 2) {
        alert("Need at least 2 rows to copy common fields from Row 1.");
        return;
      }
      const first = batch[0];
      for (let i = 1; i < batch.length; i++) {
        batch[i].orderNo = first.orderNo;
        batch[i].orderDate = first.orderDate;
        batch[i].fromTime = first.fromTime;
        batch[i].fromAmPm = first.fromAmPm;
        batch[i].fromDate = first.fromDate;
        batch[i].toTime = first.toTime;
        batch[i].toAmPm = first.toAmPm;
        batch[i].toDate = first.toDate;
        batch[i].place = first.place;
        batch[i].certDate = first.certDate;
      }
      saveBatch();
      showStatus("Copied Row 1 order & schedule to all rows");
    });

    $("btnTblToggleImport").addEventListener("click", () => {
      $("tblImportDrawer").hidden = !$("tblImportDrawer").hidden;
    });
    $("btnTblCancelImport").addEventListener("click", () => {
      $("tblImportDrawer").hidden = true;
    });
    $("btnTblUploadCsv").addEventListener("click", () => $("tblCsvFile").click());
    $("tblCsvFile").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $("tblBulkInput").value = String(reader.result || "");
      };
      reader.readAsText(file);
      e.target.value = "";
    });
    $("btnTblDownloadTemplate").addEventListener("click", () => {
      const header = "Name,Designation,Institute,InsttCode,WorkedAs,OrderNo,OrderDate,FromTime,FromAMPM,FromDate,ToTime,ToAMPM,ToDate,Place,CertDate";
      const sample = `"Arun Z. Raykar","Lecturer","SRCOE, Lonikand, Pune","1685","Evaluator and Moderator","CWIT / DEC00008 / W-2026 / APP / 572 / 3","24/11/2026","08:00","AM","30/11/2026","05:00","PM","30/11/2026","Pune",""`;
      triggerDownload(new Blob([header + "\r\n" + sample + "\r\n"], { type: "text/csv;charset=utf-8" }), "Duty_Certificate_Batch_Template.csv");
    });
    $("btnTblRunImport").addEventListener("click", () => {
      const raw = $("tblBulkInput").value.trim();
      if (!raw) {
        alert("Please paste rows or upload a CSV file first.");
        return;
      }
      const imported = importRowsToBatch(raw, $("tblBulkHasHeader").checked);
      if (imported === 0) {
        alert("No valid rows found.");
        return;
      }
      $("tblBulkInput").value = "";
      $("tblImportDrawer").hidden = true;
      showStatus(`Imported ${imported} row(s)`);
    });

    $("btnTblExportCsv").addEventListener("click", () => {
      if (batch.length === 0) {
        alert("Working Table is empty.");
        return;
      }
      const csv = exportEntriesToCsv(batch);
      triggerDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), "Duty_Certificates_Table.csv");
    });

    $("btnTblClear").addEventListener("click", () => {
      if (batch.length === 0) return;
      if (!confirm(`Clear all ${batch.length} rows from the Working Table?`)) return;
      batch = [];
      selectedRows.clear();
      saveBatch();
    });

    $("btnTblPreviewBatch").addEventListener("click", () => {
      setPreviewMode("batch");
      setWorkspaceMode("form");
    });
    $("btnTblDownloadPdf").addEventListener("click", () => downloadPdfForEntries(getTableTargetEntries()));
    $("btnTblDownloadDocx").addEventListener("click", () => downloadDocxForEntries(getTableTargetEntries()));
    $("btnTblPrint").addEventListener("click", () => printEntries(getTableTargetEntries()));

    // Print
    $("btnPrint").addEventListener("click", () => {
      const entries = workspaceMode === "table"
        ? getTableTargetEntries()
        : (previewMode === "batch" ? batch : [getEntryFromForm()]);
      printEntries(entries);
    });

    // Download .DOCX
    $("btnDownloadDocx").addEventListener("click", () => {
      const entries = workspaceMode === "table"
        ? getTableTargetEntries()
        : (previewMode === "batch" ? batch : [getEntryFromForm()]);
      downloadDocxForEntries(entries);
    });

    // Download .PDF
    $("btnDownloadPdf").addEventListener("click", () => {
      const entries = workspaceMode === "table"
        ? getTableTargetEntries()
        : (previewMode === "batch" ? batch : [getEntryFromForm()]);
      downloadPdfForEntries(entries);
    });
  }

  function makeSafeFilename(name) {
    return ("Duty_Certificate_" + name)
      .replace(/[<>:"/\\|?*]+/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function init() {
    formatSettings = { ...DEFAULT_FORMAT, ...safeParse(localStorage.getItem(STORAGE_KEYS.FORMAT), {}) };
    applyFormatToControls(formatSettings);

    const rawBatch = localStorage.getItem(STORAGE_KEYS.BATCH);
    if (rawBatch === null) {
      batch = [{ ...SAMPLE_ENTRY }];
      localStorage.setItem(STORAGE_KEYS.BATCH, JSON.stringify(batch));
    } else {
      batch = safeParse(rawBatch, []);
      if (!Array.isArray(batch)) batch = [];
    }
    updateBatchCounters();

    historyData = {
      names: [],
      institutes: [],
      codes: [],
      orders: [],
      ...safeParse(localStorage.getItem(STORAGE_KEYS.HISTORY), {})
    };
    renderDatalists();

    const savedDraft = safeParse(localStorage.getItem(STORAGE_KEYS.DRAFT), null);
    setFormFromEntry(savedDraft || SAMPLE_ENTRY);

    $("printArea").style.zoom = $("zoomSelect").value;
    wireEvents();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

