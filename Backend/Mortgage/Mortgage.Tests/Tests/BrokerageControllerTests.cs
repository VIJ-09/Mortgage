using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Xunit;
using H = Mortgage.Tests.Helpers.TestHelpers;

namespace Mortgage.Tests.Tests
{
    /// <summary>
    /// Tests for BrokerageController — GET api/auth/with-admin
    /// Covers: returns brokers under the calling admin, empty list,
    ///         and that brokers from OTHER admins are excluded.
    /// </summary>
    public class BrokerageControllerTests
    {
        private static BrokerageController Make(
            Mortgage.Data.AppDbContext db, long adminId)
        {
            var ctrl = new BrokerageController(db);
            H.SetControllerUser(ctrl, adminId, "BrokerageAdmin");
            return ctrl;
        }

        // ── GetBrokersWithAdmin ───────────────────────────────────────────────

        [Fact]
        public async Task GetBrokersWithAdmin_ReturnsOnlyOwnBrokers()
        {
            var db = H.CreateInMemoryDb();
            H.SeedAdmin(db, id: 1);
            H.SeedAdmin(db, id: 2, gmail: "other@gmail.com");
            H.SeedBroker(db, brokerId: 10, adminId: 1);
            H.SeedBroker(db, brokerId: 11, adminId: 1, email: "second@gmail.com");
            H.SeedBroker(db, brokerId: 99, adminId: 2, email: "other@gmail.com"); // different admin

            var result = await Make(db, adminId: 1).GetBrokersWithAdmin() as OkObjectResult;
            var list   = (result!.Value as IEnumerable<object>)!.ToList();

            Assert.Equal(2, list.Count);
        }

        [Fact]
        public async Task GetBrokersWithAdmin_NobrokerS_ReturnsEmptyList()
        {
            var db = H.CreateInMemoryDb();
            H.SeedAdmin(db, id: 1);

            var result = await Make(db, adminId: 1).GetBrokersWithAdmin() as OkObjectResult;
            var list   = (result!.Value as IEnumerable<object>)!.ToList();

            Assert.Empty(list);
        }

        [Fact]
        public async Task GetBrokersWithAdmin_ReturnsCorrectFields()
        {
            var db = H.CreateInMemoryDb();
            H.SeedAdmin(db, id: 1);
            H.SeedBroker(db, brokerId: 10, adminId: 1, email: "bob@gmail.com");

            var result = await Make(db, adminId: 1).GetBrokersWithAdmin() as OkObjectResult;
            var item   = (result!.Value as IEnumerable<object>)!.First();

            var type      = item.GetType();
            var brokerId  = type.GetProperty("BrokerId")?.GetValue(item);
            var name      = type.GetProperty("BrokerName")?.GetValue(item)?.ToString();
            var email     = type.GetProperty("Email")?.GetValue(item)?.ToString();

            Assert.Equal((long)10,        brokerId);
            Assert.Equal("Test Broker",   name);
            Assert.Equal("bob@gmail.com", email);
        }

        [Fact]
        public async Task GetBrokersWithAdmin_AdminWithManyBrokers_ReturnsAll()
        {
            var db = H.CreateInMemoryDb();
            H.SeedAdmin(db, id: 1);

            for (int i = 0; i < 5; i++)
                H.SeedBroker(db, brokerId: 10 + i, adminId: 1,
                              email: $"broker{i}@gmail.com");

            var result = await Make(db, adminId: 1).GetBrokersWithAdmin() as OkObjectResult;
            var list   = (result!.Value as IEnumerable<object>)!.ToList();

            Assert.Equal(5, list.Count);
        }

        [Fact]
        public async Task GetBrokersWithAdmin_DoesNotReturnBrokersFromOtherAdmins()
        {
            var db = H.CreateInMemoryDb();
            H.SeedAdmin(db, id: 1);
            H.SeedAdmin(db, id: 2, gmail: "admin2@gmail.com");
            H.SeedBroker(db, brokerId: 50, adminId: 2, email: "notmine@gmail.com");

            var result = await Make(db, adminId: 1).GetBrokersWithAdmin() as OkObjectResult;
            var list   = (result!.Value as IEnumerable<object>)!.ToList();

            Assert.Empty(list);
        }
    }
}
