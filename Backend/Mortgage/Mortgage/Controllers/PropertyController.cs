using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using Mortgage.Hubs;
using Mortgage.Models;
using Mortgage.Models.DTO;
using Mortgage.Models.DTOs;
using Mortgage.Services;
using System.Security.Claims;

/// <summary>
/// Handles: register property, get broker properties,
///          get brokerage properties, search, edit property.
/// Route prefix: api/auth  (unchanged — frontend unaffected)
/// </summary>
[ApiController]
[Route("api/auth")]
public class PropertyController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IHubContext<NotificationHub> _hubContext;
    private readonly DealNotificationService _dealNotificationService;

    public PropertyController(
        AppDbContext context,
        IHubContext<NotificationHub> hubContext,
        DealNotificationService dealNotificationService)
    {
        _context                  = context;
        _hubContext               = hubContext;
        _dealNotificationService  = dealNotificationService;
    }

    // ── Register Property ─────────────────────────────────────────────────────
    [Authorize(Roles = "Broker")]
    [HttpPost("register-property")]
    public async Task<IActionResult> RegisterProperty(RegisterPropertyDto dto)
    {
        try
        {
            var brokerId    = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);
            var brokerageId = long.Parse(User.FindFirst("BrokerageId").Value);

            var property = new Property
            {
                Id                   = Guid.NewGuid(),
                OwnerName            = dto.OwnerName,
                last_name            = dto.last_name,
                contact_number       = dto.contact_number,
                District             = dto.District,
                CarpetArea           = dto.CarpetArea,
                EstimatedValue       = dto.EstimatedValue,
                BrokerageId          = brokerageId,
                BrokerId             = brokerId,
                deal                 = "Pending",
                OwnerAddress         = dto.OwnerAddress,
                SubjectProperty      = dto.SubjectProperty,
                HasCoApplicant       = dto.HasCoApplicant,
                CoApplicantFirstName = dto.HasCoApplicant ? dto.CoApplicantFirstName : null,
                CoApplicantLastName  = dto.HasCoApplicant ? dto.CoApplicantLastName  : null,
                CoApplicantContact   = dto.HasCoApplicant ? dto.CoApplicantContact   : null,
                CoApplicantRelation  = dto.HasCoApplicant ? dto.CoApplicantRelation  : null,
            };

            _context.Properties.Add(property);
            await _context.SaveChangesAsync();

            // Auto-save contact from deal owner details
            _context.Contact.Add(new Mortgage.Models.Contact
            {
                FirstName     = dto.OwnerName,
                LastName      = dto.last_name,
                ContactNumber = dto.contact_number,
                Address       = dto.OwnerAddress,
                District      = dto.District,
                PropertyId    = property.Id,
            });
            await _context.SaveChangesAsync();

            if (dto.Mortgage != null)
            {
                _context.MortgageDetails.Add(new MortgageDetail
                {
                    Id                      = Guid.NewGuid(),
                    PropertyId              = property.Id,
                    MortgageType            = dto.Mortgage.MortgageType,
                    MortgageTerm            = dto.Mortgage.MortgageTerm,
                    AmortizationPeriod      = dto.Mortgage.AmortizationPeriod,
                    PaymentFrequency        = dto.Mortgage.PaymentFrequency,
                    DownPayment             = dto.Mortgage.DownPayment,
                    LoanAmount              = dto.Mortgage.LoanAmount,
                    Notes                   = dto.Mortgage.Notes,
                    MortgagePropertyIndices = dto.Mortgage.MortgagePropertyIndices,
                });
            }

            if (dto.Lender != null)
            {
                _context.LenderDetails.Add(new LenderDetail
                {
                    Id              = Guid.NewGuid(),
                    PropertyId      = property.Id,
                    BankName        = dto.Lender.BankName,
                    BranchName      = dto.Lender.BranchName,
                    BranchContact   = dto.Lender.BranchContact,
                    AdvisorName     = dto.Lender.AdvisorName,
                    AdvisorContact  = dto.Lender.AdvisorContact,
                    ReferenceNumber = dto.Lender.ReferenceNumber,
                });
            }

            if (dto.AdditionalProperties != null && dto.AdditionalProperties.Any())
            {
                foreach (var ap in dto.AdditionalProperties)
                {
                    _context.AdditionalProperties.Add(new AdditionalProperty
                    {
                        Id              = Guid.NewGuid(),
                        PropertyId      = property.Id,
                        District        = ap.District,
                        SubjectProperty = ap.SubjectProperty,
                        CarpetArea      = ap.CarpetArea,
                        EstimatedValue  = ap.EstimatedValue,
                    });
                }
            }

            await _context.SaveChangesAsync();

            // Notify admin via SignalR + email
            var admin = await _context.BrokerageAdmins
                .FirstOrDefaultAsync(a => a.Id == brokerageId);

            if (admin != null)
            {
                var notification = new Notification
                {
                    ReceiverId   = admin.Id,
                    ReceiverRole = "BrokerageAdmin",
                    Title        = "New Deal Submitted",
                    Message      = $"Broker submitted a new deal for {property.OwnerName}.",
                    Type         = "DealCreated",
                    ReferenceId  = null
                };

                _context.Notifications.Add(notification);
                await _context.SaveChangesAsync();

                await _hubContext.Clients
                    .Group($"BrokerageAdmin_{admin.Id}")
                    .SendAsync("ReceiveNotification", notification);

                try
                {
                    await _dealNotificationService.SendDealInitiatedEmail(
                        admin.gmail,
                        User.FindFirst(ClaimTypes.Name)?.Value,
                        property.OwnerName,
                        property.EstimatedValue,
                        "http://localhost:5173/?fromDeal=true"
                    );
                }
                catch { /* Email failure must not fail the request */ }
            }

            return Ok(new { message = "Property registered successfully", dealId = property.Id });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message, stack = ex.StackTrace });
        }
    }

    // ── Get Properties for Broker ─────────────────────────────────────────────
    [Authorize(Roles = "Broker")]
    [HttpGet("properties/broker")]
    public async Task<IActionResult> GetPropertiesForBroker()
    {
        try
        {
            var brokerId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

            var properties = await _context.Properties
                .Include(p => p.MortgageDetail)
                .Include(p => p.LenderDetail)
                .Include(p => p.AdditionalProperties)
                .Where(p => p.BrokerId == brokerId)
                .ToListAsync();

            return Ok(properties);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // ── Get Properties for Brokerage Admin ────────────────────────────────────
    [Authorize(Roles = "BrokerageAdmin")]
    [HttpGet("properties/my-brokerage")]
    public async Task<IActionResult> GetPropertiesForMyBrokerage()
    {
        try
        {
            var adminId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

            var properties = await _context.Properties
                .Include(p => p.MortgageDetail)
                .Include(p => p.LenderDetail)
                .Include(p => p.AdditionalProperties)
                .Where(p => p.BrokerageId == adminId)
                .ToListAsync();

            return Ok(properties);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // ── Search Properties ─────────────────────────────────────────────────────
    [Authorize]
    [HttpGet("properties/search")]
    public async Task<IActionResult> SearchProperties(
        string? ownerName, string? district, string? dealStatus,
        string? contactNumber, string? brokerName,
        decimal? minValue, decimal? maxValue, decimal? minArea, decimal? maxArea,
        string? bankName, string? searchTerm,
        int page = 1, int pageSize = 10,
        string? sortBy = "CreatedDate", string? sortOrder = "desc")
    {
        try
        {
            var role   = User.FindFirst(ClaimTypes.Role)?.Value;
            var userId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

            var query = _context.Properties
                .Include(p => p.MortgageDetail)
                .Include(p => p.LenderDetail)
                .Include(p => p.AdditionalProperties)
                .Include(p => p.Broker)
                .AsQueryable();

            if (role == "Broker")
                query = query.Where(p => p.BrokerId == userId);
            else if (role == "BrokerageAdmin")
                query = query.Where(p => p.BrokerageId == userId);

            if (!string.IsNullOrWhiteSpace(ownerName))
                query = query.Where(p => p.OwnerName.Contains(ownerName) || p.last_name.Contains(ownerName));
            if (!string.IsNullOrWhiteSpace(district))
                query = query.Where(p => p.District.Contains(district));
            if (!string.IsNullOrWhiteSpace(dealStatus))
                query = query.Where(p => p.deal == dealStatus);
            if (!string.IsNullOrWhiteSpace(contactNumber))
                query = query.Where(p => p.contact_number.Contains(contactNumber));
            if (!string.IsNullOrWhiteSpace(brokerName))
                query = query.Where(p => p.Broker != null && p.Broker.FullName.Contains(brokerName));
            if (minValue.HasValue) query = query.Where(p => p.EstimatedValue >= minValue.Value);
            if (maxValue.HasValue) query = query.Where(p => p.EstimatedValue <= maxValue.Value);
            if (minArea.HasValue)  query = query.Where(p => p.CarpetArea >= minArea.Value);
            if (maxArea.HasValue)  query = query.Where(p => p.CarpetArea <= maxArea.Value);
            if (!string.IsNullOrWhiteSpace(bankName))
                query = query.Where(p => p.LenderDetail != null && p.LenderDetail.BankName.Contains(bankName));

            if (!string.IsNullOrWhiteSpace(searchTerm))
            {
                query = query.Where(p =>
                    p.OwnerName.Contains(searchTerm)        ||
                    p.last_name.Contains(searchTerm)        ||
                    p.District.Contains(searchTerm)         ||
                    p.contact_number.Contains(searchTerm)   ||
                    p.deal.Contains(searchTerm)             ||
                    (p.Broker != null && p.Broker.FullName.Contains(searchTerm)) ||
                    (p.LenderDetail != null && p.LenderDetail.BankName.Contains(searchTerm))
                );
            }

            query = (sortBy?.ToLower(), sortOrder?.ToLower()) switch
            {
                ("value", "asc")  => query.OrderBy(p => p.EstimatedValue),
                ("value", "desc") => query.OrderByDescending(p => p.EstimatedValue),
                ("area",  "asc")  => query.OrderBy(p => p.CarpetArea),
                ("area",  "desc") => query.OrderByDescending(p => p.CarpetArea),
                ("name",  "asc")  => query.OrderBy(p => p.OwnerName),
                ("name",  "desc") => query.OrderByDescending(p => p.OwnerName),
                _                 => query.OrderByDescending(p => p.CreatedDate)
            };

            var totalRecords = await query.CountAsync();
            var data         = await query.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync();

            return Ok(new { totalRecords, page, pageSize, data });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // ── Edit Property (Broker) ────────────────────────────────────────────────
    [Authorize(Roles = "Broker")]
    [HttpPut("properties/edit/{id}")]
    public async Task<IActionResult> EditProperty(Guid id, UpdatePropertyDto dto)
    {
        var brokerId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

        var property = await _context.Properties
            .Include(p => p.Contact)
            .FirstOrDefaultAsync(p => p.Id == id && p.BrokerId == brokerId);

        if (property == null) return NotFound("Property not found");

        property.OwnerName            = dto.OwnerName;
        property.last_name            = dto.last_name;
        property.contact_number       = dto.contact_number;
        property.District             = dto.District;
        property.CarpetArea           = dto.CarpetArea;
        property.EstimatedValue       = dto.EstimatedValue;
        property.OwnerAddress         = dto.OwnerAddress;
        property.SubjectProperty      = dto.SubjectProperty;
        property.deal                 = "Pending";
        property.HasCoApplicant       = dto.HasCoApplicant;
        property.CoApplicantFirstName = dto.HasCoApplicant ? dto.CoApplicantFirstName : null;
        property.CoApplicantLastName  = dto.HasCoApplicant ? dto.CoApplicantLastName  : null;
        property.CoApplicantContact   = dto.HasCoApplicant ? dto.CoApplicantContact   : null;
        property.CoApplicantRelation  = dto.HasCoApplicant ? dto.CoApplicantRelation  : null;

        // Keep Contact table in sync
        if (property.Contact != null)
        {
            property.Contact.FirstName     = dto.OwnerName;
            property.Contact.LastName      = dto.last_name;
            property.Contact.ContactNumber = dto.contact_number;
            property.Contact.Address       = dto.OwnerAddress;
            property.Contact.District      = dto.District;
        }

        if (dto.Mortgage != null)
        {
            var existing = await _context.MortgageDetails
                .FirstOrDefaultAsync(m => m.PropertyId == property.Id);

            if (existing != null)
            {
                existing.MortgageType            = dto.Mortgage.MortgageType;
                existing.MortgageTerm            = dto.Mortgage.MortgageTerm;
                existing.AmortizationPeriod      = dto.Mortgage.AmortizationPeriod;
                existing.PaymentFrequency        = dto.Mortgage.PaymentFrequency;
                existing.DownPayment             = dto.Mortgage.DownPayment;
                existing.LoanAmount              = dto.Mortgage.LoanAmount;
                existing.Notes                   = dto.Mortgage.Notes;
                existing.MortgagePropertyIndices = dto.Mortgage.MortgagePropertyIndices;
            }
            else
            {
                _context.MortgageDetails.Add(new MortgageDetail
                {
                    Id                 = Guid.NewGuid(),
                    PropertyId         = property.Id,
                    MortgageType       = dto.Mortgage.MortgageType,
                    MortgageTerm       = dto.Mortgage.MortgageTerm,
                    AmortizationPeriod = dto.Mortgage.AmortizationPeriod,
                    PaymentFrequency   = dto.Mortgage.PaymentFrequency,
                    DownPayment        = dto.Mortgage.DownPayment,
                    LoanAmount         = dto.Mortgage.LoanAmount,
                    Notes              = dto.Mortgage.Notes,
                });
            }
        }

        if (dto.Lender != null)
        {
            var existing = await _context.LenderDetails
                .FirstOrDefaultAsync(l => l.PropertyId == property.Id);

            if (existing != null)
            {
                existing.BankName        = dto.Lender.BankName;
                existing.BranchName      = dto.Lender.BranchName;
                existing.BranchContact   = dto.Lender.BranchContact;
                existing.AdvisorName     = dto.Lender.AdvisorName;
                existing.AdvisorContact  = dto.Lender.AdvisorContact;
                existing.ReferenceNumber = dto.Lender.ReferenceNumber;
            }
            else
            {
                _context.LenderDetails.Add(new LenderDetail
                {
                    Id              = Guid.NewGuid(),
                    PropertyId      = property.Id,
                    BankName        = dto.Lender.BankName,
                    BranchName      = dto.Lender.BranchName,
                    BranchContact   = dto.Lender.BranchContact,
                    AdvisorName     = dto.Lender.AdvisorName,
                    AdvisorContact  = dto.Lender.AdvisorContact,
                    ReferenceNumber = dto.Lender.ReferenceNumber,
                });
            }
        }

        await _context.SaveChangesAsync();
        return Ok("Property updated successfully");
    }
}
