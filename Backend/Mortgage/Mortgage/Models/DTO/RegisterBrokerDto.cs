using System.ComponentModel.DataAnnotations;

public class RegisterBrokerDto
{
    public int BAdmin { get; set; }
    public string Name { get; set; }
    [Required]
    [EmailAddress]
    [RegularExpression(@"^[a-zA-Z0-9._%+-]+@gmail\.com$",
        ErrorMessage = "Only valid Gmail addresses are allowed.")]
    public string Email { get; set; }
    public string Password { get; set; }
}
