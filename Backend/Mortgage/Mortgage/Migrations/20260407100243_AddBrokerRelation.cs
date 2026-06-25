using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mortgage.Migrations
{
    /// <inheritdoc />
    public partial class AddBrokerRelation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CoApplicantContact",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoApplicantFirstName",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoApplicantLastName",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoApplicantRelation",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CreatedDate",
                table: "Properties",
                type: "datetime2",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.AddColumn<bool>(
                name: "HasCoApplicant",
                table: "Properties",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "OwnerAddress",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SubjectProperty",
                table: "Properties",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "AdditionalProperties",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PropertyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    District = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SubjectProperty = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CarpetArea = table.Column<decimal>(type: "decimal(10,2)", precision: 10, scale: 2, nullable: false),
                    EstimatedValue = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AdditionalProperties", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AdditionalProperties_Properties_PropertyId",
                        column: x => x.PropertyId,
                        principalTable: "Properties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "LenderDetails",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PropertyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    BankName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    BranchName = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    BranchContact = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    AdvisorName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AdvisorContact = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ReferenceNumber = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LenderDetails", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LenderDetails_Properties_PropertyId",
                        column: x => x.PropertyId,
                        principalTable: "Properties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MortgageDetails",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PropertyId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    MortgageType = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    MortgageTerm = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AmortizationPeriod = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PaymentFrequency = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DownPayment = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    LoanAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    MortgagePropertyIndices = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MortgageDetails", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MortgageDetails_Properties_PropertyId",
                        column: x => x.PropertyId,
                        principalTable: "Properties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Properties_BrokerId",
                table: "Properties",
                column: "BrokerId");

            migrationBuilder.CreateIndex(
                name: "IX_AdditionalProperties_PropertyId",
                table: "AdditionalProperties",
                column: "PropertyId");

            migrationBuilder.CreateIndex(
                name: "IX_LenderDetails_PropertyId",
                table: "LenderDetails",
                column: "PropertyId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MortgageDetails_PropertyId",
                table: "MortgageDetails",
                column: "PropertyId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Properties_Brokers_BrokerId",
                table: "Properties",
                column: "BrokerId",
                principalTable: "Brokers",
                principalColumn: "UserId",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Properties_Brokers_BrokerId",
                table: "Properties");

            migrationBuilder.DropTable(
                name: "AdditionalProperties");

            migrationBuilder.DropTable(
                name: "LenderDetails");

            migrationBuilder.DropTable(
                name: "MortgageDetails");

            migrationBuilder.DropIndex(
                name: "IX_Properties_BrokerId",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "CoApplicantContact",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "CoApplicantFirstName",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "CoApplicantLastName",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "CoApplicantRelation",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "CreatedDate",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "HasCoApplicant",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "OwnerAddress",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "SubjectProperty",
                table: "Properties");
        }
    }
}
