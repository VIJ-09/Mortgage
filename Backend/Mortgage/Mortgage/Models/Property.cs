using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Mortgage.Models
{
    [Table("Properties")]
    public class Property
    {
        [Key]
        public Guid Id { get; set; }

        [Required]
        public string OwnerName { get; set; }
        [Required]
        public string last_name { get; set; }
        [Required]
        public string contact_number { get; set; }

        [Required]
        public string District { get; set; }

        public string? OwnerAddress { get; set; }

        public string? SubjectProperty { get; set; }

        [Column(TypeName = "decimal(10,2)")]
        public decimal CarpetArea { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal EstimatedValue { get; set; }

        public long BrokerageId { get; set; }

        [Required]
        public string deal { get; set; }

        public string? RejectionReason { get; set; }

        // Co-applicant
        public bool HasCoApplicant { get; set; } = false;
        public string? CoApplicantFirstName { get; set; }
        public string? CoApplicantLastName { get; set; }
        public string? CoApplicantContact { get; set; }
        public string? CoApplicantRelation { get; set; }

        public long BrokerId { get; set; }

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        // Navigation
        public BrokerageAdmin BrokerageAdmin { get; set; }
        public MortgageDetail? MortgageDetail { get; set; }
        public LenderDetail? LenderDetail { get; set; }
        public Broker Broker { get; set; }
        public ICollection<AdditionalProperty> AdditionalProperties { get; set; } = new List<AdditionalProperty>();

        // Contact created automatically when deal is registered
        public Contact? Contact { get; set; }
        public ICollection<DealDocument> DealDocuments { get; set; } = new List<DealDocument>();
    }
}
