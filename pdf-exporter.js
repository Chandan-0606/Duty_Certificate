(() => {
  "use strict";

  // Standard PDF AFM character widths (in 1/1000 em) for ASCII 32..126
  const TIMES_ROMAN_WIDTHS = [
    250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,
    500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,
    921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,
    556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,
    333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,
    500,500,333,389,278,500,500,722,500,500,444,480,200,480,541
  ];

  const TIMES_BOLD_WIDTHS = [
    250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,
    500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,
    930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,
    611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,
    333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,
    556,556,444,389,333,556,500,722,500,500,444,394,220,394,520
  ];

  const HELVETICA_WIDTHS = [
    278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
    556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
    1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
    667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
    333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
    556,556,333,500,278,556,500,722,500,500,500,334,260,334,584
  ];

  const HELVETICA_BOLD_WIDTHS = [
    278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
    556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
    975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,
    667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
    333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,
    611,611,389,556,333,611,556,778,556,556,500,389,280,389,584
  ];

  function mmToPt(mm) {
    return (mm * 72) / 25.4;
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

  function sanitizePdfText(str) {
    return String(str ?? "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u00A0/g, " ")
      .replace(/[^\x20-\x7E]/g, " ");
  }

  function escapePdfStr(str) {
    return sanitizePdfText(str)
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function getCharWidth(chCode, fontKey) {
    const idx = chCode - 32;
    const table = fontKey === "F2" ? TIMES_BOLD_WIDTHS
      : fontKey === "F3" ? HELVETICA_WIDTHS
      : fontKey === "F4" ? HELVETICA_BOLD_WIDTHS
      : TIMES_ROMAN_WIDTHS;
    if (idx < 0 || idx >= table.length) return 500;
    return table[idx];
  }

  function measureText(str, fontSize, fontKey) {
    const clean = sanitizePdfText(str);
    let total = 0;
    for (let i = 0; i < clean.length; i++) {
      total += getCharWidth(clean.charCodeAt(i), fontKey);
    }
    return (total / 1000) * fontSize;
  }

  function tokenizeInline(tokens, fontSize, fontFamily) {
    const regularKey = fontFamily === "Calibri" ? "F3" : "F1";
    const boldKey = fontFamily === "Calibri" ? "F4" : "F2";
    const items = [];

    for (const tok of tokens) {
      const fontKey = tok.bold ? boldKey : regularKey;
      const text = sanitizePdfText(tok.text || "");

      if (tok.box) {
        const textW = measureText(text.trim(), fontSize, fontKey);
        const boxW = Math.max(tok.minWidth || 40, textW + (tok.pad || 12));
        items.push({
          type: "box",
          text: text.trim(),
          width: boxW,
          textWidth: textW,
          fontKey,
          underline: true,
          align: tok.align || "center"
        });
        continue;
      }

      if (tok.fillToEnd) {
        const trimmed = text.trim();
        if (!trimmed) {
          items.push({
            type: "fillEmpty",
            width: tok.minWidth || 60,
            fillToEnd: true,
            fontKey,
            underline: true
          });
          continue;
        }
        const words = trimmed.split(/(\s+)/).filter((w) => w.length > 0);
        items.push({ type: "fillStart", fontKey, underline: true });
        for (let i = 0; i < words.length; i++) {
          const w = words[i];
          items.push({
            type: "word",
            text: w,
            width: measureText(w, fontSize, fontKey),
            fontKey,
            underline: true,
            isSpace: /^\s+$/.test(w),
            isFillPart: true,
            isLastFillPart: i === words.length - 1
          });
        }
        continue;
      }

      const parts = text.split(/(\s+)/).filter((w) => w.length > 0);
      for (const w of parts) {
        items.push({
          type: "word",
          text: w,
          width: measureText(w, fontSize, fontKey),
          fontKey,
          underline: !!tok.underline,
          isSpace: /^\s+$/.test(w)
        });
      }
    }

    return items;
  }

  function layoutBlock(tokens, xLeft, maxWidth, fontSize, lineStep, fontFamily, yStart, justify = false) {
    const items = tokenizeInline(tokens, fontSize, fontFamily);
    const lines = [];
    let currentLine = [];
    let currentWidth = 0;
    let pendingPadLeft = 0;

    for (const item of items) {
      if (item.type === "fillStart") {
        pendingPadLeft = 5;
        continue;
      }

      const extra = pendingPadLeft;
      if (item.type === "word" && item.isSpace && currentLine.length === 0) {
        continue;
      }

      const itemW = item.width + extra;
      if (currentLine.length > 0 && currentWidth + itemW > maxWidth + 0.5) {
        while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
          const removed = currentLine.pop();
          currentWidth -= removed.width;
        }
        lines.push({ items: currentLine, width: currentWidth });
        currentLine = [];
        currentWidth = 0;
        if (item.type === "word" && item.isSpace) {
          pendingPadLeft = 0;
          continue;
        }
      }

      const clone = { ...item, padLeft: pendingPadLeft };
      pendingPadLeft = 0;
      currentLine.push(clone);
      currentWidth += clone.width + clone.padLeft;
    }

    if (currentLine.length > 0) {
      while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
        const removed = currentLine.pop();
        currentWidth -= removed.width;
      }
      lines.push({ items: currentLine, width: currentWidth });
    }

    const ops = [];
    let y = yStart;

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const isLastLine = li === lines.length - 1;
      const lastItem = line.items[line.items.length - 1];
      const endsWithFill = lastItem && (lastItem.isLastFillPart || lastItem.fillToEnd);

      let extraSpaceEach = 0;
      if (justify && !isLastLine && !endsWithFill) {
        const spaces = line.items.filter((it) => it.isSpace).length;
        if (spaces > 0 && maxWidth > line.width) {
          extraSpaceEach = Math.min(8, (maxWidth - line.width) / spaces);
        }
      }

      let x = xLeft;
      let fillSegmentStartX = null;

      for (let ii = 0; ii < line.items.length; ii++) {
        const it = line.items[ii];
        const drawX = x + (it.padLeft || 0);

        if (it.type === "box") {
          let tx = drawX + (it.width - it.textWidth) / 2;
          if (it.align === "left") tx = drawX + 5;
          if (it.text) {
            ops.push(`BT /${it.fontKey} ${fontSize} Tf ${tx.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(it.text)}) Tj ET`);
          }
          ops.push(`0.75 w ${drawX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${(drawX + it.width).toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);
          x = drawX + it.width;
          fillSegmentStartX = null;
          continue;
        }

        if (it.type === "fillEmpty") {
          const endX = xLeft + maxWidth;
          if (endX > drawX + 4) {
            ops.push(`0.75 w ${drawX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${endX.toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);
          }
          x = endX;
          fillSegmentStartX = null;
          continue;
        }

        if (it.underline && fillSegmentStartX === null) {
          fillSegmentStartX = drawX - (it.isFillPart ? Math.min(4, it.padLeft || 0) : 0);
        }

        if (!it.isSpace) {
          ops.push(`BT /${it.fontKey} ${fontSize} Tf ${drawX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(it.text)}) Tj ET`);
        }

        const advance = it.width + (it.isSpace ? extraSpaceEach : 0);
        x = drawX + advance;

        const nextIt = line.items[ii + 1];
        const nextContinuesUnderline = nextIt && nextIt.underline && nextIt.type === "word";

        if (it.underline && !nextContinuesUnderline && fillSegmentStartX !== null) {
          let endX = x;
          if (it.isLastFillPart && isLastLine) {
            endX = Math.max(x + 4, xLeft + maxWidth);
          } else if (it.isFillPart) {
            endX = x + 3;
          }
          ops.push(`0.75 w ${fillSegmentStartX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${endX.toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);
          fillSegmentStartX = null;
        }
      }

      y -= lineStep;
    }

    return { ops, nextY: y };
  }

  function drawCenteredLine(ops, text, fontKey, fontSize, centerCenterX, y) {
    const w = measureText(text, fontSize, fontKey);
    const x = centerCenterX - w / 2;
    ops.push(`BT /${fontKey} ${fontSize} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(text)}) Tj ET`);
  }

  function drawLetterhead(ops, entry, fmt, pageW, pageH, leftX, rightMargin, contentW, logoInfo) {
    const topY = pageH - mmToPt(Number(fmt.topMargin) || 14);
    let y = topY - 12;

    if (logoInfo) {
      const logoW = mmToPt(28.5);
      const logoH = logoW * (logoInfo.height / logoInfo.width);
      const logoY = topY - logoH + 1;
      ops.push(`q ${logoW.toFixed(2)} 0 0 ${logoH.toFixed(2)} ${leftX.toFixed(2)} ${logoY.toFixed(2)} cm /Im1 Do Q`);
    }

    // Center college text in area right of the logo (leftX + 20mm .. pageW - rightMargin)
    const textAreaLeft = leftX + mmToPt(20);
    const textAreaRight = pageW - rightMargin;
    const textCenterX = (textAreaLeft + textAreaRight) / 2;

    drawCenteredLine(ops, "MODERN EDUCATION SOCIETY'S", "F1", 12, textCenterX, y);
    y -= 16;
    drawCenteredLine(ops, "CUSROW WADIA INSTITUTE OF TECHNOLOGY,", "F2", 14, textCenterX, y);
    y -= 16.5;
    drawCenteredLine(ops, "PUNE - 411 001", "F2", 14, textCenterX, y);
    y -= 15.5;
    drawCenteredLine(ops, "TEL. (020) 26164814, FAX: (020) 26161310.", "F1", 11.5, textCenterX, y);
    y -= 14.5;

    // Mixed bold/regular centered E-mail / Website line
    const segs = [
      { text: "E-mail", key: "F2" },
      { text: ": cwitpune1@gmail.com / ", key: "F1" },
      { text: "Website", key: "F2" },
      { text: " : www.cwit.mespune.org", key: "F1" }
    ];
    const totalW = segs.reduce((s, g) => s + measureText(g.text, 11.5, g.key), 0);
    let sx = textCenterX - totalW / 2;
    for (const g of segs) {
      ops.push(`BT /${g.key} 11.5 Tf ${sx.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(g.text)}) Tj ET`);
      sx += measureText(g.text, 11.5, g.key);
    }

    y -= 18;

    // Double horizontal divider rule
    const xRight = pageW - rightMargin;
    ops.push(`1.0 w ${leftX.toFixed(2)} ${y.toFixed(2)} m ${xRight.toFixed(2)} ${y.toFixed(2)} l S`);
    ops.push(`1.0 w ${leftX.toFixed(2)} ${(y - 2.6).toFixed(2)} m ${xRight.toFixed(2)} ${(y - 2.6).toFixed(2)} l S`);

    return y - mmToPt(11);
  }

  function buildPageContentStream(entry, fmt, logoInfo) {
    const pageW = 595.28; // A4 width in pt
    const pageH = 841.89; // A4 height in pt
    const leftX = mmToPt(22);
    const rightMargin = mmToPt(18);
    const contentW = pageW - leftX - rightMargin;

    const fontFamily = fmt.font === "Calibri" ? "Calibri" : "Times New Roman";
    const fontSize = Number(fmt.fontSize) || 12;
    const lineStep = fontSize * (Number(fmt.lineHeight) || 1.75);
    const regularKey = fontFamily === "Calibri" ? "F3" : "F1";
    const boldKey = fontFamily === "Calibri" ? "F4" : "F2";
    const titleKey = fmt.boldTitle !== false ? boldKey : regularKey;

    const ops = ["0 0 0 rg", "0 0 0 RG"];
    let y;

    if (fmt.showLetterhead !== false) {
      y = drawLetterhead(ops, entry, fmt, pageW, pageH, leftX, rightMargin, contentW, logoInfo);
    } else {
      y = pageH - mmToPt(Number(fmt.topMargin) || 14) - fontSize;
    }

    // Centered Underlined Title
    const titleText = fmt.certTitle || "Duty Certificate";
    const titleW = measureText(titleText, fontSize, titleKey);
    const titleX = (pageW - titleW) / 2;
    ops.push(`BT /${titleKey} ${fontSize} Tf ${titleX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(titleText)}) Tj ET`);
    ops.push(`0.8 w ${titleX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${(titleX + titleW).toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);

    y -= mmToPt(11);

    const prefix = entry.salutationMode || "Mr./Mrs./Miss";
    const boldVal = !!fmt.boldValues;
    const instLabel = fmt.instLabel || "MSBTE Instt. Code No.";

    const blocks = [
      {
        justify: false,
        tokens: [
          { text: `This is to certify that ${prefix}` },
          { text: entry.fullName || "", bold: boldVal, fillToEnd: true, minWidth: 160 }
        ]
      },
      {
        justify: false,
        tokens: [
          { text: "Designation " },
          { text: entry.designation || "", bold: boldVal, box: true, minWidth: 96, pad: 12 },
          { text: " of Institute" },
          { text: entry.institute || "", bold: boldVal, fillToEnd: true, minWidth: 140 }
        ]
      },
      {
        justify: true,
        tokens: [
          { text: `${instLabel} ` },
          { text: entry.insttCode || "", bold: boldVal, box: true, minWidth: 62, pad: 12 },
          { text: " has attended this Institute in respect of official assignment of MSBTE as per MSBTE/RBTE/POLYTECHNIC Office Order" }
        ]
      },
      {
        justify: false,
        tokens: [
          { text: "No." },
          { text: entry.orderNo || "", bold: boldVal, fillToEnd: true, minWidth: 200 }
        ]
      },
      {
        justify: false,
        tokens: [
          { text: "Dated " },
          { text: entry.orderDate || "", bold: boldVal, box: true, minWidth: 85, pad: 12 },
          { text: " and worked as" },
          { text: entry.workedAs || "", bold: boldVal, fillToEnd: true, minWidth: 140 }
        ]
      },
      {
        justify: false,
        tokens: [
          { text: "From " },
          { text: entry.fromTime || "", bold: boldVal, box: true, minWidth: 50, pad: 10 },
          { text: ` ${entry.fromAmPm || "AM/PM"} of Date ` },
          { text: entry.fromDate || "", bold: boldVal, box: true, minWidth: 82, pad: 10 },
          { text: " To " },
          { text: entry.toTime || "", bold: boldVal, box: true, minWidth: 50, pad: 10 },
          { text: ` ${entry.toAmPm || "AM/PM"} of Date ` },
          { text: entry.toDate || "", bold: boldVal, box: true, minWidth: 82, pad: 10 }
        ]
      }
    ];

    for (const blk of blocks) {
      const res = layoutBlock(blk.tokens, leftX, contentW, fontSize, lineStep, fontFamily, y, blk.justify);
      ops.push(...res.ops);
      y = res.nextY - 2;
    }

    // Footer: Place and Date together on left, then Signature in one line below them on right
    y -= mmToPt(12);
    const valKey = boldVal ? boldKey : regularKey;

    const placeLabel = "Place:";
    const placeLabelW = measureText(placeLabel, fontSize, regularKey);
    ops.push(`BT /${regularKey} ${fontSize} Tf ${leftX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(placeLabel)}) Tj ET`);
    const placeVal = (entry.place || "").trim();
    if (placeVal || fmt.underlineBlank) {
      const boxX = leftX + placeLabelW + 6;
      const valW = placeVal ? measureText(placeVal, fontSize, valKey) : 0;
      const lineW = Math.max(mmToPt(38), valW + 12);
      if (placeVal) {
        ops.push(`BT /${valKey} ${fontSize} Tf ${(boxX + 6).toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(placeVal)}) Tj ET`);
      }
      ops.push(`0.75 w ${boxX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${(boxX + lineW).toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);
    }

    // Date directly below Place
    y -= mmToPt(7.5);
    const dateLabel = "Date:";
    const dateLabelW = measureText(dateLabel, fontSize, regularKey);
    ops.push(`BT /${regularKey} ${fontSize} Tf ${leftX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(dateLabel)}) Tj ET`);
    const certDateVal = (entry.certDate || "").trim();
    if (certDateVal || fmt.underlineBlank) {
      const boxX = leftX + dateLabelW + 6;
      const valW = certDateVal ? measureText(certDateVal, fontSize, valKey) : 0;
      const lineW = Math.max(mmToPt(38), valW + 12);
      if (certDateVal) {
        ops.push(`BT /${valKey} ${fontSize} Tf ${(boxX + 6).toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(certDateVal)}) Tj ET`);
      }
      ops.push(`0.75 w ${boxX.toFixed(2)} ${(y - 2.5).toFixed(2)} m ${(boxX + lineW).toFixed(2)} ${(y - 2.5).toFixed(2)} l S`);
    }

    // Signature in one single line below Place and Date, right-aligned
    y -= mmToPt(Number(fmt.signSpace) || 24);
    const signTitle = fmt.signTitle || "Signature of Principal / Chief Officer in Charge";
    const signW = measureText(signTitle, fontSize, regularKey);
    const signX = pageW - rightMargin - signW;
    ops.push(`BT /${regularKey} ${fontSize} Tf ${signX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfStr(signTitle)}) Tj ET`);

    return ops.join("\n");
  }

  function exportDutyCertificatesToPdf(entries, fmt) {
    const encoder = new TextEncoder();
    const objects = [];
    const addObj = (body) => {
      objects.push(body);
      return objects.length;
    };

    // Reserve IDs 1 (Catalog) and 2 (Pages)
    addObj("");
    addObj("");

    const f1 = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
    const f2 = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>");
    const f3 = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f4 = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

    const logoRaw = (typeof window !== "undefined" && window.CWIT_LOGO) ? window.CWIT_LOGO : null;
    const flateB64 = logoRaw ? (logoRaw.pdfFlateBase64 || logoRaw.pdfGrayFlateBase64) : null;
    const hasLogo = !!(flateB64 && fmt.showLetterhead !== false);
    const logoInfo = hasLogo ? logoRaw : null;

    let imgObjId = null;
    if (hasLogo) {
      const rawFlate = base64ToBytes(flateB64);
      const cs = logoInfo.colorSpace || "DeviceGray";
      imgObjId = addObj({
        prefix: `<< /Type /XObject /Subtype /Image /Width ${logoInfo.width} /Height ${logoInfo.height} /ColorSpace /${cs} /BitsPerComponent 8 /Filter /FlateDecode /Length ${rawFlate.length} >>\nstream\n`,
        bytes: rawFlate,
        suffix: "\nendstream"
      });
    }

    const fontRes = `<< /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >>`;
    const xObjRes = hasLogo ? ` /XObject << /Im1 ${imgObjId} 0 R >>` : "";
    const pageIds = [];

    for (const entry of entries) {
      const streamData = buildPageContentStream(entry, fmt, logoInfo);
      const streamObjId = addObj(`<< /Length ${streamData.length} >>\nstream\n${streamData}\nendstream`);
      const pageObjId = addObj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font ${fontRes}${xObjRes} >> /Contents ${streamObjId} 0 R >>`);
      pageIds.push(pageObjId);
    }

    objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

    const chunks = [];
    let byteLen = 0;
    const pushStr = (s) => {
      const b = encoder.encode(s);
      chunks.push(b);
      byteLen += b.length;
    };
    const pushBytes = (b) => {
      chunks.push(b);
      byteLen += b.length;
    };

    pushStr("%PDF-1.4\n");
    const offsets = [0];

    for (let i = 0; i < objects.length; i++) {
      offsets.push(byteLen);
      const obj = objects[i];
      if (typeof obj === "string") {
        pushStr(`${i + 1} 0 obj\n${obj}\nendobj\n`);
      } else {
        pushStr(`${i + 1} 0 obj\n${obj.prefix}`);
        pushBytes(obj.bytes);
        pushStr(`${obj.suffix}\nendobj\n`);
      }
    }

    const xrefOffset = byteLen;
    pushStr(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= objects.length; i++) {
      pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }

    pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  window.exportDutyCertificatesToPdf = exportDutyCertificatesToPdf;
})();
