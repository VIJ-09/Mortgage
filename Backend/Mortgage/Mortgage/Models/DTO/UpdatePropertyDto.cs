using Mortgage.Models.DTOs;

namespace Mortgage.Models.DTO
{
    public class UpdatePropertyDto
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
    }
}
