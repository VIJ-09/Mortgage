using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using Mortgage.Hubs;
using Mortgage.Models;
using Mortgage.Models.DTO;
using System.Security.Claims;

/// <summary>
/// Handles: update deal status (accept / reject) by brokerage admin.
/// Route prefix: api/auth  (unchanged — frontend unaffected)
/// </summary>
[ApiController]
[Route("api/auth")]
public class DealController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IHubContext<NotificationHub> _hubContext;

    public DealController(
        AppDbContext context,
        IHubContext<NotificationHub> hubContext)
    {
        _context    = context;
        _hubContext = hubContext;
    }

    // ── Update Deal Status (Admin only) ───────────────────────────────────────
    [Authorize(Roles = "BrokerageAdmin")]
    [HttpPut("properties/update-deal/{id}")]
    public async Task<IActionResult> UpdateDeal(Guid id, [FromBody] UpdateDealDto dto)
    {
        var adminId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

        var property = await _context.Properties
            .FirstOrDefaultAsync(p => p.Id == id && p.BrokerageId == adminId);

        if (property == null) return NotFound("Property not found");

        if (dto.Deal != "Accepted" && dto.Deal != "Rejected")
            return BadRequest("Invalid deal state");

        property.deal            = dto.Deal;
        property.RejectionReason = dto.Deal == "Rejected" ? dto.RejectionReason?.Trim() : null;

        await _context.SaveChangesAsync();

        var broker = await _context.Brokers
            .FirstOrDefaultAsync(b => b.UserId == property.BrokerId);

        if (broker != null)
        {
            var baseMessage = $"Your deal for {property.OwnerName} {property.last_name} " +
                              $"has been {dto.Deal.ToLower()} by the admin.";

            var fullMessage = dto.Deal == "Rejected" && !string.IsNullOrWhiteSpace(dto.RejectionReason)
                ? $"{baseMessage} Reason: {dto.RejectionReason.Trim()}"
                : baseMessage;

            var notification = new Notification
            {
                ReceiverId   = broker.UserId,
                ReceiverRole = "Broker",
                Title        = $"Deal {dto.Deal}",
                Message      = fullMessage,
                Type         = "DealDecision",
                ReferenceId  = null
            };

            _context.Notifications.Add(notification);
            await _context.SaveChangesAsync();

            await _hubContext.Clients
                .Group($"Broker_{broker.UserId}")
                .SendAsync("ReceiveNotification", notification);
        }

        return Ok($"Deal {dto.Deal}");
    }
}
