using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using System.Security.Claims;

/// <summary>
/// Handles: get brokers under a brokerage admin.
/// Route prefix: api/auth  (unchanged — frontend unaffected)
/// </summary>
[ApiController]
[Route("api/auth")]
public class BrokerageController : ControllerBase
{
    private readonly AppDbContext _context;

    public BrokerageController(AppDbContext context)
    {
        _context = context;
    }

    // ── Get Brokers Under Admin ───────────────────────────────────────────────
    [Authorize(Roles = "BrokerageAdmin")]
    [HttpGet("with-admin")]
    public async Task<IActionResult> GetBrokersWithAdmin()
    {
        var adminId = long.Parse(User.FindFirst(ClaimTypes.NameIdentifier).Value);

        var result = await _context.Brokers
            .Where(b => b.BAdmin == adminId)
            .Select(b => new { BrokerId = b.UserId, BrokerName = b.FullName, Email = b.Email })
            .ToListAsync();

        return Ok(result);
    }
}
