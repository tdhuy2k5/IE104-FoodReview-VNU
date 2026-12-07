using Dapper;

namespace FoodReview.Api.Data;

public static class DbInitializer
{
    public static async Task InitializeAsync(IDbConnectionFactory factory, IWebHostEnvironment env)
    {
        using var conn = factory.CreateConnection();

        var schemaPath = Path.Combine(env.ContentRootPath, "schema.sql");
        if (!File.Exists(schemaPath))
        {
            schemaPath = Path.Combine(env.ContentRootPath, "..", "..", "docs", "schema.sql");
        }

        if (File.Exists(schemaPath))
        {
            var schemaSql = await File.ReadAllTextAsync(schemaPath);
            await conn.ExecuteAsync(schemaSql);
        }
        else
        {
            throw new FileNotFoundException($"Không tìm thấy file schema.sql tại '{schemaPath}'.");
        }

        if (env.IsDevelopment() && await conn.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM Users") == 0)
        {
            var adminHash = BCrypt.Net.BCrypt.HashPassword("Admin@123");
            var studentHash = BCrypt.Net.BCrypt.HashPassword("Student@123");

            var insertUserSql = @"
                INSERT INTO Users (Email, PasswordHash, DisplayName, AvatarUrl, Role, Status)
                VALUES (@Email, @PasswordHash, @DisplayName, @AvatarUrl, @Role, @Status)";

            await conn.ExecuteAsync(insertUserSql, new[]
            {
                new { Email = "admin@langdaihoc.vn", PasswordHash = adminHash, DisplayName = "Quản Trị Viên (Admin)", AvatarUrl = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150", Role = 1, Status = 0 },
                new { Email = "sinhvien@uit.edu.vn", PasswordHash = studentHash, DisplayName = "Minh Hoàng (UIT K19)", AvatarUrl = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150", Role = 0, Status = 0 },
                new { Email = "thuytien@hcmus.edu.vn", PasswordHash = studentHash, DisplayName = "Thủy Tiên (KHTN)", AvatarUrl = "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150", Role = 0, Status = 0 }
            });
        }

        var areaCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM Areas");
        if (areaCount == 0)
        {
            var insertAreaSql = "INSERT INTO Areas (Name, Description) VALUES (@Name, @Description)";
            await conn.ExecuteAsync(insertAreaSql, new[]
            {
                new { Name = "KTX Khu A & Cổng KTX A", Description = "Khu vực các quán ăn bao quanh KTX A" },
                new { Name = "KTX Khu B & Cổng KTX B", Description = "Đường Tô Vĩnh Diện và các quán ăn phục vụ sinh viên KTX B" },
                new { Name = "Khu Chợ Đêm Làng Đại Học", Description = "Khu chợ đêm, phố ăn vặt gần Nhà văn hóa Sinh viên" },
                new { Name = "Dốc ĐH Quốc Tế & ĐH Tự Nhiên", Description = "Trục đường dốc đối diện cổng trường ĐH Quốc Tế" },
                new { Name = "Trục Đường Vành Đai ĐHQG", Description = "Đoạn gần ĐH Bách Khoa CS2 và ĐH CNTT (UIT)" },
                new { Name = "Khu Tân Lập & Lân Cận", Description = "Khu ẩm thực Tân Lập giáp ranh Làng Đại học" }
            });
        }

        var catCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(1) FROM Categories");
        if (catCount == 0)
        {
            var insertCatSql = "INSERT INTO Categories (Name, Slug, Icon) VALUES (@Name, @Slug, @Icon)";
            await conn.ExecuteAsync(insertCatSql, new[]
            {
                new { Name = "Cơm Trưa / Cơm Tấm", Slug = "com-trua-com-tam", Icon = "utensils" },
                new { Name = "Bún / Phở / Mì", Slug = "bun-pho-mi", Icon = "soup" },
                new { Name = "Ăn Vặt & Xiên Nướng", Slug = "an-vat-xien-nuong", Icon = "flame" },
                new { Name = "Trà Sữa & Cà Phê", Slug = "tra-sua-ca-phe", Icon = "coffee" },
                new { Name = "Lẩu & Nướng Sinh Viên", Slug = "lau-nuong-sinh-vien", Icon = "pot" },
                new { Name = "Món Chay", Slug = "mon-chay", Icon = "leaf" }
            });
        }

        await conn.ExecuteAsync("""
            INSERT INTO Categories (Name, Slug, Icon) VALUES ('Căn tin', 'can-tin', 'fork')
            ON CONFLICT (Slug) DO NOTHING;
            """);
        await PlaceCatalogSeeder.SeedAsync(conn, env.ContentRootPath);
    }
}
