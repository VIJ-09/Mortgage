using Microsoft.AspNetCore.Mvc;
using Mortgage.Models;
using Xunit;

namespace Mortgage.Tests
{
    public class ContactControllerTests
    {
        // ── factory ───────────────────────────────────────────────────────────

        private static ContactController Make(
            Mortgage.Data.AppDbContext db,
            long userId = 10,
            string role = "Broker")
        {
            var ctrl = new ContactController(db);
            TestHelpers.SetUser(ctrl, userId, role);
            return ctrl;
        }

        // ── seed a standalone contact ─────────────────────────────────────────

        private static async Task<Contact> SeedContact(
            Mortgage.Data.AppDbContext db,
            long createdById = 10,
            Guid? propertyId = null)
        {
            var c = new Contact
            {
                FirstName     = "John",
                LastName      = "Doe",
                ContactNumber = "4165550100",
                Address       = "1 Main St",
                District      = "Toronto",
                CreatedById   = createdById,
                CreatedByRole = "Broker",
                PropertyId    = propertyId,
            };
            db.Contact.Add(c);
            await db.SaveChangesAsync();
            return c;
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GET — broker sees only their own contacts
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetContactsForBroker_ReturnsOnlyOwnContacts()
        {
            using var db = TestHelpers.MakeDb(nameof(GetContactsForBroker_ReturnsOnlyOwnContacts));
            await SeedContact(db, createdById: 10);
            await SeedContact(db, createdById: 99); // another broker

            var result = await Make(db, userId: 10).GetContactsForBroker() as OkObjectResult;
            var list   = result!.Value as System.Collections.IEnumerable;

            Assert.Single(list!.Cast<object>());
        }

        [Fact]
        public async Task GetContactsForBroker_NoContacts_ReturnsEmptyList()
        {
            using var db = TestHelpers.MakeDb(nameof(GetContactsForBroker_NoContacts_ReturnsEmptyList));

            var result = await Make(db, userId: 10).GetContactsForBroker() as OkObjectResult;
            var list   = result!.Value as System.Collections.IEnumerable;

            Assert.Empty(list!.Cast<object>());
        }

        // ══════════════════════════════════════════════════════════════════════
        //  CREATE
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task CreateContact_ValidData_SavesAndReturnsContact()
        {
            using var db = TestHelpers.MakeDb(nameof(CreateContact_ValidData_SavesAndReturnsContact));

            var result = await Make(db, userId: 10).CreateContact(new CreateContactDto
            {
                FirstName = "Alice", LastName = "Smith",
                ContactNumber = "4165550111", District = "North York"
            });

            Assert.IsType<OkObjectResult>(result);
            Assert.Equal(1, db.Contact.Count());

            var saved = db.Contact.First();
            Assert.Equal("Alice",      saved.FirstName);
            Assert.Equal(10,           saved.CreatedById);
            Assert.Null(saved.PropertyId); // standalone — no deal
        }

        [Fact]
        public async Task CreateContact_SetsCreatedByRole()
        {
            using var db = TestHelpers.MakeDb(nameof(CreateContact_SetsCreatedByRole));

            await Make(db, userId: 10, role: "Broker").CreateContact(new CreateContactDto
            {
                FirstName = "Bob", LastName = "Jones"
            });

            Assert.Equal("Broker", db.Contact.First().CreatedByRole);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  UPDATE
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task UpdateContact_OwnContact_UpdatesAllFields()
        {
            using var db  = TestHelpers.MakeDb(nameof(UpdateContact_OwnContact_UpdatesAllFields));
            var contact   = await SeedContact(db, createdById: 10);

            var result = await Make(db, userId: 10).UpdateContact(contact.Id, new UpdateContactDto
            {
                FirstName = "Updated", LastName = "Name",
                ContactNumber = "9999999999", Address = "2 Oak Ave", District = "Scarborough"
            });

            Assert.IsType<OkObjectResult>(result);
            var updated = db.Contact.Find(contact.Id)!;
            Assert.Equal("Updated",    updated.FirstName);
            Assert.Equal("2 Oak Ave",  updated.Address);
        }

        [Fact]
        public async Task UpdateContact_NotFound_ReturnsNotFound()
        {
            using var db = TestHelpers.MakeDb(nameof(UpdateContact_NotFound_ReturnsNotFound));

            var result = await Make(db, userId: 10).UpdateContact(999, new UpdateContactDto
            {
                FirstName = "X", LastName = "Y"
            });

            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task UpdateContact_WrongBroker_ReturnsForbid()
        {
            using var db  = TestHelpers.MakeDb(nameof(UpdateContact_WrongBroker_ReturnsForbid));
            var contact   = await SeedContact(db, createdById: 10);

            var result = await Make(db, userId: 99).UpdateContact(contact.Id, new UpdateContactDto
            {
                FirstName = "Hacker", LastName = "Attack"
            });

            Assert.IsType<ForbidResult>(result);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  DELETE
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task DeleteContact_StandaloneOwnContact_DeletesSuccessfully()
        {
            using var db  = TestHelpers.MakeDb(nameof(DeleteContact_StandaloneOwnContact_DeletesSuccessfully));
            var contact   = await SeedContact(db, createdById: 10);

            var result = await Make(db, userId: 10).DeleteContact(contact.Id);

            Assert.IsType<OkObjectResult>(result);
            Assert.Equal(0, db.Contact.Count());
        }

        [Fact]
        public async Task DeleteContact_DealLinkedContact_ReturnsBadRequest()
        {
            using var db  = TestHelpers.MakeDb(nameof(DeleteContact_DealLinkedContact_ReturnsBadRequest));
            var property  = TestHelpers.SeedPropertyAsync(db).Result;
            var contact   = await SeedContact(db, createdById: 10, propertyId: property.Id);

            var result = await Make(db, userId: 10).DeleteContact(contact.Id);

            Assert.IsType<BadRequestObjectResult>(result);
            Assert.Equal(1, db.Contact.Count()); // not deleted
        }

        [Fact]
        public async Task DeleteContact_NotFound_ReturnsNotFound()
        {
            using var db = TestHelpers.MakeDb(nameof(DeleteContact_NotFound_ReturnsNotFound));

            var result = await Make(db, userId: 10).DeleteContact(999);

            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task DeleteContact_WrongBroker_ReturnsForbid()
        {
            using var db  = TestHelpers.MakeDb(nameof(DeleteContact_WrongBroker_ReturnsForbid));
            var contact   = await SeedContact(db, createdById: 10);

            var result = await Make(db, userId: 99).DeleteContact(contact.Id);

            Assert.IsType<ForbidResult>(result);
            Assert.Equal(1, db.Contact.Count()); // not deleted
        }
    }
}
