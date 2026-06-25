using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("AdditionalProperties")]
    public class AdditionalProperty
    {
        [Key]
        public Guid Id { get; set; }

        public Guid PropertyId { get; set; }

        [Required]
        public string District { get; set; }

        public string? SubjectProperty { get; set; }

        [Column(TypeName = "decimal(10,2)")]
        public decimal CarpetArea { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal EstimatedValue { get; set; }

        // Navigation
        public Property Property { get; set; }
    }
}
