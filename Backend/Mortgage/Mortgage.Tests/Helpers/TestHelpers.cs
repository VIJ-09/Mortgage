using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Moq;
using Mortgage.Data;
using Mortgage.Hubs;
using Mortgage.Models;
using Mortgage.Services;
using System.Security.Claims;

namespace Mortgage.Tests.Helpers
{
    public static class TestHelpers
    {
        // ── In-memory DB ──────────────────────────────────────────────────────

        public static AppDbContext CreateInMemoryDb(string? dbName = null)
        {
            var opts = new DbContextOptionsBuilder<AppDbContext>()
                .UseInMemoryDatabase(dbName ?? Guid.NewGuid().ToString())
                .Options;
            return new AppDbContext(opts);
        }

        // ── Controller user injection ─────────────────────────────────────────

        public static void SetControllerUser(
            ControllerBase controller,
            long userId,
            string role,
            long? brokerageId = null)
        {
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, userId.ToString()),
                new(ClaimTypes.Name,           "Test User"),
                new(ClaimTypes.Role,           role),
            };

            if (brokerageId.HasValue)
                claims.Add(new Claim("BrokerageId", brokerageId.Value.ToString()));

            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestScheme"))
                }
            };
        }

        // ── SignalR hub mock ──────────────────────────────────────────────────

        public static IHubContext<NotificationHub> MakeHubContext()
        {
            var hubMock         = new Mock<IHubContext<NotificationHub>>();
            var clientsMock     = new Mock<IHubClients>();
            var clientProxyMock = new Mock<IClientProxy>();

            hubMock.Setup(h => h.Clients).Returns(clientsMock.Object);
            clientsMock.Setup(c => c.Group(It.IsAny<string>()))
                       .Returns(clientProxyMock.Object);
            clientProxyMock
                .Setup(c => c.SendCoreAsync(
                    It.IsAny<string>(),
                    It.IsAny<object[]>(),
                    It.IsAny<CancellationToken>()))
                .Returns(Task.CompletedTask);

            return hubMock.Object;
        }

        // ── Seed: BrokerageAdmin (sync) ───────────────────────────────────────

        public static BrokerageAdmin SeedAdmin(AppDbContext db, long id = 1,
            string gmail = "admin@gmail.com", string password = "Password123")
        {
            var admin = new BrokerageAdmin
            {
                Id           = id,
                Name         = "Test Admin",
                gmail        = gmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password, 4),
                Brokers      = new List<Broker>(),
                Properties   = new List<Property>()
            };
            db.BrokerageAdmins.Add(admin);
            db.SaveChanges();
            return admin;
        }

        // ── Seed: BrokerageAdmin (async) ──────────────────────────────────────

        public static async Task<BrokerageAdmin> SeedAdminAsync(AppDbContext db,
            long id = 1, string gmail = "admin@gmail.com", string password = "adminpass")
        {
            var admin = new BrokerageAdmin
            {
                Id           = id,
                Name         = "Test Admin",
                gmail        = gmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(password, 4),
                Brokers      = new List<Broker>(),
                Properties   = new List<Property>()
            };
            db.BrokerageAdmins.Add(admin);
            await db.SaveChangesAsync();
            return admin;
        }

        // ── Seed: Broker (sync) ───────────────────────────────────────────────

        public static Broker SeedBroker(AppDbContext db,
            long brokerId   = 10,
            long adminId    = 1,
            string email    = "broker@gmail.com",
            string password = "Password123",
            bool verified   = true)
        {
            var broker = new Broker
            {
                UserId          = brokerId,
                FullName        = "Test Broker",
                Email           = email,
                PasswordHash    = BCrypt.Net.BCrypt.HashPassword(password, 4),
                Role            = "Broker",
                IsActive        = true,
                IsEmailVerified = verified,
                CreatedDate     = DateTime.UtcNow,
                BAdmin          = adminId
            };
            db.Brokers.Add(broker);
            db.SaveChanges();
            return broker;
        }

        // ── Seed: Broker (async) ──────────────────────────────────────────────

        public static async Task<Broker> SeedBrokerAsync(AppDbContext db,
            long userId   = 10,
            long bAdminId = 1,
            string email  = "broker@gmail.com",
            string password = "brokerpass",
            bool verified   = true)
        {
            var broker = new Broker
            {
                UserId          = userId,
                FullName        = "Test Broker",
                Email           = email,
                PasswordHash    = BCrypt.Net.BCrypt.HashPassword(password, 4),
                Role            = "Broker",
                IsActive        = true,
                IsEmailVerified = verified,
                CreatedDate     = DateTime.UtcNow,
                BAdmin          = bAdminId
            };
            db.Brokers.Add(broker);
            await db.SaveChangesAsync();
            return broker;
        }

        // ── Seed: Property (sync) ─────────────────────────────────────────────

        public static Property SeedProperty(AppDbContext db,
            Guid?  id          = null,
            long   brokerId    = 10,
            long   brokerageId = 1,
            string deal        = "Pending")
        {
            var property = new Property
            {
                Id             = id ?? Guid.NewGuid(),
                OwnerName      = "John",
                last_name      = "Doe",
                contact_number = "4165550100",
                District       = "Toronto",
                CarpetArea     = 1200,
                EstimatedValue = 800_000,
                BrokerageId    = brokerageId,
                BrokerId       = brokerId,
                deal           = deal,
                CreatedDate    = DateTime.UtcNow
            };
            db.Properties.Add(property);
            db.SaveChanges();
            return property;
        }

        // ── Seed: Property (async) ────────────────────────────────────────────

        public static async Task<Property> SeedPropertyAsync(AppDbContext db,
            long   brokerId    = 10,
            long   brokerageId = 1,
            string deal        = "Pending")
        {
            var property = new Property
            {
                Id             = Guid.NewGuid(),
                OwnerName      = "John",
                last_name      = "Doe",
                contact_number = "4165550100",
                District       = "Toronto",
                CarpetArea     = 1200,
                EstimatedValue = 800_000,
                BrokerageId    = brokerageId,
                BrokerId       = brokerId,
                deal           = deal,
                CreatedDate    = DateTime.UtcNow
            };
            db.Properties.Add(property);
            await db.SaveChangesAsync();
            return property;
        }

        // ── Seed: DealDocument ────────────────────────────────────────────────

        public static DealDocument SeedDocument(AppDbContext db,
            Guid propertyId, long uploadedById = 10,
            string name = "test.pdf", byte[]? data = null)
        {
            var bytes = data ?? System.Text.Encoding.UTF8.GetBytes("%PDF-1.4 fake");
            var doc = new DealDocument
            {
                PropertyId   = propertyId,
                OriginalName = name,
                ContentType  = "application/pdf",
                FileData     = bytes,
                FileSize     = bytes.Length,
                UploadedAt   = DateTime.UtcNow,
                UploadedById = uploadedById
            };
            db.DealDocuments.Add(doc);
            db.SaveChanges();
            return doc;
        }

        // ── Fake IFormFile ────────────────────────────────────────────────────

        public static IFormFile MakeFakeFile(
            string fileName, string contentType, byte[]? content = null)
        {
            var bytes = content ?? System.Text.Encoding.UTF8.GetBytes("fake content");
            var mock  = new Mock<IFormFile>();
            mock.Setup(f => f.FileName).Returns(fileName);
            mock.Setup(f => f.ContentType).Returns(contentType);
            mock.Setup(f => f.Length).Returns(bytes.Length);
            mock.Setup(f => f.OpenReadStream()).Returns(() => new MemoryStream(bytes));
            mock.Setup(f => f.CopyToAsync(It.IsAny<Stream>(), It.IsAny<CancellationToken>()))
                .Returns<Stream, CancellationToken>(async (dest, _) =>
                    await new MemoryStream(bytes).CopyToAsync(dest));
            return mock.Object;
        }

        // ── JWT service ───────────────────────────────────────────────────────

        public static JwtService CreateJwtService()
        {
            var config = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Jwt:Key"]               = "THIS_IS_A_VERY_SECURE_KEY_123456",
                    ["Jwt:Issuer"]            = "MortgageApp",
                    ["Jwt:Audience"]          = "MortgageAppUsers",
                    ["Jwt:DurationInMinutes"] = "120",
                })
                .Build();
            return new JwtService(config);
        }

        // ── Minimal valid PDF bytes ───────────────────────────────────────────

        public static byte[] MinimalPdfBytes()
        {
            var pdf = new PdfSharpCore.Pdf.PdfDocument();
            pdf.AddPage();
            using var ms = new MemoryStream();
            pdf.Save(ms);
            return ms.ToArray();
        }
    }
}
