using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FoodReview.Api.Controllers;

[ApiController]
[Route("api/review-reactions")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class ReviewReactionsController(IDbConnectionFactory factory) : ControllerBase
{
    private int? CurrentUserId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) ? userId : null;

    [HttpGet("{target}")]
    public async Task<ActionResult<ApiResponse<ReactionSummary>>> Get(string target)
    {
        using var conn = factory.CreateConnection();
        var resolved = await ReviewTarget.FindAsync(conn, target, allowSample: true);
        if (resolved == null)
            return NotFound(new ApiResponse<ReactionSummary>(false, "Không tìm thấy đánh giá."));

        var summary = await ReadSummaryAsync(conn, resolved.Key, CurrentUserId);
        return Ok(new ApiResponse<ReactionSummary>(true, "Đã tải cảm xúc.", summary));
    }

    [Authorize]
    [HttpPut("{target}")]
    public async Task<ActionResult<ApiResponse<ReactionSummary>>> Put(
        string target, [FromBody] SetReviewReaction request)
    {
        if (CurrentUserId is not int userId)
            return Unauthorized();

        using var conn = factory.CreateConnection();
        if (!await conn.ExecuteScalarAsync<bool>(
            "SELECT EXISTS (SELECT 1 FROM Users WHERE Id = @UserId AND Status = 0)", new { UserId = userId }))
        {
            return StatusCode(StatusCodes.Status403Forbidden,
                new ApiResponse<ReactionSummary>(false, "Tài khoản không hợp lệ hoặc đã bị khóa."));
        }

        using var transaction = conn.BeginTransaction();
        var resolved = await ReviewTarget.FindAsync(conn, target, transaction, allowSample: true);
        if (resolved == null)
            return NotFound(new ApiResponse<ReactionSummary>(false, "Không tìm thấy đánh giá."));

        if (request.Reaction == null)
        {
            await conn.ExecuteAsync(
                "DELETE FROM ReviewReactions WHERE TargetKey = @Key AND UserId = @UserId",
                new { resolved.Key, UserId = userId }, transaction);
        }
        else
        {
            await conn.ExecuteAsync("""
                INSERT INTO ReviewReactions (TargetKey, UserId, ReviewId, AutomaticPlaceId, Reaction)
                VALUES (@Key, @UserId, @ReviewId, @PlaceId, @Reaction)
                ON CONFLICT (TargetKey, UserId) DO UPDATE SET Reaction = EXCLUDED.Reaction
                """, new
                {
                    resolved.Key, resolved.ReviewId, PlaceId = resolved.ReviewId == null ? resolved.PlaceId : (int?)null,
                    UserId = userId, request.Reaction
                }, transaction);
        }

        transaction.Commit();
        var summary = await ReadSummaryAsync(conn, resolved.Key, userId);
        return Ok(new ApiResponse<ReactionSummary>(true, "Đã lưu cảm xúc.", summary));
    }

    private static async Task<ReactionSummary> ReadSummaryAsync(IDbConnection conn, string key, int? userId)
    {
        var groups = (await conn.QueryAsync<ReactionGroup>("""
            SELECT Reaction, COUNT(*)::int AS Count, COALESCE(BOOL_OR(UserId = @UserId), false) AS Mine
            FROM ReviewReactions
            WHERE TargetKey = @Key
            GROUP BY Reaction
            """, new { Key = key, UserId = userId })).AsList();
        return new ReactionSummary(groups.FirstOrDefault(group => group.Mine)?.Reaction,
            groups.ToDictionary(group => group.Reaction, group => group.Count));
    }

    private record ReactionGroup(string Reaction, int Count, bool Mine);
}

public record SetReviewReaction(
    [StringLength(5, MinimumLength = 3), RegularExpression("^(like|love|laugh|wow|sad|angry)$")] string? Reaction);

public record ReactionSummary(string? Mine, Dictionary<string, int> Counts);
