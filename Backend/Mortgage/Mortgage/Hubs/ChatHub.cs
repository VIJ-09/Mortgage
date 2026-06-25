using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using System.Security.Claims;

namespace Mortgage.Hubs
{
    [Authorize]
    public class ChatHub : Hub
    {
        public override async Task OnConnectedAsync()
        {
            var userId = Context.User?
                .FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (!string.IsNullOrEmpty(userId))
            {
                await Groups.AddToGroupAsync(
                    Context.ConnectionId,
                    $"user-{userId}"
                );
            }

            await base.OnConnectedAsync();
        }

        // 🔹 Generic Private Message
        public async Task SendPrivateMessage(string receiverUserId, string message)
        {
            var senderId = Context.User?
                .FindFirst(ClaimTypes.NameIdentifier)?.Value;

            var senderName = Context.User?.Identity?.Name;

            var payload = new
            {
                SenderId = senderId,
                SenderName = senderName,
                Message = message,
                SentAt = DateTime.UtcNow
            };

            // Send to receiver
            await Clients.Group($"user-{receiverUserId}")
                .SendAsync("ReceiveMessage", payload);

            // Send back to sender
            await Clients.Group($"user-{senderId}")
                .SendAsync("ReceiveMessage", payload);
        }
    }
}