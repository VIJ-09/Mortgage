using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("LenderDetails")]
    public class LenderDetail
    {
        [Key]
        public Guid Id { get; set; }

        public Guid PropertyId { get; set; }

        [Required]
        public string BankName { get; set; }

        public string? BranchName { get; set; }

        public string? BranchContact { get; set; }

        [Required]
        public string AdvisorName { get; set; }

        public string? AdvisorContact { get; set; }

        public string? ReferenceNumber { get; set; }

        // Navigation
        public Property Property { get; set; }
    }
}
