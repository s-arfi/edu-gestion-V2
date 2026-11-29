import zlib from "node:zlib";

export interface XlsxColumn {
  header: string;
  key: string;
  width?: number;
}

export interface XlsxReportMetadata {
  schoolName: string;
  reportTitle: string;
  period?: string;
  filters?: string;
  generatedAt?: string;
}

export interface XlsxSheetData {
  name: string;
  metadata?: XlsxReportMetadata;
  columns: XlsxColumn[];
  rows: Record<string, string | number | boolean | null | undefined>[];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetter(colIdx: number): string {
  let letter = "";
  let temp = colIdx + 1;
  while (temp > 0) {
    const mod = (temp - 1) % 26;
    letter = String.fromCharCode(65 + mod) + letter;
    temp = Math.floor((temp - mod) / 26);
  }
  return letter;
}

function buildSheetXml(sheet: XlsxSheetData): string {
  const meta = sheet.metadata;
  let rowIndex = 1;
  const rowsXml: string[] = [];

  // Metadata Header Block
  if (meta) {
    // Row 1: School Name
    rowsXml.push(`
      <row r="${rowIndex}">
        <c r="A${rowIndex}" t="inlineStr" s="1">
          <is><t>${escapeXml(meta.schoolName)}</t></is>
        </c>
      </row>
    `);
    rowIndex++;

    // Row 2: Title
    rowsXml.push(`
      <row r="${rowIndex}">
        <c r="A${rowIndex}" t="inlineStr" s="2">
          <is><t>${escapeXml(meta.reportTitle)}</t></is>
        </c>
      </row>
    `);
    rowIndex++;

    // Row 3: Period & Filters
    const periodText = meta.period ? `Période : ${meta.period}` : "";
    const filtersText = meta.filters ? ` | Filtres : ${meta.filters}` : "";
    const genText = meta.generatedAt ? ` | Généré le : ${meta.generatedAt}` : ` | Généré le : ${new Date().toLocaleDateString("fr-FR")}`;
    rowsXml.push(`
      <row r="${rowIndex}">
        <c r="A${rowIndex}" t="inlineStr" s="3">
          <is><t>${escapeXml(periodText + filtersText + genText)}</t></is>
        </c>
      </row>
    `);
    rowIndex += 2; // Blank row before table
  }

  // Table Headers
  const headerCells = sheet.columns.map((col, cIdx) => {
    const cellRef = `${colLetter(cIdx)}${rowIndex}`;
    return `<c r="${cellRef}" t="inlineStr" s="4"><is><t>${escapeXml(col.header)}</t></is></c>`;
  });
  rowsXml.push(`<row r="${rowIndex}">${headerCells.join("")}</row>`);
  rowIndex++;

  // Data Rows
  for (const row of sheet.rows) {
    const isEven = rowIndex % 2 === 0;
    const styleIdx = isEven ? "5" : "6";

    const dataCells = sheet.columns.map((col, cIdx) => {
      const cellRef = `${colLetter(cIdx)}${rowIndex}`;
      const rawVal = row[col.key];

      if (rawVal === null || rawVal === undefined) {
        return `<c r="${cellRef}" s="${styleIdx}"/>`;
      }

      if (typeof rawVal === "number") {
        return `<c r="${cellRef}" t="n" s="${styleIdx}"><v>${rawVal}</v></c>`;
      }

      const strVal = String(rawVal);
      return `<c r="${cellRef}" t="inlineStr" s="${styleIdx}"><is><t>${escapeXml(strVal)}</t></is></c>`;
    });

    rowsXml.push(`<row r="${rowIndex}">${dataCells.join("")}</row>`);
    rowIndex++;
  }

  // Column widths definition
  const colsXml = sheet.columns
    .map((col, idx) => {
      const width = col.width || Math.max(col.header.length + 4, 14);
      return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colsXml}</cols>
  <sheetData>
    ${rowsXml.join("")}
  </sheetData>
</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><name val="Calibri"/><sz val="11"/><color theme="1"/></font>
    <font><b/><name val="Calibri"/><sz val="14"/><color rgb="FF002B5B"/></font>
    <font><b/><name val="Calibri"/><sz val="12"/><color rgb="FF002B5B"/></font>
    <font><i/><name val="Calibri"/><sz val="9"/><color rgb="FF64748B"/></font>
    <font><b/><name val="Calibri"/><sz val="10"/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF002B5B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
    </border>
  </borders>
  <cellXfs count="7">
    <!-- 0: Default -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    <!-- 1: School Name Header -->
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0"/>
    <!-- 2: Report Title -->
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0"/>
    <!-- 3: Metadata Note -->
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0"/>
    <!-- 4: Table Header (Navy Fill, White Bold) -->
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" applyFill="1" applyFont="1" applyBorder="1"/>
    <!-- 5: Row Even (Subtle zebra fill) -->
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" applyFill="1" applyBorder="1"/>
    <!-- 6: Row Odd -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

function makeZip(files: { name: string; data: Buffer | string }[]): Buffer {
  const localHeaders: Buffer[] = [];
  const centralHeaders: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, "utf8");
    const nameBuf = Buffer.from(file.name, "utf8");
    const compressed = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);

    // Local file header (30 bytes + name)
    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8); // Deflate
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compressed.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    nameBuf.copy(lh, 30);

    localHeaders.push(lh, compressed);

    // Central directory header (46 bytes + name)
    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compressed.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);

    centralHeaders.push(ch);
    offset += lh.length + compressed.length;
  }

  const centralDirSize = centralHeaders.reduce((s, h) => s + h.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localHeaders, ...centralHeaders, end]);
}

/**
 * Generates an Excel (.xlsx) file buffer from sheet specifications.
 */
export function generateXlsxBuffer(sheets: XlsxSheetData[]): Buffer {
  const contentTypesSheets = sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join("");

  const workbookSheets = sheets
    .map((s, i) => `<sheet name="${escapeXml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("");

  const workbookRels = sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join("");

  const stylesRelId = `rId${sheets.length + 1}`;

  const files: { name: string; data: string }[] = [
    {
      name: "[Content_Types].xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesSheets}
</Types>`,
    },
    {
      name: "_rels/.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: "xl/workbook.xml",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
</workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels}
  <Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: "xl/styles.xml",
      data: STYLES_XML,
    },
  ];

  sheets.forEach((sheet, idx) => {
    files.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: buildSheetXml(sheet),
    });
  });

  return makeZip(files);
}
