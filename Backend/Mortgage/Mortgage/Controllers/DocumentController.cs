using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using Mortgage.Models;
using Mortgage.Services;
using System.Security.Claims;
using PdfSharpCore.Pdf;
using PdfSharpCore.Pdf.IO;

[ApiController]
[Route("api/documents")]
public class DocumentController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly DocumentConversionService _converter;

    // Accepted input types — all converted to PDF on the server
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf",
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp",
        ".txt",
        ".docx",
        ".xlsx", ".csv"
    };

    private const long MaxFileSize = 20 * 1024 * 1024; // 20 MB

    public DocumentController(AppDbContext context, DocumentConversionService converter)
    {
        _context   = context;
        _converter = converter;
    }

    // ================= UPLOAD =================
    // Accepts any AllowedExtension, converts everything to PDF before saving.
    // :guid constraint prevents "merge-preview"/"merge-confirm" matching this route.

    [Authorize(Roles = "Broker")]
    [HttpPost("{dealId:guid}")]
    public async Task<IActionResult> UploadDocuments(Guid dealId, [FromForm] List<IFormFile> files)
    {
        if (files == null || files.Count == 0)
            return BadRequest("No files provided.");

        var brokerIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
        if (brokerIdClaim == null) return Unauthorized();
        var brokerId = long.Parse(brokerIdClaim.Value);

        var property = await _context.Properties
            .FirstOrDefaultAsync(p => p.Id == dealId && p.BrokerId == brokerId);
        if (property == null) return NotFound("Deal not found.");

        var uploaded = new List<object>();
        var errors   = new List<string>();

        foreach (var file in files)
        {
            // ── Basic guards ──────────────────────────────────────────────────────
            if (file.Length == 0)
            {
                errors.Add($"{file.FileName}: file is empty.");
                continue;
            }
            if (file.Length > MaxFileSize)
            {
                errors.Add($"{file.FileName}: exceeds 20 MB limit.");
                continue;
            }

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedExtensions.Contains(ext))
            {
                errors.Add($"{file.FileName}: unsupported format '{ext}'. " +
                           "Accepted: PDF, JPG, PNG, GIF, WEBP, BMP, TXT, DOCX, XLSX, CSV.");
                continue;
            }

            // ── Convert to PDF ────────────────────────────────────────────────────
            try
            {
                var (pdfBytes, pdfFileName) = await _converter.ConvertToPdfAsync(file);

                var doc = new DealDocument
                {
                    PropertyId   = dealId,
                    OriginalName = pdfFileName,   // always ends in .pdf
                    ContentType  = "application/pdf",
                    FileSize     = pdfBytes.Length,
                    FileData     = pdfBytes,
                    UploadedAt   = DateTime.UtcNow,
                    UploadedById = brokerId
                };

                _context.DealDocuments.Add(doc);
                await _context.SaveChangesAsync();

                uploaded.Add(new
                {
                    doc.Id,
                    doc.OriginalName,
                    ConvertedFrom = ext == ".pdf" ? null : ext  // tells the frontend it was converted
                });
            }
            catch (NotSupportedException ex)
            {
                errors.Add($"{file.FileName}: {ex.Message}");
            }
            catch (Exception ex)
            {
                errors.Add($"{file.FileName}: conversion failed — {ex.Message}");
            }
        }

        return Ok(new { uploaded, errors });
    }

    // ================= LIST =================

    [Authorize]
    [HttpGet("{dealId:guid}")]
    public async Task<IActionResult> GetDocuments(Guid dealId)
    {
        var docs = await _context.DealDocuments
            .Where(d => d.PropertyId == dealId)
            .OrderByDescending(d => d.UploadedAt)
            .Select(d => new { d.Id, d.OriginalName, d.FileSize, d.UploadedAt })
            .ToListAsync();

        return Ok(docs);
    }

    // ================= DOWNLOAD =================

    [Authorize]
    [HttpGet("{dealId:guid}/download/{id:int}")]
    public async Task<IActionResult> DownloadDocument(Guid dealId, int id)
    {
        var doc = await _context.DealDocuments
            .FirstOrDefaultAsync(d => d.Id == id && d.PropertyId == dealId);

        if (doc == null) return NotFound();

        return File(doc.FileData, doc.ContentType, doc.OriginalName);
    }

    // ================= DELETE =================

    [Authorize(Roles = "Broker")]
    [HttpDelete("{dealId:guid}/{id:int}")]
    public async Task<IActionResult> DeleteDocument(Guid dealId, int id)
    {
        var doc = await _context.DealDocuments
            .FirstOrDefaultAsync(d => d.Id == id && d.PropertyId == dealId);

        if (doc == null) return NotFound();

        _context.DealDocuments.Remove(doc);
        await _context.SaveChangesAsync();
        return Ok();
    }

    // ================= MERGE PREVIEW =================

    [Authorize]
    [HttpPost("merge-preview/{dealId:guid}")]
    public async Task<IActionResult> PreviewMerged(Guid dealId, [FromBody] List<int> docIds)
    {
        try
        {
            var result = await GetOrderedDocs(dealId, docIds);
            if (!result.ok) return BadRequest(new { error = result.error });

            var merged = MergePdfs(result.docs.Select(d => d.FileData).ToList());
            Response.Headers["Content-Disposition"] = "inline; filename=preview.pdf";
            return File(merged, "application/pdf");
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // ================= MERGE CONFIRM =================

    [Authorize]
    [HttpPost("merge-confirm/{dealId:guid}")]
    public async Task<IActionResult> ConfirmMerge(Guid dealId, [FromBody] List<int> docIds)
    {
        try
        {
            var result = await GetOrderedDocs(dealId, docIds);
            if (!result.ok) return BadRequest(new { error = result.error });

            var merged    = MergePdfs(result.docs.Select(d => d.FileData).ToList());
            var userClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userClaim == null) return Unauthorized();
            var userId = long.Parse(userClaim.Value);

            var mergedDoc = new DealDocument
            {
                PropertyId   = dealId,
                OriginalName = $"merged_{DateTime.UtcNow:yyyyMMddHHmmss}.pdf",
                ContentType  = "application/pdf",
                FileSize     = merged.Length,
                FileData     = merged,
                UploadedAt   = DateTime.UtcNow,
                UploadedById = userId
            };

            _context.DealDocuments.Add(mergedDoc);
            await _context.SaveChangesAsync();

            return Ok(new { mergedDoc.Id, mergedDoc.OriginalName });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // ================= HELPERS =================

    private async Task<(bool ok, List<DealDocument> docs, string error)> GetOrderedDocs(
        Guid dealId, List<int> docIds)
    {
        if (docIds == null || docIds.Count < 2)
            return (false, null, "Select at least 2 documents");

        var docs = await _context.DealDocuments
            .Where(d => d.PropertyId == dealId && docIds.Contains(d.Id))
            .ToListAsync();

        if (docs.Count != docIds.Count)
            return (false, null, "Some documents were not found for this deal");

        // Since all stored docs are already PDFs, merging always works
        var ordered = docIds
            .Select(id => docs.FirstOrDefault(d => d.Id == id))
            .Where(d => d != null)
            .ToList();

        return (true, ordered, null);
    }

    private byte[] MergePdfs(List<byte[]> pdfFiles)
    {
        using var outputStream = new MemoryStream();
        using var outputDoc    = new PdfDocument();

        foreach (var pdfBytes in pdfFiles)
        {
            using var inputStream = new MemoryStream(pdfBytes);
            using var inputDoc    = PdfReader.Open(inputStream, PdfDocumentOpenMode.Import);
            for (int i = 0; i < inputDoc.PageCount; i++)
                outputDoc.AddPage(inputDoc.Pages[i]);
        }

        outputDoc.Save(outputStream);
        return outputStream.ToArray();
    }
}
