using BCrypt.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mortgage.Data;
using Mortgage.Models;
using Mortgage.Models.DTO;
using Mortgage.Models.DTOs;
using Mortgage.Services;
using System.Security.Claims;

/// <summary>
/// Handles: register brokerage admin, register broker,
///          login, token refresh, current user, email verification.
/// Route prefix: api/auth  (unchanged — frontend unaffected)
/// </summary>
[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly JwtService _jwtService;
    private readonly EmailService _emailService;

    public AuthController(
        AppDbContext context,
        JwtService jwtService,
        EmailService emailService)
    {
        _context      = context;
        _jwtService   = jwtService;
        _emailService = emailService;
    }

    // ── Register Brokerage Admin ──────────────────────────────────────────────
    [HttpPost("register/brokerage-admin")]
    public async Task<IActionResult> RegisterBrokerageAdmin(RegisterBrokerageAdminDto dto)
    {
        if (!dto.gmail.EndsWith("@gmail.com"))
            return BadRequest("Only Gmail accounts are allowed.");

        if (await _context.BrokerageAdmins.AnyAsync(x => x.gmail == dto.gmail))
            return BadRequest("Gmail already registered");

        var admin = new BrokerageAdmin
        {
            Name         = dto.Name,
            gmail        = dto.gmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password, 11)
        };

        _context.BrokerageAdmins.Add(admin);
        await _context.SaveChangesAsync();
        return Ok("Brokerage Admin registered successfully");
    }

    // ── Register Broker ───────────────────────────────────────────────────────
    [HttpPost("register/broker")]
    public async Task<IActionResult> RegisterBroker(RegisterBrokerDto dto)
    {
        if (!await _context.BrokerageAdmins.AnyAsync(x => x.Id == dto.BAdmin))
            return BadRequest("Invalid Brokerage");

        if (!dto.Email.EndsWith("@gmail.com"))
            return BadRequest("Only Gmail accounts are allowed.");

        if (await _context.Brokers.AnyAsync(x => x.Email == dto.Email))
            return BadRequest("Email already exists");

        var verificationToken = Guid.NewGuid().ToString();
        var tokenExpiry       = DateTime.UtcNow.AddMinutes(30);

        var broker = new Broker
        {
            BAdmin                       = dto.BAdmin,
            FullName                     = dto.Name,
            Email                        = dto.Email,
            Role                         = "Broker",
            IsActive                     = true,
            CreatedDate                  = DateTime.UtcNow,
            PasswordHash                 = BCrypt.Net.BCrypt.HashPassword(dto.Password, 11),
            IsEmailVerified              = false,
            EmailVerificationToken       = verificationToken,
            EmailVerificationTokenExpiry = tokenExpiry
        };

        _context.Brokers.Add(broker);
        await _context.SaveChangesAsync();

        var verificationLink = $"http://localhost:5173/verify-email?token={verificationToken}";
        await _emailService.SendVerificationEmail(dto.Email, verificationLink);

        return Ok("Verification email sent. Please verify your email.");
    }

    // ── Login ─────────────────────────────────────────────────────────────────
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequestDto dto)
    {
        // Try admin first
        var admin = await _context.BrokerageAdmins
            .FirstOrDefaultAsync(x => x.gmail == dto.Username);

        if (admin != null && BCrypt.Net.BCrypt.Verify(dto.Password, admin.PasswordHash))
        {
            var token = _jwtService.GenerateToken(admin.Id, admin.Name, "BrokerageAdmin");
            return Ok(new
            {
                token,
                user = new { userId = admin.Id, name = admin.Name, email = admin.gmail, role = "BrokerageAdmin" }
            });
        }

        // Try broker
        var broker = await _context.Brokers
            .FirstOrDefaultAsync(x => x.Email == dto.Username);

        if (broker != null && BCrypt.Net.BCrypt.Verify(dto.Password, broker.PasswordHash))
        {
            if (!broker.IsEmailVerified)
                return Unauthorized("Please verify your email before logging in.");

            var token = _jwtService.GenerateToken(broker.UserId, broker.FullName, "Broker", broker.BAdmin);
            return Ok(new
            {
                token,
                user = new { userId = broker.UserId, fullName = broker.FullName, adminUserId = broker.BAdmin, email = broker.Email, role = "Broker" }
            });
        }

        return Unauthorized("Invalid credentials");
    }

    // ── Refresh Token ─────────────────────────────────────────────────────────
    [Authorize]
    [HttpPost("refresh")]
    public IActionResult Refresh()
    {
        try
        {
            var newToken = _jwtService.RefreshToken(User.Claims);
            return Ok(new { token = newToken });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { error = ex.Message });
        }
    }

    // ── Current User ──────────────────────────────────────────────────────────
    [Authorize]
    [HttpGet("me")]
    public IActionResult Me() => Ok(new
    {
        userId      = User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
        name        = User.FindFirst(ClaimTypes.Name)?.Value,
        role        = User.FindFirst(ClaimTypes.Role)?.Value,
        brokerageId = User.FindFirst("BrokerageId")?.Value
    });

    // ── Verify Email ──────────────────────────────────────────────────────────
    [HttpGet("verify-email")]
    public async Task<IActionResult> VerifyEmail(string token)
    {
        if (string.IsNullOrEmpty(token))
            return BadRequest("Invalid token.");

        var broker = await _context.Brokers
            .FirstOrDefaultAsync(x => x.EmailVerificationToken == token);

        if (broker == null)
        {
            var alreadyVerified = await _context.Brokers
                .FirstOrDefaultAsync(x => x.IsEmailVerified == true);

            return alreadyVerified != null
                ? Ok("Email already verified. You can login.")
                : BadRequest("Invalid or expired verification link.");
        }

        if (broker.EmailVerificationTokenExpiry == null ||
            broker.EmailVerificationTokenExpiry < DateTime.UtcNow)
            return BadRequest("Verification token expired.");

        broker.IsEmailVerified              = true;
        broker.EmailVerificationToken       = null;
        broker.EmailVerificationTokenExpiry = null;

        await _context.SaveChangesAsync();
        return Ok("Email verified successfully. You can now login.");
    }
}
