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
            SELECT ((SELECT COUNT(*) FROM Reports WHERE ReporterId = @UserId)
                + (SELECT COUNT(*) FROM ContactMessages WHERE ReporterId = @UserId AND ReviewReason IS NOT NULL))::int;

            SELECT * FROM (
                SELECT rep.Id, 'review' AS Kind, rep.Reason::int AS Reason, rep.Description,
                    rep.Status::int AS Status, rep.CreatedAt, rep.HandledAt,
                    p.Name AS PlaceName,
                    CASE WHEN p.Status = 1 AND r.Status = 1 THEN p.Slug END AS PlaceSlug,
                    r.UserId IS NULL AS ReviewRemoved
                FROM Reports rep
                LEFT JOIN Reviews r ON rep.ReviewId = r.Id
                LEFT JOIN Places p ON r.PlaceId = p.Id
                WHERE rep.ReporterId = @UserId
                UNION ALL
                SELECT Id, 'automatic' AS Kind, ReviewReason::int AS Reason, ReportDescription AS Description,
                    ReviewReportStatus::int AS Status, CreatedAt, ReviewReportHandledAt AS HandledAt,
                    PlaceName, NULL::varchar AS PlaceSlug, false AS ReviewRemoved
                FROM ContactMessages WHERE ReporterId = @UserId AND ReviewReason IS NOT NULL
            ) history
            ORDER BY CreatedAt DESC, Kind, Id DESC
            LIMIT @PageSize OFFSET @Offset;
            """, new { UserId = userId, PageSize = pageSize, Offset = (page - 1) * pageSize });
        var total = await result.ReadSingleAsync<int>();
        var items = (await result.ReadAsync<MyReportDto>()).AsList();
        return new(items, total, page, pageSize, (total + pageSize - 1) / pageSize);
    }

}
