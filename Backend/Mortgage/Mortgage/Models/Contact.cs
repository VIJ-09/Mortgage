using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("Contact")]
    public class Contact
    {
        [Key]
        public int Id { get; set; }

        [Required]
        public string FirstName { get; set; }

        [Required]
        public string LastName { get; set; }

        public string? ContactNumber { get; set; }

        public string? Address { get; set; }

        public string? District { get; set; }

        // Nullable — standalone contacts have no associated deal
        public Guid? PropertyId { get; set; }

        [ForeignKey(nameof(PropertyId))]
        public Property? Property { get; set; }

        // Who created this contact (broker or admin)
        public long CreatedById { get; set; }
        public string CreatedByRole { get; set; } = "Broker";
    }
}
