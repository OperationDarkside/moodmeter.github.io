import { MOOD_BY_VALUE, moodLabel, t } from "./constants.js";
import { toDateKey } from "./date.js";

const TEXT_ENCODER = new TextEncoder();

// Precomputed CRC-32 lookup table (IEEE 802.3 polynomial)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { dosDate, dosTime };
}

function createZipUint8(files) {
  const { dosDate, dosTime } = dosDateTime(new Date());
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = TEXT_ENCODER.encode(file.name);
    const dataBytes = typeof file.data === "string" ? TEXT_ENCODER.encode(file.data) : file.data;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // General purpose flag: UTF-8
    lv.setUint16(8, 0, true); // Compression method: STORE (0)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra field length
    cv.setUint16(32, 0, true); // File comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal file attributes
    cv.setUint32(38, 0, true); // External file attributes
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true); // Disk number
  ev.setUint16(6, 0, true); // Start disk
  ev.setUint16(8, files.length, true); // Entries on disk
  ev.setUint16(10, files.length, true); // Total entries
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true); // Comment length

  const totalLen = offset + centralSize + endRecord.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(endRecord, pos);
  return result;
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function colIndexToLetter(index) {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function flowText(flow, lang) {
  if (!flow) return "";
  if (flow === "light") return t(lang, "flowLight");
  if (flow === "medium") return t(lang, "flowMedium");
  if (flow === "heavy") return t(lang, "flowHeavy");
  return flow;
}

export function getExportHeaders(lang = "en") {
  return [
    t(lang, "colDate"),
    t(lang, "colMoodScore"),
    t(lang, "colMoodLabel"),
    t(lang, "colPeriod"),
    t(lang, "colFlow"),
    t(lang, "colWorkouts"),
    t(lang, "colNote"),
    t(lang, "colUpdatedAt")
  ];
}

export function buildExportRows(entries, settings, lang = "en") {
  const workoutNameById = Object.fromEntries((settings?.workouts || []).map((w) => [w.id, w.name]));
  const sortedKeys = Object.keys(entries || {}).sort();
  return sortedKeys.map((dateKey) => {
    const e = entries[dateKey];
    const moodObj = e?.mood ? MOOD_BY_VALUE[e.mood] : null;
    const workoutNames = (e?.workouts || []).map((id) => workoutNameById[id] || id).join(", ");
    return {
      date: dateKey,
      moodScore: moodObj ? moodObj.value : null,
      moodEmoji: moodObj ? moodObj.emoji : "",
      moodText: moodObj ? moodLabel(moodObj, lang) : "",
      period: e?.period ? t(lang, "yesWord") : t(lang, "noWord"),
      periodBool: Boolean(e?.period),
      flow: e?.period ? flowText(e.flow, lang) : "",
      workouts: workoutNames,
      note: e?.note || "",
      updatedAt: e?.updatedAt || ""
    };
  });
}

export function buildCsvBlob(entries, settings, lang = "en") {
  const headers = getExportHeaders(lang);
  const rows = buildExportRows(entries, settings, lang);
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.moodScore ?? "",
        r.moodText,
        r.period,
        r.flow,
        r.workouts,
        r.note,
        r.updatedAt
      ]
        .map(escapeCsvCell)
        .join(",")
    );
  }
  // Prepend UTF-8 BOM so Microsoft Excel / LibreOffice open umlauts & Unicode properly
  const csvContent = "\uFEFF" + lines.join("\r\n") + "\r\n";
  return new Blob([csvContent], { type: "text/csv;charset=utf-8" });
}

export function buildTxtBlob(entries, settings, lang = "en") {
  const rows = buildExportRows(entries, settings, lang);
  const moodScores = rows.map((r) => r.moodScore).filter((v) => v !== null);
  const avgMood = moodScores.length
    ? (moodScores.reduce((a, b) => a + b, 0) / moodScores.length).toFixed(2)
    : "-";
  const periodCount = rows.filter((r) => r.periodBool).length;
  const workoutCount = rows.reduce((sum, r) => {
    const raw = entries[r.date]?.workouts;
    return sum + (Array.isArray(raw) ? raw.length : 0);
  }, 0);

  const lines = [
    "Foxabit — Export",
    "=================",
    `${t(lang, "importExportedOn")}: ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
    `${t(lang, "totalLogged")}: ${rows.length}`,
    `${t(lang, "avgMood")}: ${avgMood}`,
    `${t(lang, "periodDays")}: ${periodCount}`,
    `${t(lang, "totalWorkouts")}: ${workoutCount}`,
    ""
  ];

  if (rows.length === 0) {
    lines.push(t(lang, "noDataYet"));
  } else {
    for (const r of rows) {
      const parts = [r.date];
      if (r.moodScore !== null) {
        parts.push(`${t(lang, "colMoodScore")}: ${r.moodScore}/6 ${r.moodEmoji} (${r.moodText})`);
      }
      if (r.periodBool) {
        const flowPart = r.flow ? ` (${r.flow})` : "";
        parts.push(`${t(lang, "periodSection")}: ${t(lang, "yesWord")}${flowPart}`);
      }
      if (r.workouts) {
        parts.push(`${t(lang, "workoutsSection")}: ${r.workouts}`);
      }
      lines.push(parts.join(" | "));
      if (r.note.trim()) {
        lines.push(`  Note: ${r.note.replace(/\r?\n/g, " / ")}`);
      }
    }
  }

  return new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
}

export function buildXlsxBlob(entries, settings, lang = "en") {
  const headers = getExportHeaders(lang);
  const rows = buildExportRows(entries, settings, lang);
  const lastCol = colIndexToLetter(headers.length - 1);
  const lastRow = rows.length + 1;

  const colWidths = [14, 14, 18, 12, 12, 30, 42, 24];
  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join("");

  const headerCells = headers
    .map(
      (h, idx) =>
        `<c r="${colIndexToLetter(idx)}1" s="1" t="inlineStr"><is><t>${escapeXml(h)}</t></is></c>`
    )
    .join("");

  const bodyRowsXml = rows
    .map((r, rowIdx) => {
      const excelRow = rowIdx + 2;
      const values = [
        { val: r.date, type: "str" },
        { val: r.moodScore, type: "num" },
        { val: r.moodText, type: "str" },
        { val: r.period, type: "str" },
        { val: r.flow, type: "str" },
        { val: r.workouts, type: "str" },
        { val: r.note, type: "str" },
        { val: r.updatedAt, type: "str" }
      ];
      const cells = values
        .map((cell, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${excelRow}`;
          if (cell.val === null || cell.val === undefined || cell.val === "") {
            return `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
          }
          if (cell.type === "num") {
            return `<c r="${ref}" t="n"><v>${Number(cell.val)}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.val)}</t></is></c>`;
        })
        .join("");
      return `<row r="${excelRow}">${cells}</row>`;
    })
    .join("");

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Foxabit" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF056B20"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE3F5E7"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`;

  const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastCol}${lastRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>
    <row r="1">${headerCells}</row>
    ${bodyRowsXml}
  </sheetData>
  <autoFilter ref="A1:${lastCol}${lastRow}"/>
</worksheet>`;

  const zipBytes = createZipUint8([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rootRels },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: sheet1 }
  ]);

  return new Blob([zipBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
}

export function buildOdsBlob(entries, settings, lang = "en") {
  const headers = getExportHeaders(lang);
  const rows = buildExportRows(entries, settings, lang);
  const nowIso = new Date().toISOString();

  const headerRowXml = `<table:table-row>${headers
    .map(
      (h) =>
        `<table:table-cell table:style-name="ce-header" office:value-type="string"><text:p>${escapeXml(h)}</text:p></table:table-cell>`
    )
    .join("")}</table:table-row>`;

  const bodyRowsXml = rows
    .map((r) => {
      const cells = [
        { val: r.date, type: "string" },
        { val: r.moodScore, type: "float" },
        { val: r.moodText, type: "string" },
        { val: r.period, type: "string" },
        { val: r.flow, type: "string" },
        { val: r.workouts, type: "string" },
        { val: r.note, type: "string" },
        { val: r.updatedAt, type: "string" }
      ];
      const cellsXml = cells
        .map((c) => {
          if (c.val === null || c.val === undefined || c.val === "") {
            return `<table:table-cell/>`;
          }
          if (c.type === "float") {
            return `<table:table-cell office:value-type="float" office:value="${Number(c.val)}"><text:p>${Number(c.val)}</text:p></table:table-cell>`;
          }
          return `<table:table-cell office:value-type="string"><text:p>${escapeXml(c.val)}</text:p></table:table-cell>`;
        })
        .join("");
      return `<table:table-row>${cellsXml}</table:table-row>`;
    })
    .join("");

  const mimetype = "application/vnd.oasis.opendocument.spreadsheet";

  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

  const meta = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">
  <office:meta>
    <meta:generator>Foxabit</meta:generator>
    <dc:title>Foxabit Export</dc:title>
    <meta:creation-date>${escapeXml(nowIso)}</meta:creation-date>
  </office:meta>
</office:document-meta>`;

  const styles = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2">
  <office:styles/>
</office:document-styles>`;

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="ce-header" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#e3f5e7"/>
      <style:text-properties fo:font-weight="bold" fo:color="#056b20"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:spreadsheet>
      <table:table table:name="Foxabit">
        <table:table-column table:number-columns-repeated="${headers.length}"/>
        ${headerRowXml}
        ${bodyRowsXml}
      </table:table>
    </office:spreadsheet>
  </office:body>
</office:document-content>`;

  // ODF spec mandates `mimetype` MUST be the very first entry, stored uncompressed
  const zipBytes = createZipUint8([
    { name: "mimetype", data: mimetype },
    { name: "META-INF/manifest.xml", data: manifest },
    { name: "meta.xml", data: meta },
    { name: "styles.xml", data: styles },
    { name: "content.xml", data: content }
  ]);

  return new Blob([zipBytes], { type: mimetype });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportFilename(prefix, ext) {
  return `foxabit-${prefix}-${toDateKey(new Date())}.${ext}`;
}
