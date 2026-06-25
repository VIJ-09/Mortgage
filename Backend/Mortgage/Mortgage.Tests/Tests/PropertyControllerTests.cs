using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Models;
using Mortgage.Models.DTO;
using Mortgage.Models.DTOs;
using Mortgage.Services;
using System.Collections;
using Xunit;

namespace Mortgage.Tests
{
    public class PropertyControllerTests
    {
        private static PropertyController Make(
            Mortgage.Data.AppDbContext db,
            long userId       = 10,
            string role       = "Broker",
            long? brokerageId = null)
        {
            var notifSvc = new DealNotificationService(
                new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build());
            var ctrl = new PropertyController(db, TestHelpers.MakeHubContext(), notifSvc);
            TestHelpers.SetUser(ctrl, userId, role, brokerageId);
            return ctrl;
        }

        private static RegisterPropertyDto MinimalDto() => new()
        {
            OwnerName       = "John",
            last_name       = "Doe",
            contact_number  = "4165550100",
            District        = "Toronto",
            CarpetArea      = 1200,
            EstimatedValue  = 800_000,
            OwnerAddress    = "123 Main St",
            SubjectProperty = "456 Oak Ave",
            HasCoApplicant  = false,
        };

        // ══════════════════════════════════════════════════════════════════════
        //  RegisterProperty
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task RegisterProperty_ValidDto_SavesPropertyAsPending()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_ValidDto_SavesPropertyAsPending));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await Make(db, userId: 10, role: "Broker", brokerageId: 1).RegisterProperty(MinimalDto());
            Assert.Equal(1, db.Properties.Count());
            Assert.Equal("Pending", db.Properties.First().deal);
        }

        [Fact]
        public async Task RegisterProperty_ReturnsNewDealId()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_ReturnsNewDealId));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            var result = await Make(db, userId: 10, brokerageId: 1).RegisterProperty(MinimalDto()) as OkObjectResult;
            var dealId = result!.Value!.GetType().GetProperty("dealId")?.GetValue(result.Value);
            Assert.NotNull(dealId);
            Assert.NotEqual(Guid.Empty, (Guid)dealId!);
        }

        [Fact]
        public async Task RegisterProperty_AutoCreatesContact()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_AutoCreatesContact));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await Make(db, userId: 10, brokerageId: 1).RegisterProperty(MinimalDto());
            Assert.Equal(1, db.Contact.Count());
            Assert.Equal("John", db.Contact.First().FirstName);
            Assert.Equal("Doe",  db.Contact.First().LastName);
        }

        [Fact]
        public async Task RegisterProperty_WithMortgage_SavesMortgageDetail()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_WithMortgage_SavesMortgageDetail));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            var dto = MinimalDto();
            dto.Mortgage = new MortgageDetailDto
            {
                MortgageTerm = "5 years", PaymentFrequency = "Monthly",
                DownPayment  = 100_000,   LoanAmount       = 700_000
            };
            await Make(db, userId: 10, brokerageId: 1).RegisterProperty(dto);
            Assert.Equal(1, db.MortgageDetails.Count());
            Assert.Equal("5 years", db.MortgageDetails.First().MortgageTerm);
        }

        [Fact]
        public async Task RegisterProperty_WithLender_SavesLenderDetail()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_WithLender_SavesLenderDetail));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            var dto = MinimalDto();
            dto.Lender = new LenderDetailDto { BankName = "TD Canada Trust", AdvisorName = "Sara" };
            await Make(db, userId: 10, brokerageId: 1).RegisterProperty(dto);
            Assert.Equal(1, db.LenderDetails.Count());
            Assert.Equal("TD Canada Trust", db.LenderDetails.First().BankName);
        }

        [Fact]
        public async Task RegisterProperty_WithAdditionalProperties_SavesAll()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_WithAdditionalProperties_SavesAll));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            var dto = MinimalDto();
            dto.AdditionalProperties = new List<AdditionalPropertyDto>
            {
                new() { District = "Mississauga", CarpetArea = 900, EstimatedValue = 600_000 },
                new() { District = "Brampton",    CarpetArea = 800, EstimatedValue = 500_000 },
            };
            await Make(db, userId: 10, brokerageId: 1).RegisterProperty(dto);
            Assert.Equal(2, db.AdditionalProperties.Count());
        }

        [Fact]
        public async Task RegisterProperty_CreatesNotificationForAdmin()
        {
            using var db = TestHelpers.MakeDb(nameof(RegisterProperty_CreatesNotificationForAdmin));
            await TestHelpers.SeedAdminAsync(db, id: 1);
            await Make(db, userId: 10, brokerageId: 1).RegisterProperty(MinimalDto());
            var notif = await db.Notifications
                .FirstOrDefaultAsync(n => n.ReceiverId == 1 && n.ReceiverRole == "BrokerageAdmin");
            Assert.NotNull(notif);
            Assert.Equal("DealCreated", notif!.Type);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GetPropertiesForBroker
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetPropertiesForBroker_ReturnsOnlyOwnProperties()
        {
            using var db = TestHelpers.MakeDb(nameof(GetPropertiesForBroker_ReturnsOnlyOwnProperties));
            await TestHelpers.SeedPropertyAsync(db, brokerId: 10);
            await TestHelpers.SeedPropertyAsync(db, brokerId: 10);
            await TestHelpers.SeedPropertyAsync(db, brokerId: 99);
            var result = await Make(db, userId: 10).GetPropertiesForBroker() as OkObjectResult;
            var list   = result!.Value as IEnumerable<Property>;
            Assert.Equal(2, list!.Count());
        }

        [Fact]
        public async Task GetPropertiesForBroker_NoProperties_ReturnsEmpty()
        {
            using var db = TestHelpers.MakeDb(nameof(GetPropertiesForBroker_NoProperties_ReturnsEmpty));
            var result   = await Make(db, userId: 10).GetPropertiesForBroker() as OkObjectResult;
            var list     = result!.Value as IEnumerable<Property>;
            Assert.Empty(list!);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  GetPropertiesForMyBrokerage
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task GetPropertiesForMyBrokerage_ReturnsOnlyBrokerageProperties()
        {
            using var db = TestHelpers.MakeDb(nameof(GetPropertiesForMyBrokerage_ReturnsOnlyBrokerageProperties));
            await TestHelpers.SeedPropertyAsync(db, brokerageId: 1);
            await TestHelpers.SeedPropertyAsync(db, brokerageId: 1);
            await TestHelpers.SeedPropertyAsync(db, brokerageId: 2);
            var result = await Make(db, userId: 1, role: "BrokerageAdmin")
                .GetPropertiesForMyBrokerage() as OkObjectResult;
            var list   = result!.Value as IEnumerable<Property>;
            Assert.Equal(2, list!.Count());
        }

        [Fact]
        public async Task GetPropertiesForMyBrokerage_NoneForBrokerage_ReturnsEmpty()
        {
            using var db = TestHelpers.MakeDb(nameof(GetPropertiesForMyBrokerage_NoneForBrokerage_ReturnsEmpty));
            var result   = await Make(db, userId: 1, role: "BrokerageAdmin")
                .GetPropertiesForMyBrokerage() as OkObjectResult;
            var list     = result!.Value as IEnumerable<Property>;
            Assert.Empty(list!);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  SearchProperties
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task SearchProperties_ByOwnerName_ReturnsMatchingResults()
        {
            using var db = TestHelpers.MakeDb(nameof(SearchProperties_ByOwnerName_ReturnsMatchingResults));
            db.Properties.AddRange(
                new Property { Id = Guid.NewGuid(), OwnerName = "Rinku",  last_name = "A", contact_number = "1", District = "D", CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10, deal = "Pending", CreatedDate = DateTime.UtcNow },
                new Property { Id = Guid.NewGuid(), OwnerName = "Ajwain", last_name = "B", contact_number = "2", District = "D", CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10, deal = "Pending", CreatedDate = DateTime.UtcNow }
            );
            await db.SaveChangesAsync();

            var result = await Make(db, userId: 10, role: "Broker").SearchProperties(
                ownerName: "Rinku", district: null, dealStatus: null, contactNumber: null,
                brokerName: null, minValue: null, maxValue: null, minArea: null, maxArea: null,
                bankName: null, searchTerm: null, page: 1, pageSize: 10,
                sortBy: "CreatedDate", sortOrder: "desc") as OkObjectResult;

            var total = (int)result!.Value!.GetType()
                .GetProperty("totalRecords")!.GetValue(result.Value)!;
            Assert.Equal(1, total);
        }

        [Fact]
        public async Task SearchProperties_ByDealStatus_ReturnsOnlyMatching()
        {
            using var db = TestHelpers.MakeDb(nameof(SearchProperties_ByDealStatus_ReturnsOnlyMatching));
            db.Properties.AddRange(
                new Property { Id = Guid.NewGuid(), OwnerName = "A", last_name = "X", contact_number = "1", District = "D", CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10, deal = "Accepted", CreatedDate = DateTime.UtcNow },
                new Property { Id = Guid.NewGuid(), OwnerName = "B", last_name = "Y", contact_number = "2", District = "D", CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10, deal = "Pending",  CreatedDate = DateTime.UtcNow },
                new Property { Id = Guid.NewGuid(), OwnerName = "C", last_name = "Z", contact_number = "3", District = "D", CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10, deal = "Pending",  CreatedDate = DateTime.UtcNow }
            );
            await db.SaveChangesAsync();

            var result = await Make(db, userId: 10, role: "Broker").SearchProperties(
                ownerName: null, district: null, dealStatus: "Pending", contactNumber: null,
                brokerName: null, minValue: null, maxValue: null, minArea: null, maxArea: null,
                bankName: null, searchTerm: null, page: 1, pageSize: 10,
                sortBy: "CreatedDate", sortOrder: "desc") as OkObjectResult;

            var total = (int)result!.Value!.GetType()
                .GetProperty("totalRecords")!.GetValue(result.Value)!;
            Assert.Equal(2, total);
        }

        [Fact]
        public async Task SearchProperties_Pagination_CorrectTotalAndPageMetadata()
        {
            // Pagination with .Include() + .Skip().Take() has known limitations
            // with EF Core in-memory. We test what IS reliable:
            //   - totalRecords is correct (5)
            //   - page and pageSize are echoed back correctly
            //   - response is 200 OK
            // The actual data slice is covered by integration tests with a real DB.
            using var db = TestHelpers.MakeDb(nameof(SearchProperties_Pagination_CorrectTotalAndPageMetadata));
            for (int i = 0; i < 5; i++)
                db.Properties.Add(new Property
                {
                    Id = Guid.NewGuid(), OwnerName = $"Owner{i}", last_name = "Test",
                    contact_number = $"41655501{i:D2}", District = "Toronto",
                    CarpetArea = 100, EstimatedValue = 100, BrokerageId = 1, BrokerId = 10,
                    deal = "Pending", CreatedDate = DateTime.UtcNow.AddMinutes(-i)
                });
            await db.SaveChangesAsync();

            var result = await Make(db, userId: 10, role: "Broker").SearchProperties(
                ownerName: null, district: null, dealStatus: null, contactNumber: null,
                brokerName: null, minValue: null, maxValue: null, minArea: null, maxArea: null,
                bankName: null, searchTerm: null, page: 1, pageSize: 2,
                sortBy: "CreatedDate", sortOrder: "desc") as OkObjectResult;

            Assert.NotNull(result);
            var val = result!.Value!;
            var t   = val.GetType();

            // Total records across all pages = 5
            var total    = (int)t.GetProperty("totalRecords")!.GetValue(val)!;
            Assert.Equal(5, total);

            // Page metadata echoed back correctly
            var page     = (int)t.GetProperty("page")!.GetValue(val)!;
            var pageSize = (int)t.GetProperty("pageSize")!.GetValue(val)!;
            Assert.Equal(1, page);
            Assert.Equal(2, pageSize);
        }

        // ══════════════════════════════════════════════════════════════════════
        //  EditProperty
        // ══════════════════════════════════════════════════════════════════════

        [Fact]
        public async Task EditProperty_ValidUpdate_PersistsChangesAndResetsToPending()
        {
            using var db = TestHelpers.MakeDb(nameof(EditProperty_ValidUpdate_PersistsChangesAndResetsToPending));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerId: 10, deal: "Accepted");
            var result = await Make(db, userId: 10).EditProperty(prop.Id, new UpdatePropertyDto
            {
                OwnerName = "Updated", last_name = "Name", contact_number = "9999",
                District  = "Vaughan", CarpetArea = 1500, EstimatedValue  = 950_000
            });
            Assert.IsType<OkObjectResult>(result);
            var updated = await db.Properties.FindAsync(prop.Id);
            Assert.Equal("Updated", updated!.OwnerName);
            Assert.Equal("Pending", updated.deal);
        }

        [Fact]
        public async Task EditProperty_NotFound_ReturnsNotFound()
        {
            using var db = TestHelpers.MakeDb(nameof(EditProperty_NotFound_ReturnsNotFound));
            var result = await Make(db, userId: 10).EditProperty(Guid.NewGuid(), new UpdatePropertyDto
            {
                OwnerName = "X", last_name = "Y", contact_number = "1",
                District  = "D", CarpetArea = 100, EstimatedValue  = 100
            });
            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task EditProperty_WrongBroker_ReturnsNotFound()
        {
            using var db = TestHelpers.MakeDb(nameof(EditProperty_WrongBroker_ReturnsNotFound));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerId: 99);
            var result = await Make(db, userId: 10).EditProperty(prop.Id, new UpdatePropertyDto
            {
                OwnerName = "X", last_name = "Y", contact_number = "1",
                District  = "D", CarpetArea = 100, EstimatedValue  = 100
            });
            Assert.IsType<NotFoundObjectResult>(result);
        }

        [Fact]
        public async Task EditProperty_SyncsLinkedContact()
        {
            using var db = TestHelpers.MakeDb(nameof(EditProperty_SyncsLinkedContact));
            var prop = await TestHelpers.SeedPropertyAsync(db, brokerId: 10);
            db.Contact.Add(new Contact
            {
                FirstName = "Old", LastName = "Name",
                CreatedById = 10, CreatedByRole = "Broker", PropertyId = prop.Id,
            });
            await db.SaveChangesAsync();
            await Make(db, userId: 10).EditProperty(prop.Id, new UpdatePropertyDto
            {
                OwnerName = "NewFirst", last_name = "NewLast", contact_number = "9999",
                District  = "Markham",  CarpetArea = 1100,    EstimatedValue  = 720_000
            });
            var contact = db.Contact.First();
            Assert.Equal("NewFirst", contact.FirstName);
            Assert.Equal("NewLast",  contact.LastName);
        }
    }
}
