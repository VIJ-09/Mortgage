namespace Mortgage.Models.DTO
{
    public class LoginRequestDto
    {
        public string Username { get; set; } = null!;  // Email or Name
        public string Password { get; set; } = null!;
    }

}
