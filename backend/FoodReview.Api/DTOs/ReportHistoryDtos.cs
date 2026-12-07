
namespace FoodReview.Api.DTOs;

public record MyReportDto(int Id, string Kind, int Reason, string? Description, int? Status,
    DateTime CreatedAt, DateTime? HandledAt, string? PlaceName, string? PlaceSlug, bool ReviewRemoved);
