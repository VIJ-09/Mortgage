using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace Mortgage.Models;

[Table("Brokerage_Admin")]
public partial class BrokerageAdmin
{
    [Key]
    public long Id { get; set; }

    [StringLength(200)]
    public string Name { get; set; } = null!;
    public string PasswordHash { get; set; } = null!;
    public ICollection<Broker> Brokers { get; set; }
    public ICollection<Property> Properties { get; set; }

    [StringLength(200)]
    public string gmail { get; set; } = null!;

}
