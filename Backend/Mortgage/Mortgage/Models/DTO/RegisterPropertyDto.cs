using System.ComponentModel.DataAnnotations;

namespace Mortgage.Models.DTOs
{
    public class RegisterPropertyDto
    {
        // ── Owner ──────────────────────────────────────────
        public string OwnerName { get; set; }
        public string last_name { get; set; }
        public string contact_number { get; set; }

        // ── Property ───────────────────────────────────────
        public string District { get; set; }
        public decimal CarpetArea { get; set; }
        public decimal EstimatedValue { get; set; }

        // ── Owner Address ──────────────────────────────────
        public string? OwnerAddress { get; set; }

        // ── Subject Property ──────────────────────────────
        public string? SubjectProperty { get; set; }

        // ── Co-applicant ───────────────────────────────────
        public bool HasCoApplicant { get; set; } = false;
        public string? CoApplicantFirstName { get; set; }
        public string? CoApplicantLastName { get; set; }
        public string? CoApplicantContact { get; set; }
        public string? CoApplicantRelation { get; set; }

        // ── Mortgage ───────────────────────────────────────
        public MortgageDetailDto? Mortgage { get; set; }

        // ── Lender ─────────────────────────────────────────
        public LenderDetailDto? Lender { get; set; }

        // ── Additional Properties ──────────────────────────
        public List<AdditionalPropertyDto>? AdditionalProperties { get; set; }
    }

    public class AdditionalPropertyDto
    {
        public string District { get; set; }
        public string? SubjectProperty { get; set; }
        public decimal CarpetArea { get; set; }
        public decimal EstimatedValue { get; set; }
    }

    public class MortgageDetailDto
    {
        public string? MortgageType { get; set; }
        public string MortgageTerm { get; set; }
        public string? AmortizationPeriod { get; set; }
        public string PaymentFrequency { get; set; }
        public decimal DownPayment { get; set; }
        public decimal LoanAmount { get; set; }
        public string? Notes { get; set; }
        public string? MortgagePropertyIndices { get; set; }
    }

    public class LenderDetailDto
    {
        public string BankName { get; set; }
        public string? BranchName { get; set; }
        public string? BranchContact { get; set; }
        public string AdvisorName { get; set; }
        public string? AdvisorContact { get; set; }
        public string? ReferenceNumber { get; set; }
    }
}
