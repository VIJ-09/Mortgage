/**
 * convertToPdf.js
 *
 * For DOCX/DOC/XLSX/XLS — pass the raw file directly to the backend.
 * The backend uses LibreOffice headless for perfect formatting conversion.
 *
 * For images and text files — convert client-side via jsPDF (lightweight).
 * For PDF — pass through unchanged.
 */

const IMAGE_EXTS  = ["jpg", "jpeg", "png", "gif", "webp", "bmp"];
const PDF_EXTS    = ["pdf"];
const OFFICE_EXTS = ["docx", "doc", "xlsx", "xls", "pptx", "ppt"]; // handled by LibreOffice on backend
const TEXT_EXTS   = ["txt", "csv"];

/** Get lowercase extension from filename */
const getExt = (name) =>
  (name || "").split(".").pop().toLowerCase();

/** Read a File as ArrayBuffer */
const readAsArrayBuffer = (file) =>
  new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload  = () => res(reader.result);
    reader.onerror = () => rej(new Error(`Failed to read ${file.name}`));
    reader.readAsArrayBuffer(file);
  });

/** Read a File as DataURL (for images) */
const readAsDataURL = (file) =>
  new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload  = () => res(reader.result);
    reader.onerror = () => rej(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });

/** Read a File as Text */
const readAsText = (file) =>
  new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload  = () => res(reader.result);
    reader.onerror = () => rej(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });

/** Convert an HTML string to a PDF Blob using html2canvas + jsPDF */
async function htmlToPdfBlob(htmlContent, fileName) {
  const { default: jsPDF } = await import("jspdf");
  const { default: html2canvas } = await import("html2canvas");

  // Create a hidden off-screen container
  const container = document.createElement("div");
  container.style.cssText = `
    position: fixed;
    left: -9999px;
    top: 0;
    width: 794px;
    padding: 48px;
    background: white;
    color: black;
    font-family: Arial, sans-serif;
    font-size: 13px;
    line-height: 1.6;
    box-sizing: border-box;
    z-index: -1;
  `;
  container.innerHTML = htmlContent;
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
    });

    const imgData   = canvas.toDataURL("image/jpeg", 0.92);
    const pdf       = new jsPDF.jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
    const pageW     = pdf.internal.pageSize.getWidth();
    const pageH     = pdf.internal.pageSize.getHeight();
    const margin    = 24;
    const usableW   = pageW - margin * 2;
    const imgW      = canvas.width;
    const imgH      = canvas.height;
    const ratio     = usableW / imgW;
    const totalH    = imgH * ratio;

    // Paginate if content is taller than one page
    let yOffset = 0;
    let page    = 0;

    while (yOffset < totalH) {
      if (page > 0) pdf.addPage();

      const sliceH     = Math.min(pageH - margin * 2, totalH - yOffset);
      const srcY       = (yOffset / ratio);
      const srcH       = sliceH / ratio;

      // Create a slice canvas for this page
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width  = imgW;
      sliceCanvas.height = srcH;
      const ctx = sliceCanvas.getContext("2d");
      ctx.drawImage(canvas, 0, srcY, imgW, srcH, 0, 0, imgW, srcH);
      const sliceData = sliceCanvas.toDataURL("image/jpeg", 0.92);

      pdf.addImage(sliceData, "JPEG", margin, margin, usableW, sliceH);
      yOffset += sliceH;
      page++;
    }

    return pdf.output("blob");
  } finally {
    document.body.removeChild(container);
  }
}

/** Convert an image File → PDF Blob */
async function imageToPdfBlob(file) {
  const { default: jsPDF } = await import("jspdf");

  const dataUrl = await readAsDataURL(file);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const pdf    = new jsPDF.jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const maxW   = pageW - margin * 2;
      const maxH   = pageH - margin * 2;

      let w = img.naturalWidth;
      let h = img.naturalHeight;
      const scale = Math.min(maxW / w, maxH / h, 1);
      w = w * scale;
      h = h * scale;

      // Center the image on the page
      const x = margin + (maxW - w) / 2;
      const y = margin + (maxH - h) / 2;

      const ext = getExt(file.name);
      const fmt = ext === "png" ? "PNG" : "JPEG";
      pdf.addImage(dataUrl, fmt, x, y, w, h);
      resolve(pdf.output("blob"));
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${file.name}`));
    img.src = dataUrl;
  });
}

/** Convert DOCX/DOC → PDF Blob via mammoth → browser print API */
async function docxToPdfBlob(file) {
  const mammoth     = await import("mammoth");
  const arrayBuffer = await readAsArrayBuffer(file);

  // Use mammoth with a style map that preserves table structure
  const result = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: [
        "p[style-name='Heading 1'] => h1:fresh",
        "p[style-name='Heading 2'] => h2:fresh",
        "p[style-name='Heading 3'] => h3:fresh",
        "p[style-name='Heading 4'] => h4:fresh",
        "p[style-name='Title']     => h1.doc-title:fresh",
        "b => strong",
        "i => em",
        "u => u",
        "strike => s",
        "table => table",
        "tr    => tr",
        "td    => td",
        "th    => th",
      ],
    }
  );

  return new Promise((resolve, reject) => {
    // Build a full HTML document with embedded print styles
    const htmlDoc = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  @page {
    size: A4;
    margin: 18mm 20mm 18mm 20mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: 'Calibri', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.5;
    color: #000;
    margin: 0;
    padding: 0;
    background: white;
  }
  h1 { font-size: 18pt; font-weight: bold; margin: 14pt 0 6pt; }
  h2 { font-size: 14pt; font-weight: bold; margin: 12pt 0 5pt; }
  h3 { font-size: 12pt; font-weight: bold; margin: 10pt 0 4pt; }
  h4 { font-size: 11pt; font-weight: bold; margin: 8pt 0 3pt; }
  p  { margin: 0 0 6pt; orphans: 3; widows: 3; }
  table {
    border-collapse: collapse;
    width: 100%;
    margin: 8pt 0;
    page-break-inside: auto;
    font-size: 10pt;
  }
  tr { page-break-inside: avoid; page-break-after: auto; }
  td, th {
    border: 1px solid #555;
    padding: 4pt 6pt;
    text-align: left;
    vertical-align: top;
    word-break: break-word;
  }
  th {
    background-color: #d0d0d0;
    font-weight: bold;
  }
  tr:nth-child(even) td { background-color: #f5f5f5; }
  ul, ol { margin: 4pt 0 4pt 18pt; padding: 0; }
  li { margin-bottom: 2pt; }
  strong { font-weight: bold; }
  em { font-style: italic; }
  u  { text-decoration: underline; }
  s  { text-decoration: line-through; }
  img { max-width: 100%; height: auto; }
</style>
</head>
<body>${result.value}</body>
</html>`;

    // Create a hidden iframe
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;left:-9999px;top:0;width:794px;height:1123px;border:none;visibility:hidden;";
    document.body.appendChild(iframe);

    iframe.onload = () => {
      try {
        const iWin = iframe.contentWindow;
        const iDoc = iframe.contentDocument;

        // Write the document content
        iDoc.open();
        iDoc.write(htmlDoc);
        iDoc.close();

        // Give browser time to layout
        setTimeout(() => {
          try {
            // Use the browser's native print-to-blob capability
            iWin.focus();

            // Modern browsers support printing to a blob via the print API
            // We capture it by overriding print behavior
            const originalPrint = iWin.print;

            // Use html2pdf on the iframe content for better fidelity
            // than the canvas approach, since the iframe has full CSS layout
            import("html2pdf.js").then(({ default: html2pdf }) => {
              html2pdf()
                .set({
                  margin:      [12, 15, 12, 15],
                  filename:    file.name,
                  image:       { type: "jpeg", quality: 0.98 },
                  html2canvas: {
                    scale: 3,
                    useCORS: true,
                    backgroundColor: "#ffffff",
                    letterRendering: true,
                    allowTaint: false,
                    windowWidth: 794,
                  },
                  jsPDF: { unit: "mm", format: "a4", orientation: "portrait", compress: true },
                  pagebreak: { mode: ["avoid-all", "css", "legacy"], before: ".page-break" },
                })
                .from(iDoc.body)
                .outputPdf("blob")
                .then(blob => {
                  document.body.removeChild(iframe);
                  resolve(blob);
                })
                .catch(err => {
                  document.body.removeChild(iframe);
                  reject(err);
                });
            });
          } catch (err) {
            document.body.removeChild(iframe);
            reject(err);
          }
        }, 800);
      } catch (err) {
        document.body.removeChild(iframe);
        reject(err);
      }
    };

    iframe.onerror = (err) => {
      document.body.removeChild(iframe);
      reject(new Error("Failed to create preview frame"));
    };

    // Trigger the load
    iframe.src = "about:blank";
  });
}

/** Convert XLSX/XLS → PDF Blob via SheetJS → html2pdf.js */
async function xlsxToPdfBlob(file) {
  const XLSX        = await import("xlsx");
  const html2pdf    = await import("html2pdf.js");
  const arrayBuffer = await readAsArrayBuffer(file);
  const workbook    = XLSX.read(arrayBuffer, { type: "array" });

  let sheetsHtml = "";
  workbook.SheetNames.forEach((sheetName) => {
    const sheet     = workbook.Sheets[sheetName];
    const tableHtml = XLSX.utils.sheet_to_html(sheet, { editable: false });
    sheetsHtml += `
      <div style="margin-bottom: 32px; page-break-after: always;">
        <div style="font-weight:700;font-size:14pt;margin-bottom:10px;color:#111;">Sheet: ${sheetName}</div>
        ${tableHtml}
      </div>
    `;
  });

  const fullHtml = `
    <div style="font-family: Arial, sans-serif; font-size: 10pt; color: #000; padding: 24px;">
      <style>
        table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 9pt; }
        td, th { border: 1px solid #aaa; padding: 4px 7px; text-align: left; }
        th { background: #e8e8e8; font-weight: bold; }
        tr:nth-child(even) { background: #f8f8f8; }
      </style>
      ${sheetsHtml}
    </div>
  `;

  const container = document.createElement("div");
  container.innerHTML = fullHtml;
  container.style.cssText = "position:fixed;left:-9999px;top:0;width:1050px;background:white;";
  document.body.appendChild(container);

  try {
    const blob = await html2pdf.default()
      .set({
        margin:       [8, 8, 8, 8],
        filename:     file.name,
        image:        { type: "jpeg", quality: 0.95 },
        html2canvas:  { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
        jsPDF:        { unit: "mm", format: "a4", orientation: "landscape" },
        pagebreak:    { mode: ["avoid-all", "css"] },
      })
      .from(container)
      .outputPdf("blob");

    return blob;
  } finally {
    document.body.removeChild(container);
  }
}

/** Convert TXT/CSV → PDF Blob */
async function textToPdfBlob(file) {
  const text = await readAsText(file);
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const html = `
    <pre style="
      font-family: 'Courier New', monospace;
      font-size: 12px;
      line-height: 1.5;
      color: #111;
      white-space: pre-wrap;
      word-break: break-word;
    ">${escaped}</pre>
  `;

  return htmlToPdfBlob(html, file.name);
}

/**
 * Main export — for office files returns the raw file unchanged (backend converts).
 * For images/text converts client-side. For PDF passes through.
 *
 * @param {File} file
 * @param {function} onProgress
 * @returns {Promise<File>}
 */
export async function convertToPdf(file, onProgress) {
  const ext = getExt(file.name);

  // Already PDF — pass through
  if (PDF_EXTS.includes(ext)) {
    return file;
  }

  // Office files (DOCX, XLSX, etc.) — backend converts via LibreOffice
  // Return the raw file; the backend accepts these extensions directly
  if (OFFICE_EXTS.includes(ext)) {
    onProgress?.(`Sending ${file.name} to server for conversion…`);
    return file; // backend will convert and store as PDF
  }

  // Images — convert client-side
  if (IMAGE_EXTS.includes(ext)) {
    onProgress?.(`Converting image ${file.name}…`);
    const pdfBlob = await imageToPdfBlob(file);
    return new File([pdfBlob], file.name.replace(/\.[^.]+$/, ".pdf"), { type: "application/pdf" });
  }

  // Text/CSV — convert client-side
  if (TEXT_EXTS.includes(ext)) {
    onProgress?.(`Converting ${file.name}…`);
    const pdfBlob = await textToPdfBlob(file);
    return new File([pdfBlob], file.name.replace(/\.[^.]+$/, ".pdf"), { type: "application/pdf" });
  }

  throw new Error(`Unsupported file type: .${ext}`);
}

/** Supported extensions for the file picker */
export const SUPPORTED_EXTENSIONS =
  ".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.webp,.bmp,.xlsx,.xls,.txt,.csv";

/** Human-readable label */
export const SUPPORTED_LABEL =
  "PDF, Word (DOC/DOCX), Excel (XLS/XLSX), PowerPoint (PPT/PPTX), Images (JPG/PNG/BMP), Text (TXT/CSV)";

/** Check if a file is supported */
export const isSupported = (file) => {
  const ext = getExt(file.name);
  return [
    ...PDF_EXTS, ...IMAGE_EXTS,
    ...OFFICE_EXTS, ...TEXT_EXTS,
  ].includes(ext);
};
