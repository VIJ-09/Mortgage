using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Mortgage.Services;
using Moq;
using Xunit;
using H = Mortgage.Tests.Helpers.TestHelpers;

namespace Mortgage.Tests.Tests
{
    /// <summary>
    /// Tests for DocumentController.
    ///
    /// DocumentConversionService.ConvertToPdfAsync is NOT virtual so Moq
    /// cannot mock it directly. We solve this by using a hand-rolled fake
    /// subclass that overrides the behaviour we need.
    /// </summary>
    public class DocumentControllerTests
    {
        // ── Fake converter — subclass that overrides ConvertToPdfAsync ────────
        // Works because C# allows subclassing even without virtual if we use
        // 'new' keyword hiding. We pass it via the base-type parameter so the
        // controller uses our override at runtime.
        private class FakeConverter : DocumentConversionService
        {
            public FakeConverter()
                : base(new Microsoft.Extensions.Configuration
                           .ConfigurationBuilder().Build()) { }

            public new Task<(byte[] pdfBytes, string pdfFileName)>
                ConvertToPdfAsync(IFormFile file)
            {
                var name  = Path.GetFileNameWithoutExtension(file.FileName) + ".pdf";
                var bytes = H.MinimalPdfBytes();
                return Task.FromResult<(byte[], string)>((bytes, name));
            }
        }

        // ── Factory ───────────────────────────────────────────────────────────
        private static DocumentController Make(
            Mortgage.Data.AppDbContext db,
            long userId   = 10,
            string role   = "Broker")
        {
            // Pass the real FakeConverter instance — controller calls the
            // virtual-dispatched ConvertToPdfAsync on the object reference.
            var ctrl = new DocumentController(db, new FakeConverter());
            H.SetControllerUser(ctrl, userId, role);
            return ctrl;
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GetDocuments
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetDocuments_ReturnsDocsForDeal()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            H.SeedDocument(db, prop.Id, name: "doc1.pdf");
            H.SeedDocument(db, prop.Id, name: "doc2.pdf");

            var result = await Make(db).GetDocuments(prop.Id) as OkObjectResult;
            var list   = result!.Value as IEnumerable<object>;

            Assert.Equal(2, list!.Count());
        }

        [Fact]
        public async Task GetDocuments_NoDocsForDeal_ReturnsEmptyList()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            var result = await Make(db).GetDocuments(prop.Id) as OkObjectResult;
            var list   = result!.Value as IEnumerable<object>;

            Assert.Empty(list!);
        }

        [Fact]
        public async Task GetDocuments_DoesNotReturnDocsFromOtherDeals()
        {
            var db    = H.CreateInMemoryDb();
            var prop1 = H.SeedProperty(db, brokerId: 10);
            var prop2 = H.SeedProperty(db, brokerId: 10);
            H.SeedDocument(db, prop1.Id, name: "mine.pdf");
            H.SeedDocument(db, prop2.Id, name: "other.pdf");

            var result = await Make(db).GetDocuments(prop1.Id) as OkObjectResult;
            var list   = result!.Value as IEnumerable<object>;

            Assert.Single(list!);
        }

        [Fact]
        public async Task GetDocuments_ReturnsNewestFirst()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var old  = H.SeedDocument(db, prop.Id, name: "old.pdf");
            var newer = H.SeedDocument(db, prop.Id, name: "new.pdf");
            old.UploadedAt   = DateTime.UtcNow.AddHours(-2);
            newer.UploadedAt = DateTime.UtcNow;
            db.SaveChanges();

            var result = await Make(db).GetDocuments(prop.Id) as OkObjectResult;
            var list   = (result!.Value as IEnumerable<object>)!.ToList();

            var firstName = list[0].GetType()
                .GetProperty("OriginalName")?.GetValue(list[0])?.ToString();
            Assert.Equal("new.pdf", firstName);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  DownloadDocument
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task DownloadDocument_ValidId_ReturnsFileResult()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc  = H.SeedDocument(db, prop.Id, name: "report.pdf");

            var result = await Make(db).DownloadDocument(prop.Id, doc.Id);

            var file = Assert.IsType<FileContentResult>(result);
            Assert.Equal("application/pdf", file.ContentType);
            Assert.Equal("report.pdf",      file.FileDownloadName);
        }

        [Fact]
        public async Task DownloadDocument_NotFound_ReturnsNotFound()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            var result = await Make(db).DownloadDocument(prop.Id, 9999);

            Assert.IsType<NotFoundResult>(result);
        }

        [Fact]
        public async Task DownloadDocument_WrongDealId_ReturnsNotFound()
        {
            var db    = H.CreateInMemoryDb();
            var prop1 = H.SeedProperty(db, brokerId: 10);
            var prop2 = H.SeedProperty(db, brokerId: 10);
            var doc   = H.SeedDocument(db, prop1.Id);

            var result = await Make(db).DownloadDocument(prop2.Id, doc.Id);

            Assert.IsType<NotFoundResult>(result);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  DeleteDocument
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task DeleteDocument_ValidDoc_DeletesSuccessfully()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc  = H.SeedDocument(db, prop.Id);

            var result = await Make(db, userId: 10, role: "Broker")
                .DeleteDocument(prop.Id, doc.Id);

            Assert.IsType<OkResult>(result);
            Assert.Equal(0, db.DealDocuments.Count());
        }

        [Fact]
        public async Task DeleteDocument_NotFound_ReturnsNotFound()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            var result = await Make(db).DeleteDocument(prop.Id, 9999);

            Assert.IsType<NotFoundResult>(result);
        }

        [Fact]
        public async Task DeleteDocument_DoesNotDeleteOtherDocs()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc1 = H.SeedDocument(db, prop.Id, name: "keep.pdf");
            var doc2 = H.SeedDocument(db, prop.Id, name: "delete.pdf");

            await Make(db).DeleteDocument(prop.Id, doc2.Id);

            Assert.Equal(1, db.DealDocuments.Count());
            Assert.NotNull(db.DealDocuments.Find(doc1.Id));
        }

        // ══════════════════════════════════════════════════════════════════════
        //  UploadDocuments — validation guards
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task UploadDocuments_NoFiles_ReturnsBadRequest()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            var result = await Make(db).UploadDocuments(prop.Id, new List<IFormFile>());

            Assert.IsType<BadRequestObjectResult>(result);
        }

        [Fact]
        public async Task UploadDocuments_NullFiles_ReturnsBadRequest()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            var result = await Make(db).UploadDocuments(prop.Id, null!);

            Assert.IsType<BadRequestObjectResult>(result);
        }

        [Fact]
        public async Task UploadDocuments_DealNotFound_ReturnsNotFound()
        {
            var db   = H.CreateInMemoryDb();
            // Do NOT seed a property — deal doesn't exist
            var file = H.MakeFakeFile("test.pdf", "application/pdf");

            var result = await Make(db, userId: 10)
                .UploadDocuments(Guid.NewGuid(), new List<IFormFile> { file });

            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task UploadDocuments_ValidPdf_SavesDocumentToDb()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var file = H.MakeFakeFile("report.pdf", "application/pdf",
                                      H.MinimalPdfBytes());

            var result = await Make(db, userId: 10)
                .UploadDocuments(prop.Id, new List<IFormFile> { file }) as OkObjectResult;

            var val      = result!.Value!;
            var uploaded = val.GetType().GetProperty("uploaded")
                              ?.GetValue(val) as IEnumerable<object>;
            var errors   = val.GetType().GetProperty("errors")
                              ?.GetValue(val) as IEnumerable<object>;

            Assert.Single(uploaded!);
            Assert.Empty(errors!);
            Assert.Equal(1, db.DealDocuments.Count());
        }

        [Fact]
        public async Task UploadDocuments_UnsupportedExtension_ReturnsErrorEntry()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var file = H.MakeFakeFile("virus.exe", "application/octet-stream");

            var result = await Make(db, userId: 10)
                .UploadDocuments(prop.Id, new List<IFormFile> { file }) as OkObjectResult;

            var val    = result!.Value!;
            var errors = val.GetType().GetProperty("errors")
                            ?.GetValue(val) as IEnumerable<object>;

            Assert.Single(errors!);
            Assert.Equal(0, db.DealDocuments.Count());
        }

        [Fact]
        public async Task UploadDocuments_EmptyFile_ReturnsErrorEntry()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var file = H.MakeFakeFile("empty.pdf", "application/pdf",
                                      Array.Empty<byte>());

            var result = await Make(db, userId: 10)
                .UploadDocuments(prop.Id, new List<IFormFile> { file }) as OkObjectResult;

            var val    = result!.Value!;
            var errors = val.GetType().GetProperty("errors")
                            ?.GetValue(val) as IEnumerable<object>;

            Assert.Single(errors!);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  MergePreview / MergeConfirm
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task PreviewMerged_LessThanTwoDocs_ReturnsBadRequest()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc  = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());

            var result = await Make(db).PreviewMerged(prop.Id, new List<int> { doc.Id });

            Assert.IsType<BadRequestObjectResult>(result);
        }

        [Fact]
        public async Task PreviewMerged_DocNotBelongingToDeal_ReturnsBadRequest()
        {
            var db    = H.CreateInMemoryDb();
            var prop1 = H.SeedProperty(db, brokerId: 10);
            var prop2 = H.SeedProperty(db, brokerId: 10);
            var doc1  = H.SeedDocument(db, prop1.Id, data: H.MinimalPdfBytes());
            var doc2  = H.SeedDocument(db, prop2.Id, data: H.MinimalPdfBytes());

            var result = await Make(db).PreviewMerged(prop1.Id,
                new List<int> { doc1.Id, doc2.Id });

            Assert.IsType<BadRequestObjectResult>(result);
        }

        [Fact]
        public async Task PreviewMerged_ValidDocs_ReturnsFileResult()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc1 = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());
            var doc2 = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());

            var ctrl = Make(db);
            ctrl.ControllerContext.HttpContext.Response.Headers.Clear();

            var result = await ctrl.PreviewMerged(prop.Id,
                new List<int> { doc1.Id, doc2.Id });

            Assert.IsType<FileContentResult>(result);
            Assert.Equal("application/pdf",
                ((FileContentResult)result).ContentType);
        }

        [Fact]
        public async Task ConfirmMerge_ValidDocs_SavesMergedDocument()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc1 = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());
            var doc2 = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());
            var initialCount = db.DealDocuments.Count();

            var result = await Make(db, userId: 10)
                .ConfirmMerge(prop.Id, new List<int> { doc1.Id, doc2.Id })
                as OkObjectResult;

            Assert.NotNull(result);
            Assert.Equal(initialCount + 1, db.DealDocuments.Count());

            var name = result!.Value!.GetType()
                .GetProperty("OriginalName")?.GetValue(result.Value)?.ToString();
            Assert.StartsWith("merged_", name);
        }

        [Fact]
        public async Task ConfirmMerge_LessThanTwoDocs_ReturnsBadRequest()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);
            var doc  = H.SeedDocument(db, prop.Id, data: H.MinimalPdfBytes());

            var result = await Make(db, userId: 10)
                .ConfirmMerge(prop.Id, new List<int> { doc.Id });

            Assert.IsType<BadRequestObjectResult>(result);
        }
    }
}
