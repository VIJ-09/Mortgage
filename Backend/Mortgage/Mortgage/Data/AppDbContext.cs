using Microsoft.EntityFrameworkCore;
using Mortgage.Models;

namespace Mortgage.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        // Tables
        public DbSet<Contact> Contact { get; set; }
        public DbSet<DealDocument> DealDocuments { get; set; }
        public DbSet<BrokerageAdmin> BrokerageAdmins { get; set; }
        public DbSet<Broker> Brokers { get; set; }
        public DbSet<Property> Properties { get; set; }
        public DbSet<Notification> Notifications { get; set; }
        public DbSet<MortgageDetail> MortgageDetails { get; set; }
        public DbSet<LenderDetail> LenderDetails { get; set; }
        public DbSet<AdditionalProperty> AdditionalProperties { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // Property → BrokerageAdmin
            modelBuilder.Entity<Property>()
                .HasOne(p => p.BrokerageAdmin)
                .WithMany(b => b.Properties)
                .HasForeignKey(p => p.BrokerageId)
                .OnDelete(DeleteBehavior.Cascade);

            // Decimal precision
            modelBuilder.Entity<Property>()
                .Property(p => p.CarpetArea)
                .HasPrecision(10, 2);

            modelBuilder.Entity<Property>()
                .Property(p => p.EstimatedValue)
                .HasPrecision(18, 2);

            // Property → Broker
            modelBuilder.Entity<Property>()
                .HasOne(p => p.Broker)
                .WithMany()
                .HasForeignKey(p => p.BrokerId)
                .OnDelete(DeleteBehavior.Restrict);

            // MortgageDetail → Property (1-to-1)
            modelBuilder.Entity<MortgageDetail>()
                .HasOne(m => m.Property)
                .WithOne(p => p.MortgageDetail)
                .HasForeignKey<MortgageDetail>(m => m.PropertyId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<MortgageDetail>()
                .Property(m => m.DownPayment)
                .HasPrecision(18, 2);

            modelBuilder.Entity<MortgageDetail>()
                .Property(m => m.LoanAmount)
                .HasPrecision(18, 2);

            // LenderDetail → Property (1-to-1)
            modelBuilder.Entity<LenderDetail>()
                .HasOne(l => l.Property)
                .WithOne(p => p.LenderDetail)
                .HasForeignKey<LenderDetail>(l => l.PropertyId)
                .OnDelete(DeleteBehavior.Cascade);

            // AdditionalProperty → Property (1-to-many)
            modelBuilder.Entity<AdditionalProperty>()
                .HasOne(a => a.Property)
                .WithMany(p => p.AdditionalProperties)
                .HasForeignKey(a => a.PropertyId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AdditionalProperty>()
                .Property(a => a.CarpetArea)
                .HasPrecision(10, 2);

            modelBuilder.Entity<AdditionalProperty>()
                .Property(a => a.EstimatedValue)
                .HasPrecision(18, 2);

            // DealDocument → Property (1-to-many)
            modelBuilder.Entity<DealDocument>()
                .HasOne(d => d.Property)
                .WithMany(p => p.DealDocuments)
                .HasForeignKey(d => d.PropertyId)
                .OnDelete(DeleteBehavior.Cascade);

            // Contact → Property (optional 1-to-1)
            // Standalone contacts have no property; deal-linked ones do
            modelBuilder.Entity<Contact>()
                .HasOne(c => c.Property)
                .WithOne(p => p.Contact)
                .HasForeignKey<Contact>(c => c.PropertyId)
                .IsRequired(false)
                .OnDelete(DeleteBehavior.SetNull);

            // Notification indexes
            modelBuilder.Entity<Notification>()
                .HasIndex(n => new { n.ReceiverId, n.ReceiverRole });

            modelBuilder.Entity<Notification>()
                .HasIndex(n => new { n.ReceiverId, n.ReceiverRole, n.IsRead });
        }
    }
}
