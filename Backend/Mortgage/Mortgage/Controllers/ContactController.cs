using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using Mortgage.Models;
using System.Security.Claims;

[ApiController]
[Route("api/contacts")]
public class ContactController : ControllerBase
{
    private readonly AppDbContext _context;

    public ContactController(AppDbContext context)
    {
        _context = context;
    }

    // =========================================================
    // GET ALL CONTACTS FOR BROKER
    // =========================================================
    [Authorize(Roles = "Broker")]
    [HttpGet]
    public async Task<IActionResult> GetContactsForBroker()
    {
        try
        {
            var brokerId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

            var contacts = await _context.Contact
                .Include(c => c.Property)
                .Where(c => c.CreatedById == brokerId)
                .Select(c => new
                {
                    c.Id,
                    c.FirstName,
                    c.LastName,
                    c.ContactNumber,
                    c.Address,
                    c.District,
                    c.PropertyId,
                    dealStatus      = c.Property != null ? c.Property.deal : (string?)null,
                    subjectProperty = c.Property != null ? c.Property.SubjectProperty : null,
                })
                .ToListAsync();

            return Ok(contacts);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // =========================================================
    // GET ALL CONTACTS FOR ADMIN
    // =========================================================
    [Authorize(Roles = "BrokerageAdmin")]
    [HttpGet("brokerage")]
    public async Task<IActionResult> GetContactsForAdmin()
    {
        try
        {
            var adminId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

            var contacts = await _context.Contact
                .Include(c => c.Property)
                    .ThenInclude(p => p.Broker)
                .Where(c => c.CreatedById == adminId ||
                            (c.Property != null && c.Property.BrokerageId == adminId))
                .Select(c => new
                {
                    c.Id,
                    c.FirstName,
                    c.LastName,
                    c.ContactNumber,
                    c.Address,
                    c.District,
                    c.PropertyId,
                    dealStatus      = c.Property != null ? c.Property.deal : (string?)null,
                    subjectProperty = c.Property != null ? c.Property.SubjectProperty : null,
                    brokerName      = c.Property != null && c.Property.Broker != null
                                        ? c.Property.Broker.FullName : null,
                })
                .Distinct()
                .ToListAsync();

            return Ok(contacts);
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // =========================================================
    // CREATE STANDALONE CONTACT (BROKER + ADMIN)
    // =========================================================
    [Authorize]
    [HttpPost]
    public async Task<IActionResult> CreateContact([FromBody] CreateContactDto dto)
    {
        try
        {
            var userId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);
            var role   = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value ?? "Broker";

            var contact = new Contact
            {
                FirstName     = dto.FirstName,
                LastName      = dto.LastName,
                ContactNumber = dto.ContactNumber,
                Address       = dto.Address,
                District      = dto.District,
                PropertyId    = null,   // standalone — no deal linked
                CreatedById   = userId,
                CreatedByRole = role,
            };

            _context.Contact.Add(contact);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                contact.Id,
                contact.FirstName,
                contact.LastName,
                contact.ContactNumber,
                contact.Address,
                contact.District,
                contact.PropertyId,
                dealStatus      = (string?)null,
                subjectProperty = (string?)null,
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // =========================================================
    // UPDATE CONTACT (BROKER + ADMIN, only their own contacts)
    // =========================================================
    [Authorize]
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateContact(int id, [FromBody] UpdateContactDto dto)
    {
        try
        {
            var userId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);
            var role   = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;

            var contact = await _context.Contact
                .Include(c => c.Property)
                .FirstOrDefaultAsync(c => c.Id == id);

            if (contact == null)
                return NotFound("Contact not found");

            // Brokers can only edit their own contacts
            // Admins can edit any contact in their brokerage
            bool canEdit = role == "BrokerageAdmin"
                ? (contact.CreatedById == userId ||
                   (contact.Property != null && contact.Property.BrokerageId == userId))
                : contact.CreatedById == userId ||
                  (contact.Property != null && contact.Property.BrokerId == userId);

            if (!canEdit)
                return Forbid();

            contact.FirstName     = dto.FirstName;
            contact.LastName      = dto.LastName;
            contact.ContactNumber = dto.ContactNumber;
            contact.Address       = dto.Address;
            contact.District      = dto.District;

            await _context.SaveChangesAsync();
            return Ok("Contact updated successfully");
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }

    // =========================================================
    // DELETE CONTACT (BROKER + ADMIN, only standalone contacts)
    // =========================================================
    [Authorize]
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteContact(int id)
    {
        try
        {
            var userId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);
            var role   = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;

            var contact = await _context.Contact
                .Include(c => c.Property)
                .FirstOrDefaultAsync(c => c.Id == id);

            if (contact == null)
                return NotFound("Contact not found");

            // Only allow deleting standalone contacts (not deal-linked ones)
            if (contact.PropertyId != null)
                return BadRequest("Deal-linked contacts cannot be deleted. They are removed automatically when the deal is deleted.");

            bool canDelete = role == "BrokerageAdmin"
                ? contact.CreatedById == userId
                : contact.CreatedById == userId;

            if (!canDelete)
                return Forbid();

            _context.Contact.Remove(contact);
            await _context.SaveChangesAsync();
            return Ok("Contact deleted successfully");
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message, inner = ex.InnerException?.Message });
        }
    }
}

public class CreateContactDto
{
    public string FirstName { get; set; }
    public string LastName { get; set; }
    public string? ContactNumber { get; set; }
    public string? Address { get; set; }
    public string? District { get; set; }
}

public class UpdateContactDto
{
    public string FirstName { get; set; }
    public string LastName { get; set; }
    public string? ContactNumber { get; set; }
    public string? Address { get; set; }
    public string? District { get; set; }
}
