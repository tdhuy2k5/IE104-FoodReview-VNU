using System.Text;
using System.Text.RegularExpressions;
using Dapper;
using FoodReview.Api.Data;
using FoodReview.Api.DTOs;
using FoodReview.Api.Helpers;
using FoodReview.Api.Models;

namespace FoodReview.Api.Services;

public class PlaceService : IPlaceService
{
    private readonly IDbConnectionFactory _dbFactory;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<PlaceService> _logger;

    public PlaceService(IDbConnectionFactory dbFactory, IServiceScopeFactory scopeFactory, ILogger<PlaceService> logger)
    {
        _dbFactory = dbFactory;
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    public async Task<PagedResult<PlaceSummaryDto>> GetPlacesAsync(PlaceFilterParams filter)
    {
        using var conn = _dbFactory.CreateConnection();

        var whereClauses = new List<string> { "p.Status = 1" };
        var parameters = new DynamicParameters();

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            whereClauses.Add(@"(p.Name ILIKE @Search 
                               OR p.Description ILIKE @Search 
                               OR p.Address ILIKE @Search 
                               OR EXISTS (SELECT 1 FROM MenuItems m WHERE m.PlaceId = p.Id AND m.Name ILIKE @Search))");
            parameters.Add("Search", $"%{filter.Search.Trim()}%");
        }

        var areaIds = SelectedIds(filter.AreaIds, filter.AreaId);
        if (areaIds.Length > 0)
        {
            whereClauses.Add("(p.AreaId = ANY(@AreaIds) OR a.ParentAreaId = ANY(@AreaIds))");
            parameters.Add("AreaIds", areaIds);
        }

        var categoryIds = SelectedIds(filter.CategoryIds, filter.CategoryId);
        if (categoryIds.Length > 0)
        {
            whereClauses.Add("p.CategoryId = ANY(@CategoryIds)");
            parameters.Add("CategoryIds", categoryIds);
        }

        if (filter.MinPrice.HasValue)
        {
            whereClauses.Add("p.PriceMax >= @MinPrice");
            parameters.Add("MinPrice", filter.MinPrice.Value);
        }

        if (filter.MaxPrice.HasValue)
        {
            whereClauses.Add("p.PriceMin <= @MaxPrice");
            parameters.Add("MaxPrice", filter.MaxPrice.Value);
        }

        if (filter.HasKnownPrice || filter.MinPrice.HasValue || filter.MaxPrice.HasValue)
            whereClauses.Add("p.PriceMax > 0");

        if (filter.MinRating.HasValue)
        {
            whereClauses.Add(@"COALESCE((SELECT AVG(ratingReview.Rating) FROM Reviews ratingReview
                                         WHERE ratingReview.PlaceId = p.Id AND ratingReview.Status = 1), 0.0) >= @MinRating");
            parameters.Add("MinRating", filter.MinRating.Value);
        }
        if (filter.HasReviews && filter.MinRating is not > 0)
        {
            whereClauses.Add("EXISTS (SELECT 1 FROM Reviews review WHERE review.PlaceId = p.Id AND review.Status = 1)");
        }

        if (filter.AddedWithinDays.HasValue)
        {
            whereClauses.Add("p.CreatedAt >= CURRENT_TIMESTAMP - make_interval(days => @AddedWithinDays)");
            parameters.Add("AddedWithinDays", filter.AddedWithinDays.Value);
        }

        bool hasUserGeo = filter.UserLat.HasValue && filter.UserLng.HasValue;
        if (hasUserGeo)
        {
            parameters.Add("UserLat", filter.UserLat!.Value);
            parameters.Add("UserLng", filter.UserLng!.Value);

            if (filter.RadiusKm.HasValue && filter.RadiusKm.Value > 0)
            {
                whereClauses.Add($"p.Latitude IS NOT NULL AND p.Longitude IS NOT NULL AND ({GeoHelper.SqlHaversineDistanceKm}) <= @RadiusKm");
                parameters.Add("RadiusKm", filter.RadiusKm.Value);
            }
        }

        var whereSql = string.Join(" AND ", whereClauses);

        var countSql = $@"
            SELECT COUNT(1) 
            FROM Places p
            JOIN Areas a ON p.AreaId = a.Id
            WHERE {whereSql}";

        var totalCount = await conn.ExecuteScalarAsync<int>(countSql, parameters);

        var sortOrders = filter.SortOrders is { Length: > 0 } ? filter.SortOrders : [filter.SortBy ?? ""];
        var orderBySql = BuildPlaceOrder(sortOrders, hasUserGeo);

        var distanceSelectSql = hasUserGeo
            ? $"({GeoHelper.SqlHaversineDistanceKm}) AS DistanceKm"
            : "NULL::DOUBLE PRECISION AS DistanceKm";

        var querySql = $@"
            SELECT 
                p.Id, p.Name, p.Slug, p.Description, p.Address,
                p.AreaId, a.Name AS AreaName,
                p.CategoryId, c.Name AS CategoryName,
                p.PriceMin, p.PriceMax, p.OpeningHours, p.CoverImageUrl,
                p.Latitude, p.Longitude,
                {distanceSelectSql},
                COALESCE(ROUND(AVG(CASE WHEN r.Status = 1 THEN r.Rating END), 1), 0.0)::DOUBLE PRECISION AS AverageRating,
                COUNT(CASE WHEN r.Status = 1 THEN 1 END) AS ReviewCount,
                p.Status, p.IsDemo, p.SourceUrl, p.GoogleMapsUrl
            FROM Places p
            JOIN Areas a ON p.AreaId = a.Id
            JOIN Categories c ON p.CategoryId = c.Id
            LEFT JOIN Reviews r ON r.PlaceId = p.Id
            WHERE {whereSql}
            GROUP BY p.Id, a.Name, c.Name
            ORDER BY p.IsDemo ASC, {orderBySql}, p.Id ASC
            LIMIT @PageSize OFFSET @Offset";

        parameters.Add("PageSize", filter.PageSize);
        parameters.Add("Offset", (filter.PageIndex - 1) * filter.PageSize);

        var items = (await conn.QueryAsync<PlaceSummaryDto>(querySql, parameters)).AsList();
        foreach (var item in items)
        {
            if (!item.IsDemo)
                item.GoogleMapsUrl ??= GeoHelper.BuildGoogleMapsUrl(item.Latitude, item.Longitude, item.Name);
        }

        var totalPages = (int)Math.Ceiling(totalCount / (double)filter.PageSize);

        return new PagedResult<PlaceSummaryDto>(items, totalCount, filter.PageIndex, filter.PageSize, totalPages);
    }

    private static int[] SelectedIds(int[]? ids, int? legacyId) =>
        (ids ?? []).Append(legacyId.GetValueOrDefault()).Where(id => id > 0).Distinct().ToArray();

    private static string BuildPlaceOrder(IEnumerable<string> sortOrders, bool hasUserGeo)
    {
        var columns = new List<string>();
        var priceSelected = false;
        foreach (var order in sortOrders.Distinct())
        {
            var column = order switch
            {
                "popular" => "ReviewCount DESC",
                "rating" => "AverageRating DESC",
                "price_asc" when !priceSelected => "p.PriceMin ASC",
                "price_desc" when !priceSelected => "p.PriceMax DESC",
                "newest" => "p.CreatedAt DESC",
                "distance" when hasUserGeo => "DistanceKm ASC NULLS LAST",
                _ => null
            };
            if (column is null) continue;
            columns.Add(column);
            if (order is "price_asc" or "price_desc") priceSelected = true;
        }

        return columns switch
        {
            [] => """
                (
                    EXISTS (SELECT 1 FROM MenuItems m WHERE m.PlaceId = p.Id)
                    AND NOT EXISTS (SELECT 1 FROM MenuItems m WHERE m.PlaceId = p.Id AND m.Price <= 0)
                ) DESC,
                (NULLIF(BTRIM(p.CoverImageUrl), '') IS NOT NULL) DESC,
                (
                    (COALESCE(p.CoverImageUrl LIKE '/images/venue-photos/%', FALSE))::int
                    + (COALESCE(p.OpeningHours ~* '^[0-9]{1,2}[:h]|^(mở cả ngày|mở cửa cả ngày|24/7)', FALSE))::int
                    + (p.PriceMax > 0)::int
                    + (p.GoogleMapsUrl IS NOT NULL OR (p.Latitude IS NOT NULL AND p.Longitude IS NOT NULL))::int
                    + (EXISTS (SELECT 1 FROM MenuItems m WHERE m.PlaceId = p.Id
                               AND (m.MenuSourceUrl IS NOT NULL OR m.PriceSourceUrl IS NOT NULL)))::int
                    + (EXISTS (SELECT 1 FROM MenuItems m WHERE m.PlaceId = p.Id
                               AND m.Price > 0 AND m.PriceSourceUrl IS NOT NULL))::int
                ) DESC,
                p.PriceRangeFromMenu DESC,
                (p.PriceMax > 0) DESC, ReviewCount DESC, AverageRating DESC
                """,
            ["ReviewCount DESC"] => "ReviewCount DESC, AverageRating DESC",
            ["AverageRating DESC"] => "AverageRating DESC, ReviewCount DESC",
            ["DistanceKm ASC NULLS LAST"] => "DistanceKm ASC NULLS LAST, AverageRating DESC",
            _ => string.Join(", ", columns)
        };
    }

    public async Task<PlaceDetailDto?> GetPlaceDetailAsync(int id, int? currentUserId = null, double? userLat = null, double? userLng = null)
    {
        using var conn = _dbFactory.CreateConnection();

        var placeSql = @"
            SELECT 
                p.Id, p.Name, p.Slug, p.Description, p.Address,
                p.AreaId, a.Name AS AreaName,
                p.CategoryId, c.Name AS CategoryName,
                p.PriceMin, p.PriceMax, p.OpeningHours, p.Latitude, p.Longitude, p.CoverImageUrl,
                COALESCE(ROUND(AVG(CASE WHEN r.Status = 1 THEN r.Rating END), 1), 0.0)::DOUBLE PRECISION AS AverageRating,
                COUNT(CASE WHEN r.Status = 1 THEN 1 END) AS ReviewCount,
                p.Status, p.CreatedAt, p.UpdatedAt, p.IsDemo, p.SourceUrl, p.PhotoSourceUrl,
                p.PriceRangeSourceUrl, p.PriceRangeNote, p.PriceRangeFromMenu, p.GoogleMapsUrl
            FROM Places p
            JOIN Areas a ON p.AreaId = a.Id
            JOIN Categories c ON p.CategoryId = c.Id
            LEFT JOIN Reviews r ON r.PlaceId = p.Id
            WHERE p.Id = @Id
            GROUP BY p.Id, a.Name, c.Name";

        var place = await conn.QueryFirstOrDefaultAsync<PlaceDetailDto>(placeSql, new { Id = id });
        if (place == null) return null;

        place.MenuItems = (await conn.QueryAsync<MenuItemDto>(
            "SELECT Id, Name, Price, Note, PriceSourceUrl, MenuSourceUrl, PriceMax, IsAddOn FROM MenuItems WHERE PlaceId = @Id ORDER BY IsAddOn, Id", new { Id = id })).AsList();

        if (currentUserId.HasValue)
        {
            place.IsFavorite = await conn.ExecuteScalarAsync<int>(
                "SELECT COUNT(1) FROM Favorites WHERE UserId = @UserId AND PlaceId = @PlaceId",
                new { UserId = currentUserId.Value, PlaceId = id }) > 0;
        }

        place.DistanceKm = GeoHelper.CalculateDistanceKm(userLat, userLng, place.Latitude, place.Longitude);
        if (!place.IsDemo)
            place.GoogleMapsUrl ??= GeoHelper.BuildGoogleMapsUrl(place.Latitude, place.Longitude, place.Name);

        return place;
    }

    public async Task<PlaceDetailDto?> GetPlaceDetailBySlugAsync(string slug, int? currentUserId = null, double? userLat = null, double? userLng = null)
    {
        using var conn = _dbFactory.CreateConnection();

        var id = await conn.ExecuteScalarAsync<int?>(
            "SELECT Id FROM Places WHERE LOWER(Slug) = LOWER(@Slug)", new { Slug = slug.Trim() });

        if (!id.HasValue) return null;

        return await GetPlaceDetailAsync(id.Value, currentUserId, userLat, userLng);
    }

    public async Task<PlaceDetailDto> CreatePlaceAsync(CreatePlaceRequest request)
    {
        using var conn = _dbFactory.CreateConnection();

        var slug = GenerateSlug(request.Name);
        var originalSlug = slug;
        int count = 1;
        while (await conn.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM Places WHERE Slug = @Slug", new { Slug = slug }) > 0)
        {
            slug = $"{originalSlug}-{count++}";
        }

        var insertSql = @"
            INSERT INTO Places (Name, Slug, Description, Address, AreaId, CategoryId, PriceMin, PriceMax, OpeningHours, Latitude, Longitude, CoverImageUrl, Status)
            VALUES (@Name, @Slug, @Description, @Address, @AreaId, @CategoryId, @PriceMin, @PriceMax, @OpeningHours, @Latitude, @Longitude, @CoverImageUrl, 1)
            RETURNING Id;";

        var placeId = await conn.ExecuteScalarAsync<int>(insertSql, new
        {
            Name = request.Name.Trim(),
            Slug = slug,
            Description = request.Description?.Trim(),
            Address = request.Address.Trim(),
            request.AreaId,
            request.CategoryId,
            request.PriceMin,
            request.PriceMax,
            OpeningHours = string.IsNullOrWhiteSpace(request.OpeningHours) ? "07:00 - 21:00" : request.OpeningHours.Trim(),
            request.Latitude,
            request.Longitude,
            request.CoverImageUrl
        });

        if (request.MenuItems != null && request.MenuItems.Count > 0)
        {
            var insertMenuSql = "INSERT INTO MenuItems (PlaceId, Name, Price, Note) VALUES (@PlaceId, @Name, @Price, @Note)";
            foreach (var item in request.MenuItems)
            {
                await conn.ExecuteAsync(insertMenuSql, new
                {
                    PlaceId = placeId,
                    Name = item.Name.Trim(),
                    item.Price,
                    Note = item.Note?.Trim()
                });
            }
        }

        TriggerPlaceEmbeddingSync(placeId);

        return (await GetPlaceDetailAsync(placeId))!;
    }

    public async Task<PlaceDetailDto> UpdatePlaceAsync(int id, UpdatePlaceRequest request)
    {
        using var conn = _dbFactory.CreateConnection();

        var updateSql = @"
            UPDATE Places
            SET Name = @Name,
                Description = @Description,
                GoogleMapsUrl = CASE WHEN Address = @Address AND Name = @Name THEN GoogleMapsUrl END,
                Address = @Address,
                AreaId = @AreaId,
                CategoryId = @CategoryId,
                PriceMin = @PriceMin,
                PriceMax = @PriceMax,
                PriceRangeSourceUrl = CASE WHEN PriceMin = @PriceMin AND PriceMax = @PriceMax THEN PriceRangeSourceUrl END,
                PriceRangeNote = CASE WHEN PriceMin = @PriceMin AND PriceMax = @PriceMax THEN PriceRangeNote END,
                PriceRangeFromMenu = PriceRangeFromMenu AND PriceMin = @PriceMin AND PriceMax = @PriceMax,
                OpeningHours = @OpeningHours,
                Latitude = @Latitude,
                Longitude = @Longitude,
                CoverImageUrl = COALESCE(@CoverImageUrl, CoverImageUrl),
                Status = @Status,
                UpdatedAt = CURRENT_TIMESTAMP
            WHERE Id = @Id";

        var rows = await conn.ExecuteAsync(updateSql, new
        {
            Id = id,
            Name = request.Name.Trim(),
            Description = request.Description?.Trim(),
            Address = request.Address.Trim(),
            request.AreaId,
            request.CategoryId,
            request.PriceMin,
            request.PriceMax,
            OpeningHours = string.IsNullOrWhiteSpace(request.OpeningHours) ? "07:00 - 21:00" : request.OpeningHours.Trim(),
            request.Latitude,
            request.Longitude,
            request.CoverImageUrl,
            Status = (int)request.Status
        });

        if (rows == 0)
        {
            throw new KeyNotFoundException("Không tìm thấy địa điểm.");
        }

        if (request.MenuItems != null)
        {
            await conn.ExecuteAsync("DELETE FROM MenuItems WHERE PlaceId = @Id", new { Id = id });
            var insertMenuSql = "INSERT INTO MenuItems (PlaceId, Name, Price, Note) VALUES (@PlaceId, @Name, @Price, @Note)";
            foreach (var item in request.MenuItems)
            {
                await conn.ExecuteAsync(insertMenuSql, new
                {
                    PlaceId = id,
                    Name = item.Name.Trim(),
                    item.Price,
                    Note = item.Note?.Trim()
                });
            }
        }

        TriggerPlaceEmbeddingSync(id);

        return (await GetPlaceDetailAsync(id))!;
    }

    public async Task<bool> DeletePlaceAsync(int id)
    {
        using var conn = _dbFactory.CreateConnection();
        var rows = await conn.ExecuteAsync("UPDATE Places SET Status = 2, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = @Id", new { Id = id });
        if (rows > 0)
        {
            TriggerPlaceEmbeddingSync(id);
        }
        return rows > 0;
    }

    private void TriggerPlaceEmbeddingSync(int placeId) =>
        RagBackgroundHelper.Enqueue(_scopeFactory, _logger, rag => rag.SyncPlaceEmbeddingAsync(placeId), $"PlaceId={placeId}");

    private static string GenerateSlug(string phrase)
    {
        string str = phrase.ToLowerInvariant();
        string[] vietnameseSigns = [
            "aAeEoOuUiIdDyY",
            "áàạảãâấầậẩẫăắằặẳẵ",
            "ÁÀẠẢÃÂẤẦẬẨẪĂẮẰẶẲẴ",
            "éèẹẻẽêếềệểễ",
            "ÉÈẸẺẼÊẾỀỆỂỄ",
            "óòọỏõôốồộổỗơớờợởỡ",
            "ÓÒỌỎÕÔỐỒỘỔỖƠỚỜỢỞỠ",
            "úùụủũưứừựửữ",
            "ÚÙỤỦŨƯỨỪỰỬỮ",
            "íìịỉĩ",
            "ÍÌỊỈĨ",
            "đ",
            "Đ",
            "ýỳỵỷỹ",
            "ÝỲỴỶỸ"
        ];
        for (int i = 1; i < vietnameseSigns.Length; i++)
        {
            for (int j = 0; j < vietnameseSigns[i].Length; j++)
                str = str.Replace(vietnameseSigns[i][j], vietnameseSigns[0][i - 1]);
        }

        str = Regex.Replace(str, @"[^a-z0-9\s-]", "");
        str = Regex.Replace(str, @"\s+", " ").Trim();
        str = str.Substring(0, str.Length <= 100 ? str.Length : 100).Trim();
        str = Regex.Replace(str, @"\s", "-");
        return str;
    }
}
