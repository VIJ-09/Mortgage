using Microsoft.Extensions.Configuration;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Processing;
using PdfSharpCore.Pdf;
using PdfSharpCore.Drawing;
using System.Diagnostics;

namespace Mortgage.Services
{
    public class DocumentConversionService
    {
        // LibreOffice path — configurable via appsettings, falls back to the confirmed path
        private readonly string _sofficePath;

        private static readonly string TempDir =
            Path.Combine(Path.GetTempPath(), "mortgage_lo_conversions");

        public DocumentConversionService(IConfiguration config)
        {
            _sofficePath = config["LibreOffice:ExecutablePath"]
                ?? @"C:\Program Files\LibreOffice\program\soffice.exe";

            Directory.CreateDirectory(TempDir);
        }

        // ── Public entry point ────────────────────────────────────────────────

        public async Task<(byte[] pdfBytes, string pdfFileName)> ConvertToPdfAsync(
            IFormFile file)
        {
            var ext      = Path.GetExtension(file.FileName).ToLowerInvariant();
            var baseName = Path.GetFileNameWithoutExtension(file.FileName);
            var pdfName  = baseName + ".pdf";

            return ext switch
            {
                // Already a PDF — pass through unchanged
                ".pdf" => (await ReadAllBytesAsync(file), file.FileName),

                // Office documents → LibreOffice (full fidelity, preserves fonts/layout)
                ".doc" or ".docx" or
                ".xls" or ".xlsx" or
                ".ppt" or ".pptx" or
                ".odt" or ".ods"  or ".odp"
                    => (await ConvertViaLibreOfficeAsync(file), pdfName),

                // Images → PdfSharpCore (centre on A4 page)
                ".jpg" or ".jpeg" or
                ".png" or ".gif"  or
                ".webp" or ".bmp"
                    => (await ConvertImageToPdfAsync(file), pdfName),

                // Plain text / CSV → PdfSharpCore (monospace, paginated)
                ".txt" or ".csv"
                    => (await ConvertTextToPdfAsync(file), pdfName),

                _ => throw new NotSupportedException(
                         $"Format '{ext}' is not supported for conversion.")
            };
        }

        // ── LibreOffice headless conversion ───────────────────────────────────
        // Handles DOCX/XLSX/PPTX/ODT etc. with full layout + font fidelity.

        private async Task<byte[]> ConvertViaLibreOfficeAsync(IFormFile file)
        {
            if (!File.Exists(_sofficePath))
                throw new FileNotFoundException(
                    $"LibreOffice not found at: {_sofficePath}. " +
                    "Set LibreOffice:ExecutablePath in appsettings.json.");

            // Unique job folder — avoids collisions under concurrent requests
            var jobId  = Guid.NewGuid().ToString("N");
            var jobDir = Path.Combine(TempDir, jobId);
            Directory.CreateDirectory(jobDir);

            // LibreOffice UserInstallation in job folder prevents lock conflicts
            var profileDir = Path.Combine(jobDir, "lo_profile");
            Directory.CreateDirectory(profileDir);

            // Sanitise filename (spaces confuse LibreOffice's arg parsing on Windows)
            var safeFileName = string.Concat(
                Path.GetFileNameWithoutExtension(file.FileName)
                    .Replace(" ", "_"),
                Path.GetExtension(file.FileName));

            var inputPath  = Path.Combine(jobDir, safeFileName);
            var outputPath = Path.Combine(jobDir,
                Path.GetFileNameWithoutExtension(safeFileName) + ".pdf");

            try
            {
                // Write the uploaded file to disk
                await using (var fs = File.Create(inputPath))
                    await file.CopyToAsync(fs);

                // Build arguments
                // --headless            → no GUI / no splash screen
                // --norestore           → don't try to restore last session
                // --nofirststartwizard  → skip first-run wizard
                // --convert-to pdf      → target format
                // --outdir              → where the PDF is written
                var profileUri = new Uri(profileDir).AbsoluteUri;
                var args = string.Join(" ",
                    $"-env:UserInstallation=\"{profileUri}\"",
                    "--headless",
                    "--norestore",
                    "--nofirststartwizard",
                    "--convert-to pdf",
                    $"--outdir \"{jobDir}\"",
                    $"\"{inputPath}\""
                );

                var psi = new ProcessStartInfo
                {
                    FileName               = _sofficePath,
                    Arguments              = args,
                    RedirectStandardOutput = true,
                    RedirectStandardError  = true,
                    UseShellExecute        = false,
                    CreateNoWindow         = true,
                    WorkingDirectory       = jobDir,
                };

                using var proc = Process.Start(psi)
                    ?? throw new InvalidOperationException(
                        "Failed to start LibreOffice process.");

                // Read stdout/stderr concurrently to avoid deadlock on large output
                var stdoutTask = proc.StandardOutput.ReadToEndAsync();
                var stderrTask = proc.StandardError.ReadToEndAsync();

                // Wait up to 120 seconds
                var exited = await Task.Run(() => proc.WaitForExit(120_000));

                var stdout = await stdoutTask;
                var stderr = await stderrTask;

                if (!exited)
                {
                    try { proc.Kill(entireProcessTree: true); } catch { }
                    throw new TimeoutException(
                        $"LibreOffice conversion timed out (>120s) for: {file.FileName}");
                }

                if (proc.ExitCode != 0)
                    throw new InvalidOperationException(
                        $"LibreOffice exited with code {proc.ExitCode} " +
                        $"for '{file.FileName}'.\nStderr: {stderr}");

                if (!File.Exists(outputPath))
                    throw new FileNotFoundException(
                        $"LibreOffice did not produce a PDF for '{file.FileName}'. " +
                        $"Expected: {outputPath}\nStdout: {stdout}\nStderr: {stderr}");

                return await File.ReadAllBytesAsync(outputPath);
            }
            finally
            {
                // Always clean up temp files
                try { Directory.Delete(jobDir, recursive: true); } catch { /* ignore */ }
            }
        }

        // ── Image → PDF ───────────────────────────────────────────────────────

        private async Task<byte[]> ConvertImageToPdfAsync(IFormFile file)
        {
            await using var stream = file.OpenReadStream();
            using var image = await SixLabors.ImageSharp.Image.LoadAsync(stream);

            const double pageW  = 595;   // A4 width in points
            const double pageH  = 842;   // A4 height in points
            const double margin = 36;    // 0.5 inch
            double usableW = pageW - margin * 2;
            double usableH = pageH - margin * 2;

            double scale = Math.Min(usableW / image.Width, usableH / image.Height);
            double drawW = image.Width  * scale;
            double drawH = image.Height * scale;
            double x     = margin + (usableW - drawW) / 2;
            double y     = margin + (usableH - drawH) / 2;

            // Re-encode as PNG for XImage
            using var pngStream = new MemoryStream();
            await image.SaveAsPngAsync(pngStream);
            pngStream.Position = 0;
            var pngBytes = pngStream.ToArray();

            using var pdfDoc = new PdfDocument();
            var page = pdfDoc.AddPage();
            page.Width  = XUnit.FromPoint(pageW);
            page.Height = XUnit.FromPoint(pageH);

            using var gfx  = XGraphics.FromPdfPage(page);
            using var xImg = XImage.FromStream(() => new MemoryStream(pngBytes));
            gfx.DrawImage(xImg, x, y, drawW, drawH);

            using var outStream = new MemoryStream();
            pdfDoc.Save(outStream);
            return outStream.ToArray();
        }

        // ── TXT / CSV → PDF ───────────────────────────────────────────────────

        private async Task<byte[]> ConvertTextToPdfAsync(IFormFile file)
        {
            using var reader = new StreamReader(file.OpenReadStream());
            var text  = await reader.ReadToEndAsync();
            var lines = text.Replace("\r\n", "\n").Replace("\r", "\n").Split('\n');

            const double pageW   = 595;
            const double pageH   = 842;
            const double marginX = 45;
            const double marginY = 45;
            const double lineH   = 12.5;
            const int    maxCharsPerLine = 110;

            var font  = new XFont("Courier New", 9, XFontStyle.Regular);
            var hFont = new XFont("Arial", 8, XFontStyle.Italic);

            using var pdfDoc = new PdfDocument();
            PdfPage?   page    = null;
            XGraphics? gfx     = null;
            double     y       = 0;
            int        pageNum = 0;

            void NewPage()
            {
                gfx?.Dispose();
                page = pdfDoc.AddPage();
                page.Width  = XUnit.FromPoint(pageW);
                page.Height = XUnit.FromPoint(pageH);
                gfx    = XGraphics.FromPdfPage(page);
                y      = marginY;
                pageNum++;
                // Page header
                gfx.DrawString(file.FileName, hFont, XBrushes.Gray,
                    new XRect(marginX, 18, pageW - marginX * 2, 12), XStringFormats.TopLeft);
                gfx.DrawString($"Page {pageNum}", hFont, XBrushes.Gray,
                    new XRect(marginX, 18, pageW - marginX * 2, 12), XStringFormats.TopRight);
            }

            NewPage();

            foreach (var rawLine in lines)
            {
                // Truncate very long lines
                var line = rawLine.Length > maxCharsPerLine
                    ? rawLine[..maxCharsPerLine] + "…"
                    : rawLine;

                if (y + lineH > pageH - marginY) NewPage();
                gfx!.DrawString(line, font, XBrushes.Black,
                    new XRect(marginX, y, pageW - marginX * 2, lineH), XStringFormats.TopLeft);
                y += lineH;
            }

            gfx?.Dispose();
            using var outStream = new MemoryStream();
            pdfDoc.Save(outStream);
            return outStream.ToArray();
        }

        // ── Helpers ───────────────────────────────────────────────────────────

        private static async Task<byte[]> ReadAllBytesAsync(IFormFile file)
        {
            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);
            return ms.ToArray();
        }
    }
}
