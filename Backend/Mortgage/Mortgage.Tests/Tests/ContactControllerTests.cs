using FluentAssertions;
using Microsoft.AspNetCore.Mvc;
using Mortgage.Models;
using Xunit;
using H = Mortgage.Tests.Helpers.TestHelpers;

namespace Mortgage.Tests.Tests
{
    public class ContactControllerTests
    {
        // ── factory ───────────────────────────────────────────────────────────

        private static ContactController MakeController(
            Mortgage.Data.AppDbContext db,
            long userId,
            string role,
            long? brokerageId = null)
        {
            var ctrl = new ContactController(db);
            H.SetControllerUser(ctrl, userId, role, brokerageId);
            return ctrl;
        }

        // ── GetContactsForBroker ──────────────────────────────────────────────

        [Fact]
        public async Task GetContactsForBroker_ReturnsOnlyOwnContacts()
        {
            var db = H.CreateInMemoryDb();
            db.Contact.Add(new Contact { FirstName = "A", LastName = "One",   CreatedById = 10, CreatedByRole = "Broker" });
            db.Contact.Add(new Contact { FirstName = "B", LastName = "Two",   CreatedById = 10, CreatedByRole = "Broker" });
            db.Contact.Add(new Contact { FirstName = "C", LastName = "Other", CreatedById = 99, CreatedByRole = "Broker" });
            db.SaveChanges();

            var result = await MakeController(db, userId: 10, role: "Broker")
                             .GetContactsForBroker() as OkObjectResult;

            // Cast to IEnumerable<object> — FluentAssertions v8 requires generic IEnumerable
            var data = result!.Value as IEnumerable<object>;
            data.Should().HaveCount(2);
        }

        [Fact]
        public async Task GetContactsForBroker_NoContacts_ReturnsEmptyList()
        {
            var db     = H.CreateInMemoryDb();
            var result = await MakeController(db, userId: 10, role: "Broker")
                             .GetContactsForBroker() as OkObjectResult;

            var data = result!.Value as IEnumerable<object>;
            data.Should().BeEmpty();
        }

        // ── GetContactsForAdmin ───────────────────────────────────────────────

        [Fact]
        public async Task GetContactsForAdmin_ReturnsContactsInBrokerage()
        {
            var db    = H.CreateInMemoryDb();
            var admin = H.SeedAdmin(db, id: 1);
            var prop  = H.SeedProperty(db, brokerId: 10, brokerageId: admin.Id);

            db.Contact.Add(new Contact
            {
                FirstName     = "Deal", LastName = "Contact",
                CreatedById   = 10, CreatedByRole = "Broker",
                PropertyId    = prop.Id, Property = prop
            });
            db.SaveChanges();

            var result = await MakeController(db, userId: admin.Id, role: "BrokerageAdmin")
                             .GetContactsForAdmin() as OkObjectResult;

            var data = result!.Value as IEnumerable<object>;
            data.Should().HaveCountGreaterThan(0);
        }

        // ── CreateContact ─────────────────────────────────────────────────────

        [Fact]
        public async Task CreateContact_ValidData_SavesAndReturnsContact()
        {
            var db  = H.CreateInMemoryDb();
            var dto = new CreateContactDto
            {
                FirstName     = "Rinku",
                LastName      = "Sharma",
                ContactNumber = "9876543210",
                District      = "Chandigarh"
            };

            var result = await MakeController(db, userId: 10, role: "Broker")
                             .CreateContact(dto) as OkObjectResult;

            result.Should().NotBeNull();
            db.Contact.Should().HaveCount(1);
            db.Contact.First().FirstName.Should().Be("Rinku");
        }

        [Fact]
        public async Task CreateContact_PropertyIdIsNull_ContactIsStandalone()
        {
            var db  = H.CreateInMemoryDb();
            var dto = new CreateContactDto { FirstName = "Solo", LastName = "Contact" };

            await MakeController(db, userId: 10, role: "Broker").CreateContact(dto);

            db.Contact.First().PropertyId.Should().BeNull();
        }

        // ── UpdateContact ─────────────────────────────────────────────────────

        [Fact]
        public async Task UpdateContact_OwnContact_UpdatesSuccessfully()
        {
            var db = H.CreateInMemoryDb();
            db.Contact.Add(new Contact
            {
                Id = 1, FirstName = "Old", LastName = "Name",
                CreatedById = 10, CreatedByRole = "Broker"
            });
            db.SaveChanges();

            var dto    = new UpdateContactDto { FirstName = "New", LastName = "Name", ContactNumber = "1234567890" };
            var result = await MakeController(db, userId: 10, role: "Broker").UpdateContact(1, dto);

            result.Should().BeOfType<OkObjectResult>();
            db.Contact.First().FirstName.Should().Be("New");
        }

        [Fact]
        public async Task UpdateContact_ContactNotFound_ReturnsNotFound()
        {
            var db     = H.CreateInMemoryDb();
            var dto    = new UpdateContactDto { FirstName = "X", LastName = "Y" };
            var result = await MakeController(db, userId: 10, role: "Broker").UpdateContact(999, dto);

            result.Should().BeOfType<NotFoundObjectResult>();
        }

        [Fact]
        public async Task UpdateContact_WrongBroker_ReturnsForbid()
        {
            var db = H.CreateInMemoryDb();
            db.Contact.Add(new Contact
            {
                Id = 2, FirstName = "Someone", LastName = "Else",
                CreatedById = 99, CreatedByRole = "Broker"
            });
            db.SaveChanges();

            var dto    = new UpdateContactDto { FirstName = "Hack", LastName = "Attempt" };
            var result = await MakeController(db, userId: 10, role: "Broker").UpdateContact(2, dto);

            result.Should().BeOfType<ForbidResult>();
        }

        // ── DeleteContact ─────────────────────────────────────────────────────

        [Fact]
        public async Task DeleteContact_StandaloneContact_DeletesSuccessfully()
        {
            var db = H.CreateInMemoryDb();
            db.Contact.Add(new Contact
            {
                Id = 3, FirstName = "Delete", LastName = "Me",
                CreatedById = 10, CreatedByRole = "Broker",
                PropertyId  = null
            });
            db.SaveChanges();

            var result = await MakeController(db, userId: 10, role: "Broker").DeleteContact(3);

            result.Should().BeOfType<OkObjectResult>();
            db.Contact.Should().BeEmpty();
        }

        [Fact]
        public async Task DeleteContact_DealLinkedContact_ReturnsBadRequest()
        {
            var db   = H.CreateInMemoryDb();
            var prop = H.SeedProperty(db, brokerId: 10);

            db.Contact.Add(new Contact
            {
                Id = 4, FirstName = "Linked", LastName = "Contact",
                CreatedById = 10, CreatedByRole = "Broker",
                PropertyId  = prop.Id
            });
            db.SaveChanges();

            var result = await MakeController(db, userId: 10, role: "Broker").DeleteContact(4);

            result.Should().BeOfType<BadRequestObjectResult>();
            db.Contact.Should().HaveCount(1);
        }

        [Fact]
        public async Task DeleteContact_NotFound_ReturnsNotFound()
        {
            var db     = H.CreateInMemoryDb();
            var result = await MakeController(db, userId: 10, role: "Broker").DeleteContact(999);

            result.Should().BeOfType<NotFoundObjectResult>();
        }
    }
}
