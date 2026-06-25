using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Mortgage.Migrations
{
    /// <inheritdoc />
    public partial class LinkContactToProperty : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // The Contact table already exists in SSMS with:
            // Id (int), FirstName, LastName, ContactNumber, Address, District
            // We just need to add the PropertyId FK column to link it to Properties.

            migrationBuilder.AddColumn<Guid>(
                name: "PropertyId",
                table: "Contact",
                type: "uniqueidentifier",
                nullable: false,
                defaultValue: Guid.Empty);

            migrationBuilder.CreateIndex(
                name: "IX_Contact_PropertyId",
                table: "Contact",
                column: "PropertyId",
                unique: true); // one contact per property

            migrationBuilder.AddForeignKey(
                name: "FK_Contact_Properties_PropertyId",
                table: "Contact",
                column: "PropertyId",
                principalTable: "Properties",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Contact_Properties_PropertyId",
                table: "Contact");

            migrationBuilder.DropIndex(
                name: "IX_Contact_PropertyId",
                table: "Contact");

            migrationBuilder.DropColumn(
                name: "PropertyId",
                table: "Contact");
        }
    }
}
