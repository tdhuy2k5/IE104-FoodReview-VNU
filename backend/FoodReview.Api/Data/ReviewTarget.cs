using System.Data;
using Dapper;

namespace FoodReview.Api.Data;

internal sealed record ReviewTarget(string Key, int ReviewId, int PlaceId, string PlaceName)
{
    internal static async Task<ReviewTarget?> FindAsync(
        IDbConnection conn, string target, IDbTransaction? transaction = null, bool allowSample = false)
    {
        if (!int.TryParse(target, out var reviewId) || reviewId <= 0)
            return null;

        var lockRows = transaction == null ? "" : " FOR SHARE";
        if (!int.TryParse(target, out var reviewId) || reviewId <= 0)
            return null;

        var place = await conn.QuerySingleOrDefaultAsync<PublishedPlace>("""
            SELECT p.Id, p.Name
            FROM Reviews r JOIN Places p ON p.Id = r.PlaceId
            WHERE r.Id = @ReviewId AND r.Status = 1 AND p.Status = 1 AND (@AllowSample OR NOT p.IsDemo)
            """ + lockRows, new { ReviewId = reviewId, AllowSample = allowSample }, transaction);
        return place == null ? null : new ReviewTarget(reviewId.ToString(), reviewId, place.Id, place.Name);
    }

    private sealed record PublishedPlace(int Id, string Name);
}