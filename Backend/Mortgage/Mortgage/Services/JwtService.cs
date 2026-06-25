using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace Mortgage.Services
{
    public class JwtService
    {
        private readonly IConfiguration _configuration;

        public JwtService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        // Token lifetime for new / refreshed tokens (sliding window = 1 hour)
        private TimeSpan TokenLifetime =>
            TimeSpan.FromMinutes(double.Parse(
                _configuration["Jwt:DurationInMinutes"] ?? "60"
            ));

        private SymmetricSecurityKey SigningKey =>
            new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(_configuration["Jwt:Key"])
            );

        // ── Generate a brand-new token from user data ──────────────────────
        public string GenerateToken(
            long userId,
            string displayName,
            string role,
            long? brokerageId = null)
        {
            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Name,           displayName),
                new Claim(ClaimTypes.Role,           role),
            };

            if (brokerageId.HasValue)
                claims.Add(new Claim("BrokerageId", brokerageId.Value.ToString()));

            return BuildToken(claims);
        }

        // ── Re-issue a token carrying the same claims as an existing token ─
        // Used by the refresh endpoint — preserves userId, role, brokerageId
        // but resets the expiry to now + TokenLifetime (sliding window).
        public string RefreshToken(IEnumerable<Claim> existingClaims)
        {
            // Strip old expiry/issued-at claims — BuildToken sets fresh ones
            var claims = new List<Claim>();
            foreach (var c in existingClaims)
            {
                if (c.Type == JwtRegisteredClaimNames.Exp ||
                    c.Type == JwtRegisteredClaimNames.Iat ||
                    c.Type == JwtRegisteredClaimNames.Nbf)
                    continue;

                claims.Add(c);
            }

            return BuildToken(claims);
        }

        // ── Common token builder ───────────────────────────────────────────
        private string BuildToken(IEnumerable<Claim> claims)
        {
            var creds = new SigningCredentials(SigningKey, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer:             _configuration["Jwt:Issuer"],
                audience:           _configuration["Jwt:Audience"],
                claims:             claims,
                expires:            DateTime.UtcNow.Add(TokenLifetime),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}
