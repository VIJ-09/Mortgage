// Root-level bridge so AuthControllerTests and DealControllerTests
// (which use namespace Mortgage.Tests) can call TestHelpers without
// a fully-qualified name. All logic lives in Mortgage.Tests.Helpers.TestHelpers.

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Mortgage.Data;
using Mortgage.Hubs;
using Mortgage.Models;

namespace Mortgage.Tests
{
    internal static class TestHelpers
    {
        // DB
        public static AppDbContext MakeDb(string? dbName = null)
            => Helpers.TestHelpers.CreateInMemoryDb(dbName);

        // Identity
        public static void SetUser(Microsoft.AspNetCore.Mvc.ControllerBase ctrl,
            long userId, string role, long? brokerageId = null)
            => Helpers.TestHelpers.SetControllerUser(ctrl, userId, role, brokerageId);

        // SignalR
        public static IHubContext<NotificationHub> MakeHubContext()
            => Helpers.TestHelpers.MakeHubContext();

        // Seed — async wrappers used by AuthControllerTests / DealControllerTests
        public static Task<BrokerageAdmin> SeedAdminAsync(AppDbContext db,
            long id = 1, string gmail = "admin@gmail.com", string password = "adminpass")
            => Helpers.TestHelpers.SeedAdminAsync(db, id, gmail, password);

        public static Task<Broker> SeedBrokerAsync(AppDbContext db,
            long userId = 10, long bAdminId = 1,
            string email = "broker@gmail.com", string password = "brokerpass",
            bool verified = true)
            => Helpers.TestHelpers.SeedBrokerAsync(db, userId, bAdminId, email, password, verified);

        public static Task<Property> SeedPropertyAsync(AppDbContext db,
            Guid? id = null, long brokerageId = 1, long brokerId = 10,
            string deal = "Pending")
            => Helpers.TestHelpers.SeedPropertyAsync(db, brokerId, brokerageId, deal);
    }
}
