using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using System.Security.Claims;

[Route("api/notifications")]
[ApiController]
[Authorize]
public class NotificationController : ControllerBase
{
    private readonly AppDbContext _context;

    public NotificationController(AppDbContext context)
    {
        _context = context;
    }

    private (long userId, string role)? GetUserInfo()
    {
        var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
        var roleClaim = User.FindFirst(ClaimTypes.Role);

        if (userIdClaim == null || roleClaim == null)
            return null;

        return (long.Parse(userIdClaim.Value), roleClaim.Value);
    }

    // ==============================
    // GET MY NOTIFICATIONS
    // ==============================

    [HttpGet("my")]
    [HttpGet] // 👈 allows GET api/notifications
    public async Task<IActionResult> GetMyNotifications()
    {
        var userInfo = GetUserInfo();
        if (userInfo == null)
            return Unauthorized();

        var (userId, role) = userInfo.Value;

        var notifications = await _context.Notifications
            .Where(n => n.ReceiverId == userId &&
                        n.ReceiverRole == role)
            .OrderByDescending(n => n.CreatedAt)
            .Take(20)
            .ToListAsync();

        return Ok(notifications);
    }

    // ==============================
    // GET UNREAD COUNT
    // ==============================

    [HttpGet("unread-count")]
    public async Task<IActionResult> GetUnreadCount()
    {
        var userInfo = GetUserInfo();
        if (userInfo == null)
            return Unauthorized();

        var (userId, role) = userInfo.Value;

        var count = await _context.Notifications
            .CountAsync(n =>
                n.ReceiverId == userId &&
                n.ReceiverRole == role &&
                !n.IsRead);

        return Ok(count);
    }

    // ==============================
    // MARK SINGLE AS READ
    // ==============================

    [HttpPut("mark-as-read/{id}")]
    public async Task<IActionResult> MarkAsRead(long id)
    {
        var userInfo = GetUserInfo();
        if (userInfo == null)
            return Unauthorized();

        var (userId, role) = userInfo.Value;

        var notification = await _context.Notifications
            .FirstOrDefaultAsync(n =>
                n.Id == id &&
                n.ReceiverId == userId &&
                n.ReceiverRole == role);

        if (notification == null)
            return NotFound();

        notification.IsRead = true;
        await _context.SaveChangesAsync();

        return Ok();
    }

    // ==============================
    // MARK ALL AS READ  (Frontend Needs This)
    // ==============================

    [HttpPost("mark-all-read")]
    public async Task<IActionResult> MarkAllAsRead()
    {
        var userInfo = GetUserInfo();
        if (userInfo == null)
            return Unauthorized();

        var (userId, role) = userInfo.Value;

        var notifications = await _context.Notifications
            .Where(n =>
                n.ReceiverId == userId &&
                n.ReceiverRole == role &&
                !n.IsRead)
            .ToListAsync();

        foreach (var n in notifications)
        {
            n.IsRead = true;
        }

        await _context.SaveChangesAsync();

        return Ok();
    }
    // ==============================
    // DELETE NOTIFICATION
    // ==============================

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteNotification(long id)
    {
        var userInfo = GetUserInfo();
        if (userInfo == null)
            return Unauthorized();

        var (userId, role) = userInfo.Value;

        var notification = await _context.Notifications
            .FirstOrDefaultAsync(n =>
                n.Id == id &&
                n.ReceiverId == userId &&
                n.ReceiverRole == role);

        if (notification == null)
            return NotFound();

        _context.Notifications.Remove(notification);
        await _context.SaveChangesAsync();

        return Ok();
    }
}