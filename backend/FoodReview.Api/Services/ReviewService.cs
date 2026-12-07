using System.Data;
using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;
using FoodReview.Api.Helpers;
using FoodReview.Api.Models;

namespace FoodReview.Api.Services;

public class ReviewService : IReviewService
{
    private readonly IDbConnectionFactory _dbFactory;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ReviewService> _logger;

    public ReviewService(IDbConnectionFactory dbFactory, IServiceScopeFactory scopeFactory, ILogger<ReviewService> logger)
    {
        _dbFactory = dbFactory;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    public async Task<ReviewDto> CreateReviewAsync(int placeId, int userId, CreateReviewRequest request)
    {
        using var conn = _dbFactory.CreateConnection();

        var place = await conn.QueryFirstOrDefaultAsync<PlaceStatusRow>(
            "SELECT Id, Name, Status, IsDemo FROM Places WHERE Id = @Id", new { Id = placeId });

        if (place == null)
        {
            throw new KeyNotFoundException("Địa điểm không tồn tại.");
        }
        if (place.Status == PlaceStatus.Hidden)
        {
            throw new KeyNotFoundException("Địa điểm đã bị ẩn.");
        }

        if (place.IsDemo)
        {
            throw new UnauthorizedAccessException("Hồ sơ minh họa chưa nhận đánh giá từ cộng đồng.");
        }

        var user = await conn.QueryFirstOrDefaultAsync<User>(
            "SELECT * FROM Users WHERE Id = @Id", new { Id = userId });

        if (user == null || user.Status == UserStatus.Banned)
        {
            throw new UnauthorizedAccessException("Tài khoản không hợp lệ hoặc đã bị khóa.");
        }

        var insertSql = @"
            INSERT INTO Reviews (PlaceId, UserId, Rating, Content, Status)
            VALUES (@PlaceId, @UserId, @Rating, @Content, 1)
            RETURNING Id;";

        var reviewId = await conn.ExecuteScalarAsync<int>(insertSql, new
        {
            PlaceId = placeId,
            UserId = userId,
            request.Rating,
            Content = request.Content.Trim()
        });

        var images = new List<ReviewImageDto>();
        if (request.ImageUrls != null && request.ImageUrls.Count > 0)
        {
            var insertImgSql = @"
                INSERT INTO ReviewImages (ReviewId, ImageUrl)
                VALUES (@ReviewId, @ImageUrl)
                RETURNING Id;";

            foreach (var url in request.ImageUrls.Where(u => !string.IsNullOrWhiteSpace(u)))
            {
                var imgId = await conn.ExecuteScalarAsync<int>(insertImgSql, new
                {
                    ReviewId = reviewId,
                    ImageUrl = url.Trim()
                });
                images.Add(new ReviewImageDto(imgId, url.Trim(), null));
            }
        }

        RagBackgroundHelper.Enqueue(_scopeFactory, _logger, rag => rag.SyncReviewEmbeddingAsync(reviewId), $"ReviewId={reviewId}");

        return new ReviewDto(
            reviewId,
            placeId,
            place.Name,
            new ReviewAuthorDto(user!.Id, user.DisplayName, user.AvatarUrl),
            request.Rating,
            request.Content.Trim(),
            ReviewStatus.Published,
            DateTime.UtcNow,
            DateTime.UtcNow,
            images
        );
    }

    public async Task<ReviewDto> UpdateReviewAsync(int reviewId, int userId, UpdateReviewRequest request)
    {
        using var conn = _dbFactory.CreateConnection();

        var review = await conn.QueryFirstOrDefaultAsync<ReviewRow>(
            "SELECT r.Id, r.PlaceId, r.UserId, r.Status, r.CreatedAt, p.Name AS PlaceName FROM Reviews r JOIN Places p ON r.PlaceId = p.Id WHERE r.Id = @Id",
            new { Id = reviewId });

        if (review == null)
        {
            throw new KeyNotFoundException("Không tìm thấy đánh giá.");
        }

        // GUARD: Only author can edit
        if (review.UserId != userId)
        {
            throw new UnauthorizedAccessException("Bạn chỉ được phép chỉnh sửa đánh giá của chính mình.");
        }

        var updateSql = @"
            UPDATE Reviews
            SET Rating = @Rating,
                Content = @Content,
                UpdatedAt = CURRENT_TIMESTAMP
            WHERE Id = @Id";

        await conn.ExecuteAsync(updateSql, new
        {
            Id = reviewId,
            request.Rating,
            Content = request.Content.Trim()
        });

        if (request.ImageUrls != null)
        {
            await conn.ExecuteAsync("DELETE FROM ReviewImages WHERE ReviewId = @ReviewId", new { ReviewId = reviewId });
            var insertImgSql = "INSERT INTO ReviewImages (ReviewId, ImageUrl) VALUES (@ReviewId, @ImageUrl)";
            foreach (var url in request.ImageUrls.Where(u => !string.IsNullOrWhiteSpace(u)))
            {
                await conn.ExecuteAsync(insertImgSql, new { ReviewId = reviewId, ImageUrl = url.Trim() });
            }
        }

        var user = await conn.QueryFirstOrDefaultAsync<User>("SELECT * FROM Users WHERE Id = @Id", new { Id = userId });
        var images = (await conn.QueryAsync<ReviewImageDto>(
            "SELECT Id, ImageUrl, AltText FROM ReviewImages WHERE ReviewId = @ReviewId", new { ReviewId = reviewId })).AsList();

        RagBackgroundHelper.Enqueue(_scopeFactory, _logger, rag => rag.SyncReviewEmbeddingAsync(reviewId), $"ReviewId={reviewId}");

        return new ReviewDto(
            reviewId,
            review.PlaceId,
            review.PlaceName,
            new ReviewAuthorDto(user!.Id, user.DisplayName, user.AvatarUrl),
            request.Rating,
            request.Content.Trim(),
            review.Status,
            review.CreatedAt,
            DateTime.UtcNow,
            images
        );
    }

    public async Task<bool> DeleteReviewAsync(int reviewId, int userId)
    {
        using var conn = _dbFactory.CreateConnection();

        var authorId = await conn.ExecuteScalarAsync<int?>("SELECT UserId FROM Reviews WHERE Id = @Id", new { Id = reviewId });
        if (!authorId.HasValue) return false;

        // GUARD: Only author can delete
        if (authorId.Value != userId)
        {
            throw new UnauthorizedAccessException("Bạn chỉ được phép xóa đánh giá của chính mình.");
        }

        await conn.ExecuteAsync("DELETE FROM Reviews WHERE Id = @Id", new { Id = reviewId });
        return true;
    }

    public async Task<PagedResult<ReviewDto>> GetCommunityReviewsAsync(int pageIndex, int pageSize, bool withPhotos, bool fiveStars)
    {
        using var conn = _dbFactory.CreateConnection();
        const string scope = @"
            FROM Reviews r
            JOIN Places p ON r.PlaceId = p.Id
            JOIN Users u ON r.UserId = u.Id
            WHERE r.Status = 1 AND p.Status = 1
              AND (NOT @FiveStars OR r.Rating = 5)
              AND (NOT @WithPhotos OR EXISTS (SELECT 1 FROM ReviewImages i WHERE i.ReviewId = r.Id))";
        var parameters = new { FiveStars = fiveStars, WithPhotos = withPhotos, PageSize = pageSize, Offset = (pageIndex - 1) * pageSize };
        int totalCount;
        List<ReviewRow> rows;
        using (var result = await conn.QueryMultipleAsync($@"
            SELECT COUNT(1) {scope};
            SELECT r.Id, r.PlaceId, p.Name AS PlaceName, p.Slug AS PlaceSlug, p.IsDemo AS IsSample,
                u.Id AS AuthorId, u.DisplayName AS AuthorName, u.AvatarUrl AS AuthorAvatar,
                r.Rating, r.Content, r.Status, r.CreatedAt, r.UpdatedAt
            {scope}
            ORDER BY p.IsDemo, r.CreatedAt DESC, r.Id DESC
            LIMIT @PageSize OFFSET @Offset;", parameters))
        {
            totalCount = await result.ReadSingleAsync<int>();
            rows = (await result.ReadAsync<ReviewRow>()).AsList();
        }
        var items = await ReadReviewDtosAsync(conn, rows);
        return new PagedResult<ReviewDto>(items, totalCount, pageIndex, pageSize,
            (int)Math.Ceiling(totalCount / (double)pageSize));
    }

    public async Task<List<ReviewDto>> GetFeaturedReviewsAsync(int? placeId = null)
    {
        using var conn = _dbFactory.CreateConnection();
        var rows = (await conn.QueryAsync<ReviewRow>("""
            WITH published AS (
                SELECT r.Id, r.PlaceId, p.Name AS PlaceName, p.Slug AS PlaceSlug, p.IsDemo AS IsSample,
                    r.UserId, r.Rating, r.Content, r.Status, r.CreatedAt, r.UpdatedAt,
                    ROW_NUMBER() OVER (PARTITION BY r.PlaceId ORDER BY r.CreatedAt, r.Id) = 1 AS IsFirst
                FROM Reviews r
                JOIN Places p ON r.PlaceId = p.Id
                WHERE r.Status = 1 AND p.Status = 1 AND (@PlaceId IS NULL OR r.PlaceId = @PlaceId)
            ), reaction_totals AS (
                SELECT v.ReviewId, COUNT(*) AS ReactionCount
                FROM ReviewReactions v
                JOIN published r ON r.Id = v.ReviewId
                GROUP BY v.ReviewId
            )
            SELECT r.Id, r.PlaceId, r.PlaceName, r.PlaceSlug, r.IsSample,
                u.Id AS AuthorId, u.DisplayName AS AuthorName, u.AvatarUrl AS AuthorAvatar,
                r.Rating, r.Content, r.Status, r.CreatedAt, r.UpdatedAt
            FROM published r
            JOIN Users u ON r.UserId = u.Id
            LEFT JOIN reaction_totals reactions ON reactions.ReviewId = r.Id
            WHERE reactions.ReactionCount > 0 OR r.IsFirst
            ORDER BY r.IsSample, COALESCE(reactions.ReactionCount, 0) DESC, r.IsFirst DESC, r.CreatedAt DESC, r.Id DESC
            LIMIT @ReviewLimit;
            """, new { PlaceId = placeId, ReviewLimit = placeId.HasValue ? 1 : 3 })).AsList();
        return await ReadReviewDtosAsync(conn, rows);
    }

    public async Task<PagedResult<ReviewDto>> GetReviewsByPlaceAsync(
        int placeId, int pageIndex = 1, int pageSize = 10, int? reviewId = null)
    {
        using var conn = _dbFactory.CreateConnection();
        // Keep the review's position and the returned page in the same snapshot.
        using var transaction = reviewId.HasValue ? conn.BeginTransaction(IsolationLevel.RepeatableRead) : null;
        if (reviewId.HasValue)
        {
            var position = await conn.QuerySingleOrDefaultAsync<int?>("""
                SELECT review_position FROM (
                    SELECT r.Id, ROW_NUMBER() OVER (ORDER BY r.CreatedAt DESC, r.Id DESC)::int AS review_position
                    FROM Reviews r JOIN Places p ON r.PlaceId = p.Id
                    WHERE r.PlaceId = @PlaceId AND r.Status = 1 AND p.Status = 1
                ) ranked
                WHERE Id = @ReviewId;
                """, new { PlaceId = placeId, ReviewId = reviewId }, transaction);
            pageIndex = position.HasValue ? ((position.Value - 1) / pageSize) + 1 : 1;
        }

        var totalCount = await conn.ExecuteScalarAsync<int>(
            """
            SELECT COUNT(1) FROM Reviews r JOIN Places p ON r.PlaceId = p.Id
            WHERE r.PlaceId = @PlaceId AND r.Status = 1 AND p.Status = 1
            """, new { PlaceId = placeId }, transaction);

        var sql = @"
            SELECT 
                r.Id, r.PlaceId, p.Name AS PlaceName, p.IsDemo AS IsSample,
                u.Id AS AuthorId, u.DisplayName AS AuthorName, u.AvatarUrl AS AuthorAvatar,
                r.Rating, r.Content, r.Status, r.CreatedAt, r.UpdatedAt
            FROM Reviews r
            JOIN Users u ON r.UserId = u.Id
            JOIN Places p ON r.PlaceId = p.Id
            WHERE r.PlaceId = @PlaceId AND r.Status = 1 AND p.Status = 1
            ORDER BY r.CreatedAt DESC, r.Id DESC
            LIMIT @PageSize OFFSET @Offset";

        var rows = await conn.QueryAsync<ReviewRow>(sql, new
        {
            PlaceId = placeId,
            PageSize = pageSize,
            Offset = (pageIndex - 1L) * pageSize
        }, transaction);

        var items = await ReadReviewDtosAsync(conn, rows.AsList(), transaction);
        transaction?.Commit();

        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return new PagedResult<ReviewDto>(items, totalCount, pageIndex, pageSize, totalPages);
    }

    public async Task<PagedResult<ReviewDto>> GetReviewsByUserAsync(int userId, int pageIndex = 1, int pageSize = 10)
    {
        using var conn = _dbFactory.CreateConnection();

        var totalCount = await conn.ExecuteScalarAsync<int>(
            "SELECT COUNT(1) FROM Reviews WHERE UserId = @UserId", new { UserId = userId });

        var sql = @"
            SELECT 
                r.Id, r.PlaceId, p.Name AS PlaceName,
                u.Id AS AuthorId, u.DisplayName AS AuthorName, u.AvatarUrl AS AuthorAvatar,
                r.Rating, r.Content, r.Status, r.CreatedAt, r.UpdatedAt
            FROM Reviews r
            JOIN Users u ON r.UserId = u.Id
            JOIN Places p ON r.PlaceId = p.Id
            WHERE r.UserId = @UserId
            ORDER BY r.CreatedAt DESC
            LIMIT @PageSize OFFSET @Offset";

        var rows = await conn.QueryAsync<ReviewRow>(sql, new
        {
            UserId = userId,
            PageSize = pageSize,
            Offset = (pageIndex - 1) * pageSize
        });

        var items = await ReadReviewDtosAsync(conn, rows.AsList());

        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return new PagedResult<ReviewDto>(items, totalCount, pageIndex, pageSize, totalPages);
    }

    private static async Task<List<ReviewDto>> ReadReviewDtosAsync(
        IDbConnection conn, List<ReviewRow> rows, IDbTransaction? transaction = null)
    {
        if (rows.Count == 0) return [];

        var images = await conn.QueryAsync<ReviewImageRow>(@"
            SELECT ReviewId, Id, ImageUrl, AltText
            FROM ReviewImages WHERE ReviewId = ANY(@ReviewIds)
            ORDER BY Id;", new { ReviewIds = rows.Select(row => row.Id).ToArray() }, transaction);
        var byReview = images.ToLookup(image => image.ReviewId);

        return rows.Select(row => new ReviewDto(
            row.Id, row.PlaceId, row.PlaceName,
            new ReviewAuthorDto(row.AuthorId, row.AuthorName, row.AuthorAvatar),
            row.Rating, row.Content, row.Status, row.CreatedAt, row.UpdatedAt,
            byReview[row.Id].Select(image => new ReviewImageDto(image.Id, image.ImageUrl, image.AltText)).ToList()
        ) { PlaceSlug = row.PlaceSlug, IsSample = row.IsSample }).ToList();
    }

    private sealed class ReviewImageRow
    {
        public int ReviewId { get; set; }
        public int Id { get; set; }
        public string ImageUrl { get; set; } = string.Empty;
        public string? AltText { get; set; }
    }
}
