using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mortgage.Migrations
{
    /// <inheritdoc />
    public partial class FixBrokerIdOrphanedRows : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Drop the FK constraint temporarily so we can fix the data
            migrationBuilder.DropForeignKey(
                name: "FK_Properties_Brokers_BrokerId",
                table: "Properties");

            // For any existing property where BrokerId = 0 (orphaned rows from before
            // the BrokerId column existed), set BrokerId to the first broker that belongs
            // to the same brokerage. If no broker exists for that brokerage, set to 0
            // (we will re-add FK as nullable-safe below).
            migrationBuilder.Sql(@"
                UPDATE p
                SET p.BrokerId = ISNULL((
                    SELECT TOP 1 b.UserId
                    FROM Brokers b
                    WHERE b.b_admin = p.BrokerageId
                    ORDER BY b.UserId
                ), 0)
                FROM Properties p
                WHERE p.BrokerId = 0
            ");

            // Delete any properties that still have BrokerId = 0 after the fix
            // (means the brokerage has no brokers at all — orphaned data)
            migrationBuilder.Sql(@"
                DELETE FROM Properties WHERE BrokerId = 0
            ");

            // Re-add the FK constraint now that all rows are valid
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

            migrationBuilder.AddForeignKey(
                name: "FK_Properties_Brokers_BrokerId",
                table: "Properties",
                column: "BrokerId",
                principalTable: "Brokers",
                principalColumn: "UserId",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
