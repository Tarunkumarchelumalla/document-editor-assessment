// Builds samples/sample.docx: a minimal Word file with formatting worth importing.
import { writeFile } from "node:fs/promises";
import JSZip from "jszip";

const run = (text, format = "") => `<w:r><w:rPr>${format}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const paragraph = (runs, props = "") => `<w:p><w:pPr>${props}</w:pPr>${runs}</w:p>`;
const item = (text, list) =>
  paragraph(run(text), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${list}"/></w:numPr>`);
const xml = (body) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`;
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const list = (id, format, text) =>
  `<w:abstractNum w:abstractNumId="${id}"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>`;

const zip = new JSZip();
zip.file("[Content_Types].xml", xml(`<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WORD}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WORD}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${WORD}.numbering+xml"/></Types>`));
zip.file("_rels/.rels", xml(`<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="r1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`));
zip.file("word/_rels/document.xml.rels", xml(`<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="r1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="r2" Type="${OFFICE}/numbering" Target="numbering.xml"/></Relationships>`));
zip.file("word/styles.xml", xml(`<w:styles ${W}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style></w:styles>`));
zip.file("word/numbering.xml", xml(`<w:numbering ${W}>${list(0, "bullet", "•")}${list(1, "decimal", "%1.")}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`));
zip.file("word/document.xml", xml(`<w:document ${W}><w:body>${[
  paragraph(run("Offsite agenda"), '<w:pStyle w:val="Heading1"/>'),
  paragraph(run("Doors open at ") + run("9:00", "<w:b/>") + run(". Lunch is ") + run("provided", "<w:i/>") + run(". Please ") + run("reply by Friday", '<w:u w:val="single"/>') + run(".")),
  item("Bring a laptop", 1),
  item("Bring a badge", 1),
  item("Review last quarter", 2),
  item("Pick three goals", 2),
].join("")}</w:body></w:document>`));
await writeFile(new URL("../samples/sample.docx", import.meta.url), await zip.generateAsync({ type: "nodebuffer" }));
