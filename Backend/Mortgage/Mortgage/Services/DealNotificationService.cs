using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace Mortgage.Services
{
    public class DealNotificationService
    {
        private readonly IConfiguration _config;

        public DealNotificationService(IConfiguration config)
        {
            _config = config;
        }

        public async Task SendDealInitiatedEmail(
            string adminEmail,
            string brokerName,
            string clientName,
            decimal loanAmount,
            string portalLink
            )
        {
            var message = new MimeMessage();

            message.From.Add(new MailboxAddress(
                _config["EmailSettings:SenderName"],
                _config["EmailSettings:SenderEmail"]
            ));

            message.To.Add(MailboxAddress.Parse(adminEmail));

            message.Subject = "New Deal Initiated 🚀";

            message.Body = new TextPart("html")
            {
                Text = $@"
                <h2>New Deal Initiated</h2>
                <p><strong>Broker:</strong> {brokerName}</p>
                <p><strong>Client:</strong> {clientName}</p>
                <p><strong> Evaluation:</strong> ${loanAmount}</p>
                <br/>
               <a href='{portalLink}'
                  style='background:#16a34a;color:white;padding:10px 18px;
                        text-decoration:none;border-radius:6px;display:inline-block'>
                  View Deal
                </a>
            "
            };

            await SendEmail(message);
        }

        private async Task SendEmail(MimeMessage message)
        {
            using var client = new MailKit.Net.Smtp.SmtpClient();

            await client.ConnectAsync(
                _config["EmailSettings:SmtpServer"],
                int.Parse(_config["EmailSettings:Port"]),
                SecureSocketOptions.StartTls
            );

            await client.AuthenticateAsync(
                _config["EmailSettings:SenderEmail"],
                _config["EmailSettings:Password"]
            );

            await client.SendAsync(message);
            await client.DisconnectAsync(true);
        }
    }
}