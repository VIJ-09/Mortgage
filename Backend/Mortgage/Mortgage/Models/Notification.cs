namespace Mortgage.Models
{
    public class Notification
    {
        public long Id { get; set; }

        public long ReceiverId { get; set; }
        public string ReceiverRole { get; set; }

        public string Title { get; set; }
        public string Message { get; set; }

        public bool IsRead { get; set; } = false;
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        public string? Type { get; set; }
        public long? ReferenceId { get; set; }
    }
}
