using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace Mortgage.Models;

public partial class Broker
{
    [Key]
    public long UserId { get; set; }

    [StringLength(200)]
    public string FullName { get; set; } = null!;

    [StringLength(200)]
    public string Email { get; set; } = null!;

    public string PasswordHash { get; set; } = null!;

    [StringLength(50)]
    public string Role { get; set; } = null!;

    public bool IsActive { get; set; }

    [Column(TypeName = "datetime")]
    public DateTime CreatedDate { get; set; }

    [Column("b_admin")]
    public long BAdmin { get; set; }

    [ForeignKey(nameof(BAdmin))]
    public BrokerageAdmin BrokerAdmin { get; set; } = null!;
    public bool IsEmailVerified { get; set; } = false;

    public string? EmailVerificationToken { get; set; }

    public DateTime? EmailVerificationTokenExpiry { get; set; }

}
