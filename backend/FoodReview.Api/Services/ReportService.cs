using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;

namespace FoodReview.Api.Services;

public class ReportService(IDbConnectionFactory factory)
{
    public async Task<PagedResult<MyReportDto>> GetHistoryAsync(int userId, int page)
    {
        const int pageSize = 10;
        using var conn = factory.CreateConnection();
        using var result = await conn.QueryMultipleAsync("""
            SELECT COUNT(*)::int FROM Reports WHERE ReporterId = @UserId;

            SELECT rep.Id, rep.Reason::int AS Reason, rep.Description,
                rep.Status::int AS Status, rep.CreatedAt, rep.HandledAt,
                p.Name AS PlaceName,
                CASE WHEN p.Status = 1 AND r.Status = 1 THEN p.Slug END AS PlaceSlug,
                r.UserId IS NULL AS ReviewRemoved
            FROM Reports rep
            LEFT JOIN Reviews r ON rep.ReviewId = r.Id
            LEFT JOIN Places p ON r.PlaceId = p.Id
            WHERE rep.ReporterId = @UserId
            ORDER BY rep.CreatedAt DESC, rep.Id DESC
            LIMIT @PageSize OFFSET @Offset;
            """, new { UserId = userId, PageSize = pageSize, Offset = (page - 1) * pageSize });
        var total = await result.ReadSingleAsync<int>();
        var items = (await result.ReadAsync<MyReportDto>()).AsList();
        return new(items, total, page, pageSize, (total + pageSize - 1) / pageSize);
    }

}
