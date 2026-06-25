using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Xunit;
using H = Mortgage.Tests.Helpers.TestHelpers;

namespace Mortgage.Tests.Tests
{
    /// <summary>
    /// Tests for NotificationController
    /// Covers: GetMyNotifications, GetUnreadCount, MarkAsRead,
    ///         MarkAllAsRead, DeleteNotification
    /// </summary>
    public class NotificationControllerTests
    {
        // ── Factory ───────────────────────────────────────────────────────────

        private static NotificationController Make(
            Mortgage.Data.AppDbContext db,
            long userId = 10,
            string role = "Broker")
        {
            var ctrl = new NotificationController(db);
            H.SetControllerUser(ctrl, userId, role);
            return ctrl;
        }

        // ── Seed helper ───────────────────────────────────────────────────────

        private static Notification SeedNotification(
            Mortgage.Data.AppDbContext db,
            long receiverId   = 10,
            string receiverRole = "Broker",
            bool isRead       = false,
            string type       = "DealDecision",
            string title      = "Deal Accepted")
        {
            var n = new Notification
            {
                ReceiverId   = receiverId,
                ReceiverRole = receiverRole,
                Type         = type,
                Title        = title,
                Message      = "Your deal was accepted.",
                IsRead       = isRead,
                CreatedAt    = DateTime.UtcNow,
            };
            db.Notifications.Add(n);
            db.SaveChanges();
            return n;
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GetMyNotifications
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetMyNotifications_ReturnsOnlyOwnNotifications()
        {
            var db = H.CreateInMemoryDb();
            SeedNotification(db, receiverId: 10, receiverRole: "Broker");
            SeedNotification(db, receiverId: 10, receiverRole: "Broker");
            SeedNotification(db, receiverId: 99, receiverRole: "Broker"); // other user

            var result = await Make(db, userId: 10, role: "Broker")
                .GetMyNotifications() as OkObjectResult;
            var list = result!.Value as IEnumerable<Notification>;

            Assert.Equal(2, list!.Count());
        }

        [Fact]
        public async Task GetMyNotifications_ReturnsNewestFirst()
        {
            var db = H.CreateInMemoryDb();
            var old  = SeedNotification(db, title: "Old");
            var @new = SeedNotification(db, title: "New");

            // Manually set different CreatedAt values
            old.CreatedAt  = DateTime.UtcNow.AddHours(-2);
            @new.CreatedAt = DateTime.UtcNow;
            db.SaveChanges();

            var result = await Make(db).GetMyNotifications() as OkObjectResult;
            var list   = (result!.Value as IEnumerable<Notification>)!.ToList();

            Assert.Equal("New", list[0].Title);
            Assert.Equal("Old", list[1].Title);
        }

        [Fact]
        public async Task GetMyNotifications_EmptyForNewUser_ReturnsEmptyList()
        {
            var db     = H.CreateInMemoryDb();
            var result = await Make(db, userId: 10).GetMyNotifications() as OkObjectResult;
            var list   = result!.Value as IEnumerable<Notification>;

            Assert.Empty(list!);
        }

        [Fact]
        public async Task GetMyNotifications_RoleFilterWorks()
        {
            // Same userId but different roles — should only return matching role
            var db = H.CreateInMemoryDb();
            SeedNotification(db, receiverId: 1, receiverRole: "BrokerageAdmin");
            SeedNotification(db, receiverId: 1, receiverRole: "Broker"); // wrong role for admin

            var result = await Make(db, userId: 1, role: "BrokerageAdmin")
                .GetMyNotifications() as OkObjectResult;
            var list = result!.Value as IEnumerable<Notification>;

            Assert.Single(list!);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GetUnreadCount
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetUnreadCount_ReturnsCorrectCount()
        {
            var db = H.CreateInMemoryDb();
            SeedNotification(db, isRead: false);
            SeedNotification(db, isRead: false);
            SeedNotification(db, isRead: true);  // already read — excluded

            var result = await Make(db).GetUnreadCount() as OkObjectResult;

            Assert.Equal(2, (int)result!.Value!);
        }

        [Fact]
        public async Task GetUnreadCount_AllRead_ReturnsZero()
        {
            var db = H.CreateInMemoryDb();
            SeedNotification(db, isRead: true);
            SeedNotification(db, isRead: true);

            var result = await Make(db).GetUnreadCount() as OkObjectResult;

            Assert.Equal(0, (int)result!.Value!);
        }

        [Fact]
        public async Task GetUnreadCount_NoNotifications_ReturnsZero()
        {
            var db     = H.CreateInMemoryDb();
            var result = await Make(db).GetUnreadCount() as OkObjectResult;

            Assert.Equal(0, (int)result!.Value!);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  MarkAsRead
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task MarkAsRead_ValidNotification_SetsIsReadTrue()
        {
            var db   = H.CreateInMemoryDb();
            var notif = SeedNotification(db, receiverId: 10, isRead: false);

            var result = await Make(db, userId: 10).MarkAsRead(notif.Id);

            Assert.IsType<OkResult>(result);
            Assert.True(db.Notifications.Find(notif.Id)!.IsRead);
        }

        [Fact]
        public async Task MarkAsRead_NotFound_ReturnsNotFound()
        {
            var db     = H.CreateInMemoryDb();
            var result = await Make(db, userId: 10).MarkAsRead(9999);

            Assert.IsType<NotFoundResult>(result);
        }

        [Fact]
        public async Task MarkAsRead_OtherUsersNotification_ReturnsNotFound()
        {
            var db    = H.CreateInMemoryDb();
            var notif = SeedNotification(db, receiverId: 99); // belongs to user 99

            // User 10 tries to mark it as read
            var result = await Make(db, userId: 10).MarkAsRead(notif.Id);

            Assert.IsType<NotFoundResult>(result);
            Assert.False(db.Notifications.Find(notif.Id)!.IsRead); // unchanged
        }

        // ══════════════════════════════════════════════════════════════════════
        //  MarkAllAsRead
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task MarkAllAsRead_MarksAllUnreadNotifications()
        {
            var db = H.CreateInMemoryDb();
            SeedNotification(db, receiverId: 10, isRead: false);
            SeedNotification(db, receiverId: 10, isRead: false);
            SeedNotification(db, receiverId: 10, isRead: true); // already read

            await Make(db, userId: 10).MarkAllAsRead();

            var unread = db.Notifications.Count(n => !n.IsRead && n.ReceiverId == 10);
            Assert.Equal(0, unread);
        }

        [Fact]
        public async Task MarkAllAsRead_OnlyAffectsOwnNotifications()
        {
            var db = H.CreateInMemoryDb();
            SeedNotification(db, receiverId: 10, isRead: false);
            SeedNotification(db, receiverId: 99, isRead: false); // other user

            await Make(db, userId: 10, role: "Broker").MarkAllAsRead();

            // Other user's notification should remain unread
            var otherUnread = db.Notifications
                .Count(n => n.ReceiverId == 99 && !n.IsRead);
            Assert.Equal(1, otherUnread);
        }

        [Fact]
        public async Task MarkAllAsRead_NoNotifications_ReturnsOk()
        {
            var db     = H.CreateInMemoryDb();
            var result = await Make(db, userId: 10).MarkAllAsRead();

            Assert.IsType<OkResult>(result);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  DeleteNotification
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task DeleteNotification_OwnNotification_DeletesSuccessfully()
        {
            var db    = H.CreateInMemoryDb();
            var notif = SeedNotification(db, receiverId: 10);

            var result = await Make(db, userId: 10).DeleteNotification(notif.Id);

            Assert.IsType<OkResult>(result);
            Assert.Equal(0, db.Notifications.Count());
        }

        [Fact]
        public async Task DeleteNotification_NotFound_ReturnsNotFound()
        {
            var db     = H.CreateInMemoryDb();
            var result = await Make(db, userId: 10).DeleteNotification(9999);

            Assert.IsType<NotFoundResult>(result);
        }

        [Fact]
        public async Task DeleteNotification_OtherUsersNotification_ReturnsNotFound()
        {
            var db    = H.CreateInMemoryDb();
            var notif = SeedNotification(db, receiverId: 99); // user 99's notification

            var result = await Make(db, userId: 10).DeleteNotification(notif.Id);

            Assert.IsType<NotFoundResult>(result);
            Assert.Equal(1, db.Notifications.Count()); // not deleted
        }

        [Fact]
        public async Task DeleteNotification_DoesNotDeleteOtherNotifications()
        {
            var db     = H.CreateInMemoryDb();
            var notif1 = SeedNotification(db, receiverId: 10, title: "First");
            var notif2 = SeedNotification(db, receiverId: 10, title: "Second");

            await Make(db, userId: 10).DeleteNotification(notif1.Id);

            Assert.Equal(1, db.Notifications.Count());
            Assert.NotNull(db.Notifications.Find(notif2.Id));
        }
    }
}
