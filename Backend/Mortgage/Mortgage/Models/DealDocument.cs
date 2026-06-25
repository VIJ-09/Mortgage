using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("DealDocuments")]
    public class DealDocument
    {
        [Key]
        public int Id { get; set; }

        public Guid PropertyId { get; set; }

        [ForeignKey(nameof(PropertyId))]
        public Property Property { get; set; }

        [Required]
        public string OriginalName { get; set; }

        [Required]
        public string ContentType { get; set; }

        public long FileSize { get; set; }

        [Required]
        public byte[] FileData { get; set; }

        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

        public long UploadedById { get; set; }
    }
}
