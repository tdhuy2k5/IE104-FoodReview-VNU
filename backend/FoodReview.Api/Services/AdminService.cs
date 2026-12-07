using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;
using FoodReview.Api.Models;

namespace FoodReview.Api.Services;

public class AdminService : IAdminService
{
    private readonly IDbConnectionFactory _dbFactory;

    public AdminService(IDbConnectionFactory dbFactory)
    {
        _dbFactory = dbFactory;
    }

    public async Task<List<ReportDto>> GetReportsAsync(ReportStatus? status = null)
    {
        using var conn = _dbFactory.CreateConnection();

        var sql = @"
            SELECT 
                rep.Id, COALESCE(rep.ReviewId, 0) AS ReviewId, COALESCE(r.Content, '') AS ReviewContent,
                COALESCE(r.UserId, 0) AS ReviewAuthorId, COALESCE(uAuthor.DisplayName, '') AS ReviewAuthorName,
                rep.ReporterId, uReporter.DisplayName AS ReporterName,
                rep.Reason, rep.Description, rep.Status, rep.CreatedAt, rep.HandledAt,
                uAdmin.DisplayName AS HandledByName
            FROM Reports rep
            LEFT JOIN Reviews r ON rep.ReviewId = r.Id
            LEFT JOIN Users uAuthor ON r.UserId = uAuthor.Id
            JOIN Users uReporter ON rep.ReporterId = uReporter.Id
            LEFT JOIN Users uAdmin ON rep.HandledBy = uAdmin.Id
            WHERE (CAST(@Status AS integer) IS NULL OR rep.Status = @Status)
            ORDER BY rep.CreatedAt DESC";

        var rows = await conn.QueryAsync<ReportRow>(sql, new { Status = status.HasValue ? (int)status.Value : (int?)null });
        var list = new List<ReportDto>();

        foreach (var row in rows)
        {
            list.Add(new ReportDto(
                row.Id,
                row.ReviewId,
                row.ReviewContent,
                row.ReviewAuthorId,
                row.ReviewAuthorName,
                row.ReporterId,
                row.ReporterName,
                row.Reason,
                row.Description,
                row.Status,
                row.CreatedAt,
                row.HandledAt,
                row.HandledByName
            ));
        }

        return list;
    }

    public async Task<bool> ResolveReportAsync(int reportId, int adminId, ResolveReportRequest request)
    {
        using var conn = _dbFactory.CreateConnection();
        using var transaction = conn.BeginTransaction();

        var updateSql = @"
            UPDATE Reports
            SET Status = @Status,
                HandledBy = @AdminId,
                HandledAt = CURRENT_TIMESTAMP
            WHERE Id = @Id AND Status = 0";

        var rows = await conn.ExecuteAsync(updateSql, new
        {
            Id = reportId,
            Status = (int)request.Status,
            AdminId = adminId
        }, transaction);

        if (rows == 0) return false;

        if (request.HideReview)
        {
            await conn.ExecuteAsync(@"
                UPDATE Reviews 
                SET Status = 2, UpdatedAt = CURRENT_TIMESTAMP 
                WHERE Id = (SELECT ReviewId FROM Reports WHERE Id = @Id)",
                new { Id = reportId }, transaction);
        }

        transaction.Commit();
        return true;
    }

    public async Task<List<AdminUserDto>> GetAllUsersAsync()
    {
        using var conn = _dbFactory.CreateConnection();

        var sql = @"
            SELECT 
                u.Id, u.Email, u.DisplayName, u.AvatarUrl,
                CASE WHEN u.Role = 1 THEN 'Admin' ELSE 'User' END AS Role,
                u.CreatedAt, u.Status,
                (SELECT COUNT(1) FROM Reviews r WHERE r.UserId = u.Id) AS TotalReviews,
                (SELECT COUNT(1) FROM Favorites f WHERE f.UserId = u.Id) AS TotalFavorites
            FROM Users u
            ORDER BY u.CreatedAt DESC";

        var rows = await conn.QueryAsync<AdminUserRow>(sql);
        var list = new List<AdminUserDto>();

        foreach (var u in rows)
        {
            list.Add(new AdminUserDto(
                u.Id,
                u.Email,
                u.DisplayName,
                u.AvatarUrl,
                u.Role,
                u.CreatedAt,
                u.TotalReviews,
                u.TotalFavorites,
                u.Status
            ));
        }

        return list;
    }

    public async Task<List<PlaceSummaryDto>> GetAllPlacesForAdminAsync()
    {
        using var conn = _dbFactory.CreateConnection();

        var sql = @"
            SELECT 
                p.Id, p.Name, p.Slug, p.Description, p.Address,
                p.AreaId, a.Name AS AreaName,
                p.CategoryId, c.Name AS CategoryName,
                p.PriceMin, p.PriceMax, p.OpeningHours, p.CoverImageUrl,
                COALESCE(ROUND(AVG(CASE WHEN r.Status = 1 THEN r.Rating END), 1), 0.0)::DOUBLE PRECISION AS AverageRating,
                COUNT(CASE WHEN r.Status = 1 THEN 1 END) AS ReviewCount,
                p.Status, p.IsDemo
            FROM Places p
            JOIN Areas a ON p.AreaId = a.Id
            JOIN Categories c ON p.CategoryId = c.Id
            LEFT JOIN Reviews r ON r.PlaceId = p.Id
            GROUP BY p.Id, a.Name, c.Name
            ORDER BY p.UpdatedAt DESC";

        var list = await conn.QueryAsync<PlaceSummaryDto>(sql);
        return list.AsList();
    }

    public async Task<bool> ToggleReviewVisibilityAsync(int reviewId, ReviewStatus newStatus)
    {
        using var conn = _dbFactory.CreateConnection();

        var rows = await conn.ExecuteAsync(
            "UPDATE Reviews SET Status = @Status, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = @Id",
            new { Id = reviewId, Status = (int)newStatus });

        return rows > 0;
    }

    public async Task<bool> SetUserStatusAsync(int id, int status)
    {
        using var conn = _dbFactory.CreateConnection();
        var count = await conn.ExecuteAsync(
            "UPDATE Users SET Status = @Status WHERE Id = @Id AND Role = 0", new { Id = id, Status = status });
        return count > 0;
    }

    public async Task<List<AdminAutomaticReportDto>> GetAutomaticReportsAsync()
    {
        using var conn = _dbFactory.CreateConnection();
        var reports = (await conn.QueryAsync<AdminAutomaticReportDto>("""
            SELECT m.Id, m.ReviewTarget AS Target, m.PlaceName, u.DisplayName AS ReporterName,
                m.ReviewReason::int AS Reason, m.ReportDescription AS Description,
                m.ReviewReportStatus::int AS Status, m.CreatedAt, m.ReviewReportHandledAt AS HandledAt
            FROM ContactMessages m JOIN Users u ON m.ReporterId = u.Id
            WHERE m.ReviewReason IS NOT NULL ORDER BY m.CreatedAt DESC, m.Id DESC
            """)).AsList();
        return reports;
    }

    public async Task<bool> ResolveAutomaticReportAsync(int id, int status)
    {
        using var conn = _dbFactory.CreateConnection();
        var count = await conn.ExecuteAsync("""
            UPDATE ContactMessages
            SET ReviewReportStatus = @Status, ReviewReportHandledAt = CURRENT_TIMESTAMP
            WHERE Id = @Id AND ReporterId IS NOT NULL AND ReviewReason IS NOT NULL AND ReviewReportStatus = 0
            """, new { Id = id, Status = status });
        return count > 0;
    }

    public async Task<PagedResult<AdminReviewDto>> GetReviewsAsync(int page)
    {
        const int pageSize = 12;
        using var conn = _dbFactory.CreateConnection();
        using var result = await conn.QueryMultipleAsync("""
            SELECT COUNT(*)::int FROM Reviews;
            SELECT r.Id, p.Name AS PlaceName, u.DisplayName AS AuthorName, r.Content,
                r.Rating::int AS Rating, r.Status::int AS Status, r.CreatedAt
            FROM Reviews r JOIN Places p ON r.PlaceId = p.Id JOIN Users u ON r.UserId = u.Id
            ORDER BY r.CreatedAt DESC, r.Id DESC LIMIT @PageSize OFFSET @Offset;
            """, new { PageSize = pageSize, Offset = (page - 1) * pageSize });
        var total = await result.ReadSingleAsync<int>();
        var items = (await result.ReadAsync<AdminReviewDto>()).AsList();
        return new(items, total, page, pageSize, (total + pageSize - 1) / pageSize);
    }

    public async Task<bool> SetPlaceStatusAsync(int id, int status)
    {
        using var conn = _dbFactory.CreateConnection();
        var count = await conn.ExecuteAsync(
            "UPDATE Places SET Status = @Status, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = @Id",
            new { Id = id, Status = status });
        return count > 0;
    }
}
