using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("MortgageDetails")]
    public class MortgageDetail
    {
        [Key]
        public Guid Id { get; set; }

        public Guid PropertyId { get; set; }

        public string? MortgageType { get; set; }

        [Required]
        public string MortgageTerm { get; set; }

        public string? AmortizationPeriod { get; set; }

        [Required]
        public string PaymentFrequency { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal DownPayment { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal LoanAmount { get; set; }

        public string? Notes { get; set; }

        // Comma-separated indices of properties this mortgage applies to (e.g. "0,1,2")
        public string? MortgagePropertyIndices { get; set; }

        // Navigation
        public Property Property { get; set; }
    }
}
