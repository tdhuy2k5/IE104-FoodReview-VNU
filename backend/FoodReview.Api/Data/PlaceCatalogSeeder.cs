using System.Data;
using System.Text.Json;
using Dapper;
using FoodReview.Api.Models;

namespace FoodReview.Api.Data;

internal static class PlaceCatalogSeeder
{
    private sealed record MenuEntry(
        string Name, decimal? Price, string? Note, string? PriceSourceUrl = null, decimal? PreviousPrice = null,
        string? MenuSourceUrl = null, decimal? PriceMax = null, bool IsAddOn = false, string? PreviousNote = null);
    private sealed record RetiredMenuEntry(string Name, decimal Price, string? PriceSourceUrl = null);

    private sealed record CatalogPlace(
        string Slug, string Name, string Description, string Address, string AreaName,
        string CategorySlug, decimal? PriceMin, decimal? PriceMax, string? OpeningHours,
        double? Latitude, double? Longitude, string? CoverImageUrl, bool IsDemo,
        string? SourceUrl, List<MenuEntry> MenuItems, string? PhotoSourceUrl = null,
        string? PreviousCoverImageUrl = null, string? PreviousAddress = null, string? PreviousSourceUrl = null,
        string? PriceRangeSourceUrl = null, string? PriceRangeNote = null,
        decimal? PreviousPriceMin = null, decimal? PreviousPriceMax = null, string? PreviousCategorySlug = null,
        List<RetiredMenuEntry>? RetiredMenuItems = null, bool PriceRangeFromMenu = false,
        string? AlternatePreviousCoverImageUrl = null, string? GoogleMapsUrl = null, string? PreviousPhotoSourceUrl = null);

    public static async Task SeedAsync(IDbConnection conn, string contentRoot)
    {
        await using var file = File.OpenRead(Path.Combine(contentRoot, "Data", "catalog.json"));
        var places = await JsonSerializer.DeserializeAsync<List<CatalogPlace>>(file, JsonSerializerOptions.Web)
            ?? throw new InvalidDataException("Không đọc được danh sách quán trong catalog.json.");

        using var transaction = conn.BeginTransaction();
        await RetireSamplePlacesAsync(conn, transaction);

        foreach (var place in places)
        {
            var id = await conn.QuerySingleOrDefaultAsync<int?>(@"
                INSERT INTO Places (Slug, Name, Description, Address, AreaId, CategoryId,
                                    PriceMin, PriceMax, OpeningHours, Latitude, Longitude,
                                    CoverImageUrl, IsDemo, SourceUrl, PhotoSourceUrl, PriceRangeSourceUrl, PriceRangeNote,
                                    PriceRangeFromMenu, GoogleMapsUrl, Status)
                SELECT @Slug, @Name, @Description, @Address, a.Id, c.Id,
                       COALESCE(@PriceMin, 0), COALESCE(@PriceMax, 0), @OpeningHours, @Latitude, @Longitude,
                       @CoverImageUrl, @IsDemo, @SourceUrl, @PhotoSourceUrl, @PriceRangeSourceUrl, @PriceRangeNote,
                       @PriceRangeFromMenu, @GoogleMapsUrl, 1
                FROM (SELECT Id FROM Areas WHERE Name = @AreaName ORDER BY Id LIMIT 1) a
                CROSS JOIN Categories c
                WHERE c.Slug = @CategorySlug
                ON CONFLICT (Slug) DO NOTHING
                RETURNING Id;", place, transaction);

            if (!id.HasValue)
            {
                await RefreshExistingPlaceAsync(conn, transaction, place);
                await RefreshSourcedMenuAsync(conn, transaction, place);
                foreach (var retired in place.RetiredMenuItems ?? [])
                {
                    await conn.ExecuteAsync("""
                        DELETE FROM MenuItems m USING Places p
                        WHERE m.PlaceId = p.Id AND p.Slug = @Slug AND p.SourceUrl = @SourceUrl
                            AND m.Name = @Name AND m.Price = @Price
                            AND m.PriceSourceUrl IS NOT DISTINCT FROM @PriceSourceUrl;
                        """, new { place.Slug, place.SourceUrl, retired.Name, retired.Price, retired.PriceSourceUrl }, transaction);
                }
                continue;
            }

            if (place.MenuItems.Count > 0)
            {
                await conn.ExecuteAsync(@"
                    INSERT INTO MenuItems (PlaceId, Name, Price, Note, PriceSourceUrl, MenuSourceUrl, PriceMax, IsAddOn)
                    VALUES (@PlaceId, @Name, @Price, @Note, @PriceSourceUrl, @MenuSourceUrl, @PriceMax, @IsAddOn);",
                    place.MenuItems.Select(item => new
                    {
                        PlaceId = id.Value, item.Name, Price = item.Price ?? 0, item.Note,
                        item.PriceSourceUrl, item.MenuSourceUrl, item.PriceMax, item.IsAddOn
                    }),
                    transaction);
            }

        }
        transaction.Commit();
    }

    private static async Task RefreshSourcedMenuAsync(IDbConnection conn, IDbTransaction transaction, CatalogPlace place)
    {
        foreach (var item in place.MenuItems.Where(item => item.MenuSourceUrl != null || (item.Price > 0 && item.PriceSourceUrl != null)))
        {
            await conn.ExecuteAsync("""
                WITH target AS (
                    SELECT Id FROM Places
                    WHERE Slug = @Slug AND NOT IsDemo AND SourceUrl = @SourceUrl
                    FOR UPDATE
                ), existing AS (
                    SELECT m.Id, (
                        @Price > 0 AND @PriceSourceUrl IS NOT NULL AND m.PriceSourceUrl IS NULL
                        AND (m.Price = 0 OR m.Price = @PreviousPrice OR m.Price = @Price)
                    ) AS CanUpdatePrice
                    FROM MenuItems m JOIN target t ON t.Id = m.PlaceId WHERE m.Name = @Name
                ), refreshed AS (
                    UPDATE MenuItems
                    SET Price = CASE WHEN existing.CanUpdatePrice THEN @Price ELSE MenuItems.Price END,
                        PriceMax = CASE WHEN existing.CanUpdatePrice THEN @PriceMax ELSE MenuItems.PriceMax END,
                        PriceSourceUrl = CASE WHEN existing.CanUpdatePrice THEN @PriceSourceUrl ELSE MenuItems.PriceSourceUrl END,
                        MenuSourceUrl = COALESCE(MenuItems.MenuSourceUrl, @MenuSourceUrl),
                        IsAddOn = MenuItems.IsAddOn OR @IsAddOn,
                        Note = CASE
                            WHEN existing.CanUpdatePrice AND (Note IS NULL OR Note = @PreviousNote OR Note = 'Giá từng được nguồn công bố') THEN @Note
                            WHEN @Price = 0 AND @MenuSourceUrl IS NOT NULL THEN COALESCE(Note, @Note)
                            ELSE Note END
                    FROM existing
                    WHERE MenuItems.Id = existing.Id
                        AND (existing.CanUpdatePrice OR (MenuItems.MenuSourceUrl IS NULL AND @MenuSourceUrl IS NOT NULL)
                            OR (@Price = 0 AND @MenuSourceUrl IS NOT NULL AND MenuItems.Note IS NULL AND @Note IS NOT NULL)
                            OR (@IsAddOn AND NOT MenuItems.IsAddOn))
                    RETURNING MenuItems.Id
                )
                INSERT INTO MenuItems (PlaceId, Name, Price, Note, PriceSourceUrl, MenuSourceUrl, PriceMax, IsAddOn)
                SELECT Id, @Name, @Price, @Note, @PriceSourceUrl, @MenuSourceUrl, @PriceMax, @IsAddOn FROM target
                WHERE NOT EXISTS (SELECT 1 FROM existing);
                """, new
                {
                    place.Slug, place.SourceUrl, item.Name, Price = item.Price ?? 0, item.PreviousPrice, item.Note, item.PreviousNote,
                    item.PriceSourceUrl, item.MenuSourceUrl, item.PriceMax, item.IsAddOn
                }, transaction);
        }
    }

    private static Task RetireSamplePlacesAsync(IDbConnection conn, IDbTransaction transaction)
    {
        // Older installations seeded these same reviews using a regular user ID.
        return conn.ExecuteAsync("""
            DELETE FROM Reviews r
            USING Places p, (VALUES
                ('com-tam-cay-bang', 5, 'Quán ruột của mình suốt 3 năm ở KTX B! Miếng sườn to ướp rất vừa miệng, cơm thêm thoải mái không phụ thu.'),
                ('bun-bo-hue-o-oanh', 4, 'Nước dùng rất thơm, nêm nếm đậm đà. Ăn xong no căng bụng giá chỉ 35k quá hợp túi tiền sinh viên.')
            ) AS sample(Slug, Rating, Content)
            WHERE r.PlaceId = p.Id AND p.Slug = sample.Slug
              AND (p.IsDemo OR p.SourceUrl IS NULL)
              AND r.Rating = sample.Rating AND r.Content = sample.Content;

            UPDATE Places
            SET Status = @Hidden, UpdatedAt = CURRENT_TIMESTAMP
            WHERE Status <> @Hidden AND (
                IsDemo OR (SourceUrl IS NULL AND Slug IN ('com-tam-cay-bang', 'bun-bo-hue-o-oanh'))
            );
            """, new { Hidden = (int)PlaceStatus.Hidden }, transaction);
    }

    private static Task RefreshExistingPlaceAsync(IDbConnection conn, IDbTransaction transaction, CatalogPlace place)
    {
        // Replace a populated field only when it still matches the earlier catalog value.
        return conn.ExecuteAsync(@"
            UPDATE Places p
            SET CategoryId = new_category.Id
            FROM Categories old_category, Categories new_category
            WHERE p.Slug = @Slug AND p.SourceUrl = @SourceUrl
                AND old_category.Slug = @PreviousCategorySlug AND p.CategoryId = old_category.Id
                AND new_category.Slug = @CategorySlug;

            UPDATE Places
            SET PriceMin = COALESCE(@PriceMin, 0), PriceMax = COALESCE(@PriceMax, 0),
                PriceRangeSourceUrl = @PriceRangeSourceUrl, PriceRangeNote = @PriceRangeNote,
                PriceRangeFromMenu = @PriceRangeFromMenu
            WHERE Slug = @Slug AND SourceUrl = @SourceUrl AND NOT IsDemo
                AND PriceRangeSourceUrl IS NULL AND (
                    (PriceMin = @PreviousPriceMin AND PriceMax = @PreviousPriceMax)
                    OR (@PriceRangeSourceUrl IS NOT NULL AND (
                        (PriceMin = 0 AND PriceMax = 0)
                        OR (PriceMin = @PriceMin AND PriceMax = @PriceMax)
                    ))
                );

            UPDATE Places
            SET PriceRangeFromMenu = @PriceRangeFromMenu
            WHERE Slug = @Slug AND SourceUrl = @SourceUrl AND NOT IsDemo
                AND PriceRangeSourceUrl = @PriceRangeSourceUrl AND PriceMin = @PriceMin AND PriceMax = @PriceMax
                AND PriceRangeFromMenu <> @PriceRangeFromMenu;

            UPDATE Places
            SET CoverImageUrl = CASE
                    WHEN NULLIF(CoverImageUrl, '') IS NULL OR CoverImageUrl = @PreviousCoverImageUrl
                        OR CoverImageUrl = @AlternatePreviousCoverImageUrl
                    THEN COALESCE(@CoverImageUrl, CoverImageUrl) ELSE CoverImageUrl END,
                Address = CASE WHEN Address = @PreviousAddress THEN @Address ELSE Address END,
                SourceUrl = CASE WHEN SourceUrl = @PreviousSourceUrl THEN @SourceUrl ELSE SourceUrl END,
                PhotoSourceUrl = CASE WHEN PhotoSourceUrl IS NULL OR PhotoSourceUrl = @PreviousPhotoSourceUrl
                    THEN COALESCE(@PhotoSourceUrl, PhotoSourceUrl) ELSE PhotoSourceUrl END,
                GoogleMapsUrl = COALESCE(GoogleMapsUrl, @GoogleMapsUrl),
                OpeningHours = COALESCE(NULLIF(OpeningHours, ''), @OpeningHours, OpeningHours)
            WHERE Slug = @Slug AND IsDemo = @IsDemo AND (
                ((NULLIF(CoverImageUrl, '') IS NULL OR CoverImageUrl = @PreviousCoverImageUrl
                    OR CoverImageUrl = @AlternatePreviousCoverImageUrl)
                    AND @CoverImageUrl IS NOT NULL AND CoverImageUrl IS DISTINCT FROM @CoverImageUrl)
                OR (Address = @PreviousAddress AND Address <> @Address)
                OR (SourceUrl = @PreviousSourceUrl AND SourceUrl IS DISTINCT FROM @SourceUrl)
                OR ((PhotoSourceUrl IS NULL OR PhotoSourceUrl = @PreviousPhotoSourceUrl)
                    AND @PhotoSourceUrl IS NOT NULL AND PhotoSourceUrl IS DISTINCT FROM @PhotoSourceUrl)
                OR (GoogleMapsUrl IS NULL AND @GoogleMapsUrl IS NOT NULL)
                OR (NULLIF(OpeningHours, '') IS NULL AND @OpeningHours IS NOT NULL)
            );", place, transaction);
    }
}
