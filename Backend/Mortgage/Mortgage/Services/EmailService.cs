using MailKit.Security;
using MimeKit;

public class EmailService
{
    private readonly IConfiguration _config;

    public EmailService(IConfiguration config)
    {
        _config = config;
    }

    public async Task SendBrokerWelcomeEmail(string toEmail, string name)
    {
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(
            _config["EmailSettings:SenderName"],
            _config["EmailSettings:SenderEmail"]));
        message.To.Add(MailboxAddress.Parse(toEmail));
        message.Subject = "Welcome to Mortgage Portal";
        message.Body = new TextPart("html")
        {
            Text = $"<h2>Welcome {name}!</h2><p>Your account has been created.</p>"
        };
        await SendEmail(message);
    }

    // virtual → allows FakeEmailService in tests to override without SMTP
    public virtual async Task SendVerificationEmail(string toEmail, string verificationLink)
    {
        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(
            _config["EmailSettings:SenderName"],
            _config["EmailSettings:SenderEmail"]));
        message.To.Add(MailboxAddress.Parse(toEmail));
        message.Subject = "Verify your email";
        message.Body = new TextPart("html")
        {
            Text = $@"
                <h3>Verify your Email</h3>
                <p>Click below to verify your account:</p>
                <a href='{verificationLink}'
                   style='display:inline-block;padding:12px 22px;font-size:16px;
                          font-weight:600;color:#ffffff;background-color:#2563eb;
                          text-decoration:none;border-radius:8px;'>
                   Verify Email
                </a>
                <p style='margin-top:15px;'>This link expires in 30 minutes.</p>"
        };
        await SendEmail(message);
    }

    private async Task SendEmail(MimeMessage message)
    {
        using var client = new MailKit.Net.Smtp.SmtpClient();
        await client.ConnectAsync(
            _config["EmailSettings:SmtpServer"],
            int.Parse(_config["EmailSettings:Port"]),
            SecureSocketOptions.StartTls);
        await client.AuthenticateAsync(
            _config["EmailSettings:SenderEmail"],
            _config["EmailSettings:Password"]);
        await client.SendAsync(message);
        await client.DisconnectAsync(true);
    }
}
