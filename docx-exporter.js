(() => {
  "use strict";

  // Precomputed CRC32 table for valid ZIP generation
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function base64ToBytes(b64) {
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(b64, "base64"));
    }
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function createZipBlob(files, mimeType) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.content === "string" ? encoder.encode(file.content) : file.content;
      const crc = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralDirSize = centralParts.reduce((sum, p) => sum + p.length, 0);

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralDirSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: mimeType });
  }

  function xmlEscape(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function runXml(text, opts = {}) {
    const font = opts.font || "Times New Roman";
    const sz = opts.sz || 24;
    const bold = opts.bold ? "<w:b/><w:bCs/>" : "";
    const underline = opts.underline ? '<w:u w:val="single"/>' : "";
    return `<w:r><w:rPr><w:rFonts w:ascii="${xmlEscape(font)}" w:hAnsi="${xmlEscape(font)}" w:cs="${xmlEscape(font)}"/>${bold}${underline}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
  }

  function underlinedTabXml(opts = {}) {
    const font = opts.font || "Times New Roman";
    const sz = opts.sz || 24;
    return `<w:r><w:rPr><w:rFonts w:ascii="${xmlEscape(font)}" w:hAnsi="${xmlEscape(font)}" w:cs="${xmlEscape(font)}"/><w:u w:val="single"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:tab/></w:r>`;
  }

  function logoDrawingXml(docPrId) {
    // 28.5mm x 28.8mm proportional to 400x404 CWIT-logo-1.png (1026000 x 1036260 EMUs)
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251658240" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="1026000" cy="1036260"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${docPrId}" name="CWIT Logo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="CWIT Logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1026000" cy="1036260"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
  }

  function buildLetterheadXml(entry, fmt, hasLogo, pageIdx) {
    const lhFont = "Times New Roman";
    const paras = [];
    const logoRun = hasLogo ? logoDrawingXml(10 + pageIdx) : "";

    const lhInd = '<w:ind w:left="1134"/>';
    paras.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>${lhInd}<w:jc w:val="center"/></w:pPr>${logoRun}${runXml("MODERN EDUCATION SOCIETY’S", { font: lhFont, sz: 24 })}</w:p>`);
    paras.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/>${lhInd}<w:jc w:val="center"/></w:pPr>${runXml("CUSROW WADIA INSTITUTE OF TECHNOLOGY,", { font: lhFont, sz: 28, bold: true })}</w:p>`);
    paras.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>${lhInd}<w:jc w:val="center"/></w:pPr>${runXml("PUNE – 411 001", { font: lhFont, sz: 28, bold: true })}</w:p>`);
    paras.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/>${lhInd}<w:jc w:val="center"/></w:pPr>${runXml("TEL. (020) 26164814, FAX: (020) 26161310.", { font: lhFont, sz: 23 })}</w:p>`);
    paras.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="160" w:line="240" w:lineRule="auto"/>${lhInd}<w:jc w:val="center"/></w:pPr>${runXml("E-mail", { font: lhFont, sz: 23, bold: true })}${runXml(": cwitpune1@gmail.com / ", { font: lhFont, sz: 23 })}${runXml("Website", { font: lhFont, sz: 23, bold: true })}${runXml(" : www.cwit.mespune.org", { font: lhFont, sz: 23 })}</w:p>`);
    paras.push(`<w:p><w:pPr><w:spacing w:before="40" w:after="80" w:line="100" w:lineRule="auto"/><w:pBdr><w:bottom w:val="double" w:sz="8" w:space="4" w:color="000000"/></w:pBdr></w:pPr></w:p>`);

    return paras.join("");
  }

  function padValue(val, minChars = 10) {
    const s = (val || "").trim();
    if (!s) return " ".repeat(minChars);
    return `  ${s}  `;
  }

  function buildCertificateBodyXml(entry, fmt, hasLogo, pageIdx) {
    const font = fmt.font === "Calibri" ? "Calibri" : "Times New Roman";
    const sz = (Number(fmt.fontSize) || 12) * 2;
    const lineVal = Math.round((Number(fmt.lineHeight) || 1.75) * 240);
    const valOpts = { font, sz, bold: !!fmt.boldValues, underline: true };
    const lblOpts = { font, sz, bold: false, underline: false };
    const tabOpts = { font, sz };
    const signSpaceTwips = Math.round((Number(fmt.signSpace) || 24) * 56.693);

    const prefix = entry.salutationMode || "Mr./Mrs./Miss";
    const name = (entry.fullName || "").trim();
    const desig = (entry.designation || "").trim();
    const inst = (entry.institute || "").trim();
    const code = (entry.insttCode || "").trim();
    const orderNo = (entry.orderNo || "").trim();
    const orderDate = (entry.orderDate || "").trim();
    const workedAs = (entry.workedAs || "").trim();
    const fromTime = (entry.fromTime || "").trim();
    const fromAmPm = entry.fromAmPm || "AM/PM";
    const fromDate = (entry.fromDate || "").trim();
    const toTime = (entry.toTime || "").trim();
    const toAmPm = entry.toAmPm || "AM/PM";
    const toDate = (entry.toDate || "").trim();
    const place = (entry.place || "").trim();
    const certDate = (entry.certDate || "").trim();

    const rightTabPos = 9638; // 11906 - 1247 (22mm) - 1021 (18mm)
    const pPrRightTab = `<w:pPr><w:tabs><w:tab w:val="right" w:pos="${rightTabPos}"/></w:tabs><w:spacing w:before="0" w:after="60" w:line="${lineVal}" w:lineRule="auto"/></w:pPr>`;
    const pPrJustify = `<w:pPr><w:spacing w:before="0" w:after="60" w:line="${lineVal}" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr>`;
    const pPrFlow = `<w:pPr><w:spacing w:before="0" w:after="60" w:line="${lineVal}" w:lineRule="auto"/></w:pPr>`;

    const paras = [];

    // CWIT Appointment Order Letterhead
    if (fmt.showLetterhead !== false) {
      paras.push(buildLetterheadXml(entry, fmt, hasLogo, pageIdx));
    }

    // Certificate Heading
    const heading = fmt.certTitle || "Duty Certificate";
    const titleBefore = fmt.showLetterhead !== false ? 260 : 0;
    paras.push(`<w:p><w:pPr><w:spacing w:before="${titleBefore}" w:after="320"/><w:jc w:val="center"/></w:pPr>${runXml(heading, { font, sz, bold: fmt.boldTitle !== false, underline: true })}</w:p>`);

    // Line 1: Name
    if (name.length <= 38) {
      paras.push(`<w:p>${pPrRightTab}${runXml(`This is to certify that ${prefix} `, lblOpts)}${runXml(name ? ` ${name} ` : " ", valOpts)}${underlinedTabXml(tabOpts)}</w:p>`);
    } else {
      paras.push(`<w:p>${pPrFlow}${runXml(`This is to certify that ${prefix} `, lblOpts)}${runXml(name, valOpts)}</w:p>`);
    }

    // Line 2: Designation & Institute
    if (desig.length <= 18 && inst.length <= 34) {
      paras.push(`<w:p>${pPrRightTab}${runXml("Designation ", lblOpts)}${runXml(padValue(desig, 14), valOpts)}${runXml(" of Institute ", lblOpts)}${runXml(inst ? ` ${inst} ` : " ", valOpts)}${underlinedTabXml(tabOpts)}</w:p>`);
    } else {
      paras.push(`<w:p>${pPrFlow}${runXml("Designation ", lblOpts)}${runXml(padValue(desig, 14), valOpts)}${runXml(" of Institute ", lblOpts)}${runXml(inst || "          ", valOpts)}</w:p>`);
    }

    // Line 3-4: Instt Code + Official assignment text
    paras.push(`<w:p>${pPrJustify}${runXml(`${fmt.instLabel || "MSBTE Instt. Code No."} `, lblOpts)}${runXml(padValue(code, 10), valOpts)}${runXml(" has attended this Institute in respect of official assignment of MSBTE as per MSBTE/RBTE/POLYTECHNIC Office Order", lblOpts)}</w:p>`);

    // Line 5: Office Order No.
    if (orderNo.length <= 60) {
      paras.push(`<w:p>${pPrRightTab}${runXml("No. ", lblOpts)}${runXml(orderNo ? ` ${orderNo} ` : " ", valOpts)}${underlinedTabXml(tabOpts)}</w:p>`);
    } else {
      paras.push(`<w:p>${pPrFlow}${runXml("No. ", lblOpts)}${runXml(orderNo, valOpts)}</w:p>`);
    }

    // Line 6: Dated & Worked As
    if (orderDate.length <= 16 && workedAs.length <= 36) {
      paras.push(`<w:p>${pPrRightTab}${runXml("Dated ", lblOpts)}${runXml(padValue(orderDate, 14), valOpts)}${runXml(" and worked as ", lblOpts)}${runXml(workedAs ? ` ${workedAs} ` : " ", valOpts)}${underlinedTabXml(tabOpts)}</w:p>`);
    } else {
      paras.push(`<w:p>${pPrFlow}${runXml("Dated ", lblOpts)}${runXml(padValue(orderDate, 14), valOpts)}${runXml(" and worked as ", lblOpts)}${runXml(workedAs || "               ", valOpts)}</w:p>`);
    }

    // Line 7-8: From / To Time & Date
    paras.push(`<w:p>${pPrFlow}${runXml("From ", lblOpts)}${runXml(padValue(fromTime, 8), valOpts)}${runXml(` ${fromAmPm} of Date `, lblOpts)}${runXml(padValue(fromDate, 13), valOpts)}${runXml(" To ", lblOpts)}${runXml(padValue(toTime, 8), valOpts)}${runXml(` ${toAmPm} of Date `, lblOpts)}${runXml(padValue(toDate, 13), valOpts)}</w:p>`);

    // Footer: Place & Date together on left, then Signature in one line below them on right
    const placeRun = place
      ? runXml(`  ${place}  `, valOpts)
      : (fmt.underlineBlank ? runXml("                    ", valOpts) : "");
    paras.push(`<w:p><w:pPr><w:spacing w:before="380" w:after="100"/></w:pPr>${runXml("Place: ", lblOpts)}${placeRun}</w:p>`);

    const dateRun = certDate
      ? runXml(`  ${certDate}  `, valOpts)
      : (fmt.underlineBlank ? runXml("                    ", valOpts) : "");
    paras.push(`<w:p><w:pPr><w:spacing w:before="40" w:after="0"/></w:pPr>${runXml("Date: ", lblOpts)}${dateRun}</w:p>`);

    paras.push(`<w:p><w:pPr><w:spacing w:before="${signSpaceTwips}" w:after="0"/><w:jc w:val="right"/></w:pPr>${runXml(fmt.signTitle || "Signature of Principal / Chief Officer in Charge", lblOpts)}</w:p>`);

    return paras.join("");
  }

  function buildDocumentXml(entries, fmt, hasLogo) {
    const topMar = Math.round((Number(fmt.topMargin) || 14) * 56.693);
    const bodyChunks = entries.map((entry, idx) => {
      const content = buildCertificateBodyXml(entry, fmt, hasLogo, idx);
      const pageBreak = idx < entries.length - 1 ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : "";
      return content + pageBreak;
    }).join("");

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${bodyChunks}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="${topMar}" w:right="1021" w:bottom="1021" w:left="1247" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
  }

  function exportDutyCertificatesToDocx(entries, fmt) {
    const logoB64 = (typeof window !== "undefined" && window.CWIT_LOGO && window.CWIT_LOGO.pngBase64) ? window.CWIT_LOGO.pngBase64 : null;
    const hasLogo = !!(logoB64 && fmt.showLetterhead !== false);

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/contenttypes">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ""}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${hasLogo ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>' : ""}
</Relationships>`;

    const font = fmt.font === "Calibri" ? "Calibri" : "Times New Roman";
    const sz = (Number(fmt.fontSize) || 12) * 2;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="${xmlEscape(font)}" w:hAnsi="${xmlEscape(font)}" w:cs="${xmlEscape(font)}"/>
        <w:sz w:val="${sz}"/>
        <w:szCs w:val="${sz}"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const documentXml = buildDocumentXml(entries, fmt, hasLogo);

    const files = [
      { name: "[Content_Types].xml", content: contentTypes },
      { name: "_rels/.rels", content: rels },
      { name: "word/_rels/document.xml.rels", content: docRels },
      { name: "word/styles.xml", content: stylesXml },
      { name: "word/document.xml", content: documentXml }
    ];

    if (hasLogo) {
      files.push({ name: "word/media/image1.png", content: base64ToBytes(logoB64) });
    }

    return createZipBlob(files, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  }

  window.exportDutyCertificatesToDocx = exportDutyCertificatesToDocx;
})();
