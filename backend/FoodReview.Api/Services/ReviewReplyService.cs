using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;

namespace FoodReview.Api.Services;

public class ReviewReplyService(IDbConnectionFactory factory)
{
    public async Task<PagedResult<ReplyDto>?> GetAsync(string target, int page)
    {
        const int pageSize = 8;
        using var conn = factory.CreateConnection();
        var review = await ReviewTarget.FindAsync(conn, target);
        if (review == null)
            return null;

        using var result = await conn.QueryMultipleAsync("""
            SELECT COUNT(*)::int FROM ReviewReplies WHERE TargetKey = @Key;
            SELECT r.Id, r.UserId AS AuthorId, u.DisplayName AS AuthorName, r.Content, r.CreatedAt
            FROM ReviewReplies r JOIN Users u ON r.UserId = u.Id
            WHERE r.TargetKey = @Key
            ORDER BY r.CreatedAt DESC, r.Id DESC
            LIMIT @PageSize OFFSET @Offset;
            """, new { review.Key, PageSize = pageSize, Offset = (page - 1) * pageSize });
        var total = await result.ReadSingleAsync<int>();
        var items = (await result.ReadAsync<ReplyDto>()).AsList();
        return new(items, total, page, pageSize, (total + pageSize - 1) / pageSize);
    }

    public async Task<(bool Found, int? Id)> CreateAsync(string target, int userId, string content)
    {
        using var conn = factory.CreateConnection();
        using var transaction = conn.BeginTransaction();
        var review = await ReviewTarget.FindAsync(conn, target, transaction);
        if (review == null)
            return (false, null);

        var id = await conn.QuerySingleOrDefaultAsync<int?>("""
            INSERT INTO ReviewReplies (TargetKey, UserId, ReviewId, AutomaticPlaceId, Content)
            SELECT @Key, Id, @ReviewId, @AutomaticPlaceId, @Content
            FROM Users WHERE Id = @UserId AND Status = 0
            RETURNING Id;
            """, new
        {
            review.Key, review.ReviewId, UserId = userId, Content = content,
            AutomaticPlaceId = review.ReviewId == null ? review.PlaceId : (int?)null
        }, transaction);
        if (!id.HasValue)
            return (true, null);

        transaction.Commit();
        return (true, id);
    }

    public async Task<bool> DeleteAsync(int id, int userId)
    {
        using var conn = factory.CreateConnection();
        var deleted = await conn.ExecuteAsync(
            "DELETE FROM ReviewReplies WHERE Id = @Id AND UserId = @UserId", new { Id = id, UserId = userId });
        return deleted != 0;
    }
}
