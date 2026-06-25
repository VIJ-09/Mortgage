using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Mortgage.Models.DTO;
using Xunit;

namespace Mortgage.Tests
{
    public class DealControllerTests
    {
        // ── factory ───────────────────────────────────────────────────────────

        private static DealController MakeController(
            Mortgage.Data.AppDbContext db, long adminId)
        {
            var ctrl = new DealController(db, TestHelpers.MakeHubContext());
            TestHelpers.SetUser(ctrl, adminId, "BrokerageAdmin");
            return ctrl;
        }

        // ══════════════════════════════════════════════════════════════════════
        //  UpdateDeal — happy and sad paths
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task UpdateDeal_PropertyNotFound_ReturnsNotFound()
        {
            using var db   = TestHelpers.MakeDb(nameof(UpdateDeal_PropertyNotFound_ReturnsNotFound));
            var       ctrl = MakeController(db, adminId: 1);

            var result = await ctrl.UpdateDeal(Guid.NewGuid(),
                new UpdateDealDto { Deal = "Accepted" });

            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task UpdateDeal_PropertyBelongsToOtherAdmin_ReturnsNotFound()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_PropertyBelongsToOtherAdmin_ReturnsNotFound));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerageId: 99); // admin 99, not 1
            var ctrl = MakeController(db, adminId: 1);

            var result = await ctrl.UpdateDeal(prop.Id,
                new UpdateDealDto { Deal = "Accepted" });

            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task UpdateDeal_InvalidDealState_ReturnsBadRequest()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_InvalidDealState_ReturnsBadRequest));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerageId: 1);
            var ctrl = MakeController(db, adminId: 1);

            var result = await ctrl.UpdateDeal(prop.Id,
                new UpdateDealDto { Deal = "InReview" }); // invalid state

            var bad = Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal("Invalid deal state", bad.Value);
        }

        [Fact]
        public async Task UpdateDeal_AcceptDeal_ReturnsOkAndPersistsDealStatus()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_AcceptDeal_ReturnsOkAndPersistsDealStatus));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerageId: 1);
            var ctrl = MakeController(db, adminId: 1);

            var result = await ctrl.UpdateDeal(prop.Id,
                new UpdateDealDto { Deal = "Accepted" });

            // Correct response
            var ok = Assert.IsType<OkObjectResult>(result);
            Assert.Equal("Deal Accepted", ok.Value);

            // Persisted
            var updated = await db.Properties.FindAsync(prop.Id);
            Assert.Equal("Accepted", updated!.deal);
            Assert.Null(updated.RejectionReason); // no rejection reason on accept
        }

        [Fact]
        public async Task UpdateDeal_RejectDeal_PersistsRejectionReason()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_RejectDeal_PersistsRejectionReason));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerageId: 1);
            var ctrl = MakeController(db, adminId: 1);

            var result = await ctrl.UpdateDeal(prop.Id, new UpdateDealDto
            {
                Deal            = "Rejected",
                RejectionReason = "Value too low"
            });

            var ok = Assert.IsType<OkObjectResult>(result);
            Assert.Equal("Deal Rejected", ok.Value);

            var updated = await db.Properties.FindAsync(prop.Id);
            Assert.Equal("Rejected",      updated!.deal);
            Assert.Equal("Value too low", updated.RejectionReason);
        }

        [Fact]
        public async Task UpdateDeal_AcceptDeal_ClearsAnyPreviousRejectionReason()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_AcceptDeal_ClearsAnyPreviousRejectionReason));

            // Seed a previously-rejected property
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerageId: 1, deal: "Rejected");
            var p    = await db.Properties.FindAsync(prop.Id);
            p!.RejectionReason = "Old reason";
            await db.SaveChangesAsync();

            var ctrl = MakeController(db, adminId: 1);

            await ctrl.UpdateDeal(prop.Id, new UpdateDealDto { Deal = "Accepted" });

            var updated = await db.Properties.FindAsync(prop.Id);
            Assert.Equal("Accepted", updated!.deal);
            Assert.Null(updated.RejectionReason); // old reason wiped
        }

        [Fact]
        public async Task UpdateDeal_WithBroker_CreatesNotificationRecord()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateDeal_WithBroker_CreatesNotificationRecord));

            // Seed admin + broker + property linked together
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await TestHelpers.SeedBrokerAsync(db, userId: 10, bAdminId: 1);
            var prop = await TestHelpers.SeedPropertyAsync(db,
                brokerageId: 1, brokerId: 10);

            var ctrl = MakeController(db, adminId: 1);

            await ctrl.UpdateDeal(prop.Id,
                new UpdateDealDto { Deal = "Accepted" });

            // A notification was saved in the DB for the broker
            var notification = await db.Notifications
                .FirstOrDefaultAsync(n => n.ReceiverId == 10 && n.Type == "DealDecision");

            Assert.NotNull(notification);
            Assert.Equal("Broker",         notification.ReceiverRole);
            Assert.Equal("Deal Accepted",  notification.Title);
            Assert.Contains("accepted",    notification.Message);
        }
    }
}
