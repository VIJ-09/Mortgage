using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Mortgage.Models.DTO;
using Mortgage.Services;
using Moq;
using Xunit;
using Microsoft.Extensions.Configuration;

namespace Mortgage.Tests
{
    public class AuthControllerTests
    {
        // ── Helpers ───────────────────────────────────────────────────────────

        // Real JwtService with in-memory config (no mocking needed)
        private static JwtService MakeJwtService() =>
            new JwtService(new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Jwt:Key"]               = "TestSecretKey_MustBe32Chars_HERE!",
                    ["Jwt:Issuer"]            = "TestIssuer",
                    ["Jwt:Audience"]          = "TestAudience",
                    ["Jwt:DurationInMinutes"] = "60",
                })
                .Build());

        // Fake EmailService — overrides SendVerificationEmail to avoid SMTP
        private class FakeEmailService : EmailService
        {
            public string? LastSentTo    { get; private set; }
            public string? LastSentLink  { get; private set; }
            public int     CallCount     { get; private set; }

            public FakeEmailService() : base(new ConfigurationBuilder().Build()) { }

            public override Task SendVerificationEmail(string toEmail, string verificationLink)
            {
                LastSentTo   = toEmail;
                LastSentLink = verificationLink;
                CallCount++;
                return Task.CompletedTask;
            }
        }

        private static AuthController MakeController(
            Mortgage.Data.AppDbContext db,
            JwtService?    jwt   = null,
            EmailService?  email = null) =>
            new AuthController(db, jwt ?? MakeJwtService(), email ?? new FakeEmailService());

        // ══════════════════════════════════════════════════════════════════════
        //  RegisterBrokerageAdmin
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task RegisterBrokerageAdmin_NonGmailEmail_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBrokerageAdmin_NonGmailEmail_ReturnsBadRequest));
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBrokerageAdmin(new RegisterBrokerageAdminDto
            {
                Name = "Admin", gmail = "admin@outlook.com", Password = "Pass123!"
            });

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Only Gmail accounts are allowed.", bad.Value);
        }

        [Fact]
        public async Task RegisterBrokerageAdmin_DuplicateGmail_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBrokerageAdmin_DuplicateGmail_ReturnsBadRequest));
            await TestHelpers.SeedAdminAsync(db, gmail: "taken@gmail.com");
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBrokerageAdmin(new RegisterBrokerageAdminDto
            {
                Name = "Admin2", gmail = "taken@gmail.com", Password = "Pass123!"
            });

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Gmail already registered", bad.Value);
        }

        [Fact]
        public async Task RegisterBrokerageAdmin_ValidInput_ReturnsOkAndSavesAdmin()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBrokerageAdmin_ValidInput_ReturnsOkAndSavesAdmin));
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBrokerageAdmin(new RegisterBrokerageAdminDto
            {
                Name = "Rinku", gmail = "rinku@gmail.com", Password = "SecurePass!"
            });

            var ok = Assert.IsType<OkObjectResult>(result);
            Assert.Equal("Brokerage Admin registered successfully", ok.Value);

            var saved = await db.BrokerageAdmins.FirstOrDefaultAsync(a => a.gmail == "rinku@gmail.com");
            Assert.NotNull(saved);
            Assert.Equal("Rinku", saved.Name);
            Assert.True(BCrypt.Net.BCrypt.Verify("SecurePass!", saved.PasswordHash));
        }

        // ══════════════════════════════════════════════════════════════════════
        //  RegisterBroker
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task RegisterBroker_InvalidBrokerageId_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBroker_InvalidBrokerageId_ReturnsBadRequest));
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBroker(new RegisterBrokerDto
            {
                BAdmin = 999, Name = "Broker", Email = "broker@gmail.com", Password = "Pass!"
            });

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Invalid Brokerage", bad.Value);
        }

        [Fact]
        public async Task RegisterBroker_DuplicateEmail_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBroker_DuplicateEmail_ReturnsBadRequest));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await TestHelpers.SeedBrokerAsync(db, email: "existing@gmail.com");
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBroker(new RegisterBrokerDto
            {
                BAdmin = 1, Name = "New", Email = "existing@gmail.com", Password = "Pass!"
            });

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Email already exists", bad.Value);
        }

        [Fact]
        public async Task RegisterBroker_ValidInput_SendsEmailAndSavesBroker()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBroker_ValidInput_SendsEmailAndSavesBroker));
            await TestHelpers.SeedAdminAsync(db, id: 1);

            var fakeEmail = new FakeEmailService();
            var ctrl      = MakeController(db, email: fakeEmail);

            var result = await ctrl.RegisterBroker(new RegisterBrokerDto
            {
                BAdmin = 1, Name = "NewBroker", Email = "newbroker@gmail.com", Password = "Pass123!"
            });

            // Correct response
            var ok = Assert.IsType<OkObjectResult>(result);
            Assert.Contains("Verification email sent", ok.Value!.ToString());

            // Broker saved, not yet verified
            var saved = await db.Brokers.FirstOrDefaultAsync(b => b.Email == "newbroker@gmail.com");
            Assert.NotNull(saved);
            Assert.False(saved.IsEmailVerified);
            Assert.NotNull(saved.EmailVerificationToken);

            // Email was sent to the right address
            Assert.Equal("newbroker@gmail.com", fakeEmail.LastSentTo);
            Assert.Equal(1, fakeEmail.CallCount);
        }

        [Fact]
        public async Task RegisterBroker_NonGmail_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterBroker_NonGmail_ReturnsBadRequest));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            var ctrl = MakeController(db);

            var result = await ctrl.RegisterBroker(new RegisterBrokerDto
            {
                BAdmin = 1, Name = "X", Email = "x@yahoo.com", Password = "pass"
            });

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Only Gmail accounts are allowed.", bad.Value);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  Login
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task Login_WrongCredentials_ReturnsUnauthorized()
        {
            using var db = TestHelpers.MakeDb(nameof(Login_WrongCredentials_ReturnsUnauthorized));
            var ctrl = MakeController(db);

            var result = await ctrl.Login(new LoginRequestDto
            {
                Username = "nobody@gmail.com", Password = "WrongPass"
            });

            var unauth = Assert.IsType<UnauthorizedObjectResult>(result);
            Assert.Equal("Invalid credentials", unauth.Value);
        }

        [Fact]
        public async Task Login_UnverifiedBroker_ReturnsUnauthorized()
        {
            using var db = TestHelpers.MakeDb(nameof(Login_UnverifiedBroker_ReturnsUnauthorized));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await TestHelpers.SeedBrokerAsync(db, email: "unverified@gmail.com",
                password: "pass", verified: false);
            var ctrl = MakeController(db);

            var result = await ctrl.Login(new LoginRequestDto
            {
                Username = "unverified@gmail.com", Password = "pass"
            });

            var unauth = Assert.IsType<UnauthorizedObjectResult>(result);
            Assert.Equal("Please verify your email before logging in.", unauth.Value);
        }

        [Fact]
        public async Task Login_ValidAdmin_ReturnsTokenAndCorrectRole()
        {
            using var db = TestHelpers.MakeDb(nameof(Login_ValidAdmin_ReturnsTokenAndCorrectRole));
            await TestHelpers.SeedAdminAsync(db, id: 1, gmail: "rinku@gmail.com", password: "adminpass");
            var ctrl = MakeController(db);

            var result = await ctrl.Login(new LoginRequestDto
            {
                Username = "rinku@gmail.com", Password = "adminpass"
            });

            var ok   = Assert.IsType<OkObjectResult>(result);
            var val  = ok.Value!;
            var token = val.GetType().GetProperty("token")?.GetValue(val)?.ToString();
            var role  = val.GetType().GetProperty("user")?.GetValue(val)
                           ?.GetType().GetProperty("role")?.GetValue(
                               val.GetType().GetProperty("user")!.GetValue(val)!)?.ToString();

            Assert.NotNull(token);
            Assert.Equal("BrokerageAdmin", role);
        }

        [Fact]
        public async Task Login_ValidBroker_ReturnsTokenAndBrokerRole()
        {
            using var db = TestHelpers.MakeDb(nameof(Login_ValidBroker_ReturnsTokenAndBrokerRole));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await TestHelpers.SeedBrokerAsync(db, email: "broker@gmail.com",
                password: "brokerpass", verified: true);
            var ctrl = MakeController(db);

            var result = await ctrl.Login(new LoginRequestDto
            {
                Username = "broker@gmail.com", Password = "brokerpass"
            });

            var ok   = Assert.IsType<OkObjectResult>(result);
            var val  = ok.Value!;
            var role = val.GetType().GetProperty("user")?.GetValue(val)
                          ?.GetType().GetProperty("role")?.GetValue(
                              val.GetType().GetProperty("user")!.GetValue(val)!)?.ToString();

            Assert.Equal("Broker", role);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  VerifyEmail
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task VerifyEmail_EmptyToken_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(VerifyEmail_EmptyToken_ReturnsBadRequest));
            var result = await MakeController(db).VerifyEmail("");

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Invalid token.", bad.Value);
        }

        [Fact]
        public async Task VerifyEmail_ExpiredToken_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(VerifyEmail_ExpiredToken_ReturnsBadRequest));
            await TestHelpers.SeedAdminAsync(db, id: 1);

            db.Brokers.Add(new Broker
            {
                UserId = 20, FullName = "X", Email = "x@gmail.com",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("pass", 4),
                Role = "Broker", IsActive = true, CreatedDate = DateTime.UtcNow, BAdmin = 1,
                IsEmailVerified              = false,
                EmailVerificationToken       = "expired_token",
                EmailVerificationTokenExpiry = DateTime.UtcNow.AddMinutes(-1)
            });
            await db.SaveChangesAsync();

            var result = await MakeController(db).VerifyEmail("expired_token");

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Verification token expired.", bad.Value);
        }

        [Fact]
        public async Task VerifyEmail_ValidToken_VerifiesBrokerAndClearsToken()
        {
            using var db = TestHelpers.MakeDb(nameof(VerifyEmail_ValidToken_VerifiesBrokerAndClearsToken));
            await TestHelpers.SeedAdminAsync(db, id: 1);

            var token = Guid.NewGuid().ToString();
            db.Brokers.Add(new Broker
            {
                UserId = 21, FullName = "Y", Email = "y@gmail.com",
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("pass", 4),
                Role = "Broker", IsActive = true, CreatedDate = DateTime.UtcNow, BAdmin = 1,
                IsEmailVerified              = false,
                EmailVerificationToken       = token,
                EmailVerificationTokenExpiry = DateTime.UtcNow.AddMinutes(25)
            });
            await db.SaveChangesAsync();

            var result = await MakeController(db).VerifyEmail(token);

            var ok = Assert.IsType<OkObjectResult>(result);
            Assert.Contains("verified successfully", ok.Value!.ToString());

            var broker = await db.Brokers.FindAsync(21L);
            Assert.True(broker!.IsEmailVerified);
            Assert.Null(broker.EmailVerificationToken);
            Assert.Null(broker.EmailVerificationTokenExpiry);
        }
    }
}
