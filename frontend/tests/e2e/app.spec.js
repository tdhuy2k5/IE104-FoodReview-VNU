import { test, expect } from "@playwright/test";

test("site startup shows animated dots and keeps the requested route on reload", async ({ page }) => {
  await fixtures(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const loading = page.locator(".home-startup");
  await expect(loading).toBeVisible();
  await expect(loading).toHaveCSS("animation-duration", "1.9s");
  await expect(loading.locator(".home-startup-dots i")).toHaveCount(3);
  await expect(loading.locator(".food-story-bubble")).toHaveCount(0);
  await expect(loading.locator(".home-startup-dots i").first()).toHaveCSS("animation-name", "home-startup-dot");
  await expect(loading.locator(".home-startup-dots i").first()).toHaveCSS("animation-duration", "0.9s");
  await expect(page.getByRole("button", { name: "Mở sổ tay" })).toHaveCount(0);
  await expect(loading).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mở sổ tay" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
  await nav.getByRole("link", { name: "Địa điểm" }).click();
  await expect(page.getByRole("heading", { name: "Địa điểm", exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Trang chủ" }).click();
  await expect(page.getByRole("button", { name: "Mở sổ tay" })).toBeVisible();
  await expect(loading).toHaveCount(0);

  const location = "/dia-diem?page=2";
  const locationHeading = page.getByRole("heading", { name: "Địa điểm", exact: true });
  await page.goto(location, { waitUntil: "domcontentloaded" });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(locationHeading).toBeVisible();
  await expect(page).toHaveURL(new RegExp("/dia-diem\\?page=2$"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(loading).toBeVisible();
  await expect(loading).toHaveCount(0);
  await expect(locationHeading).toBeVisible();
  await expect(page).toHaveURL(new RegExp("/dia-diem\\?page=2$"));
});

test("users post and remove replies, see their report history, and cannot open admin", async ({ page }) => {
  await fixtures(page);
  const timestamp = "2026-11-18T00:00:00Z";
  const json = (data) => ({ json: { success: true, message: "", data } });
  let reply = null;
  await page.route("**/api/review-replies/**", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      reply = { id: 4, authorId: 10, authorName: "Bạn Kiểm Thử", content: request.postDataJSON().content, createdAt: timestamp };
      return route.fulfill(json(reply.id));
    }
    if (request.method() === "DELETE") {
      reply = null;
      return route.fulfill(json(true));
    }
    return route.fulfill(json({ items: reply ? [reply] : [], totalPages: 1 }));
  });
  await page.route("**/api/my-reports?*", (route) => route.fulfill(json({
    items: [{ id: 3, kind: "review", reason: 2, status: 1, createdAt: timestamp, handledAt: timestamp, placeName: "Cơm Tấm Cây Bàng" }],
    totalPages: 1,
  })));
  await page.goto("/dang-nhap?next=%2Fquan-tri");
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Trang dành cho quản trị viên" })).toBeVisible();
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Trang chủ" }).click();
  await page.locator(".restaurant-card").getByRole("link", { name: "Cơm Tấm Cây Bàng", exact: true }).click();
  const review = page.locator("#reviews article").filter({ hasText: "Người đánh giá" });
  await review.getByRole("button", { name: "Trả lời", exact: true }).click();
  await review.getByRole("textbox", { name: "Viết phản hồi" }).fill("Bạn thường gọi món nào?");
  await review.getByRole("button", { name: "Gửi phản hồi" }).click();
  await expect(review.getByText("Bạn thường gọi món nào?", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await review.getByRole("button", { name: "Xóa phản hồi" }).click();
  await expect(review.getByText("Chưa có phản hồi.")).toBeVisible();
  await page.getByRole("button", { name: "Tài khoản của Bạn Kiểm Thử" }).click();
  await page.getByRole("link", { name: "Trang cá nhân", exact: true }).click();
  await page.getByRole("link", { name: "Báo cáo của tôi", exact: true }).click();
  await expect(page.getByText("Đã xử lý", { exact: true })).toBeVisible();
  await expect(page.getByText("Thông tin sai lệch", { exact: true })).toBeVisible();
});

test("admin resolves reports and opens each admin section on mobile", async ({ page }) => {
  await fixtures(page, undefined, 10, "Admin");
  let status = 0;
  await page.setViewportSize({ width: 390, height: 850 });
  await page.route("**/api/admin/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/admin/reports/automatic") return route.fulfill({ status: 404, body: "" });
    let data = [];
    if (path === "/api/admin/reports") data = [
      { id: 3, reviewId: 9, reviewAuthorName: "Người đánh giá", reporterName: "Người báo cáo", reason: 2, status, createdAt: "2026-11-18T00:00:00Z" },
    ];
    if (path === "/api/admin/reports/3/resolve") {
      expect(request.postDataJSON()).toEqual({ status: 1, hideReview: true });
      status = 1;
      data = true;
    }
    if (path === "/api/admin/reviews") data = { items: [], totalPages: 0 };
    await route.fulfill({ json: { success: true, message: "", data } });
  });
  await page.goto("/dang-nhap");
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.getByRole("button", { name: "Tài khoản của Bạn Kiểm Thử" }).click();
  await page.getByRole("link", { name: "Quản trị", exact: true }).click();
  await page.getByRole("button", { name: "Xử lý và ẩn đánh giá", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xác nhận", exact: true }).click();
  await expect(page.getByText("Không còn báo cáo đang chờ.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Chỉ hiện báo cáo đang chờ" }).uncheck();
  await expect(page.getByText("Đã xử lý", { exact: true })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Các mục quản trị" });
  for (const [label, heading] of [["Đánh giá", "Kiểm duyệt đánh giá"], ["Tài khoản", "Quản lý tài khoản"], ["Địa điểm", "Quản lý địa điểm"]]) {
    await tabs.getByRole("link", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("home assistant opens and reads the chat API response", async ({ page }) => {
  await fixtures(page);
  await page.route("**/api/chat", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toEqual({ message: "Tìm cơm tấm dưới 40k" });
    await route.fulfill({ json: { success: true, data: {
      reply: "Đây là quán có thực đơn phù hợp.",
      isGeminiConfigured: false,
      suggestedPlaces: [{
        placeId: 1, slug: "quan-1", name: "Cơm Tấm Cây Bàng", areaName: "KTX Khu B",
        categoryName: "Cơm tấm", priceMin: 0, priceMax: 0, averageRating: 0,
        googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=10.878,106.806",
      }],
    } } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Hỏi trợ lý ẩm thực", exact: true }).click();
  const panel = page.getByRole("region", { name: "Trợ lý ẩm thực" });
  await panel.getByRole("textbox", { name: "Câu hỏi về quán ăn" }).fill("Tìm cơm tấm dưới 40k");
  await panel.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect(panel.getByText("Đây là quán có thực đơn phù hợp.")).toBeVisible();
  await expect(panel.getByText("Chưa có khoảng giá")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Cơm Tấm Cây Bàng" })).toHaveAttribute("href", "/quan/quan-1");
  const mapLink = panel.getByRole("link", { name: "Tìm trên Google Maps" });
  await expect(mapLink).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=10.878,106.806");
});

test("place detail embeds the exact coordinates used by its Google Maps directions", async ({ page }) => {
  const { places } = await fixtures(page);
  await page.goto("/quan/quan-1");

  const map = page.getByTitle(`Bản đồ vị trí ${places[0].name}`);
  await expect(map).toBeVisible();
  const embed = new URL(await map.getAttribute("src"));
  expect(embed.hostname).toBe("www.google.com");
  expect(embed.pathname).toBe("/maps/embed");
  expect(embed.searchParams.get("pb")).toContain("10.8801,106.7792");

  const directions = page.getByRole("link", { name: "Chỉ đường", exact: true });
  const destination = new URL(await directions.getAttribute("href")).searchParams.get("destination");
  expect(destination).toBe("10.8801,106.7792");
});

test("place detail without coordinates embeds a name search and never invents directions", async ({ page }) => {
  const { places } = await fixtures(page);
  await page.route("**/api/places/slug/quan-1", (route) => route.fulfill({
    json: { success: true, message: "Test fixture", data: {
      ...places[0], latitude: null, longitude: null, googleMapsUrl: null,
      address: "Địa chỉ kiểm thử, KTX Khu B", menuItems: [],
    } },
  }));
  await page.goto("/quan/quan-1");

  const map = page.getByTitle(`Bản đồ vị trí ${places[0].name}`);
  await expect(map).toBeVisible();
  const embed = new URL(await map.getAttribute("src"));
  expect(embed.pathname).toBe("/maps");
  expect(embed.searchParams.get("output")).toBe("embed");
  expect(embed.searchParams.get("q")).toContain(places[0].name);
  expect(embed.searchParams.get("q")).toContain("KTX Khu B");
  await expect(page.getByText("Chưa có tọa độ chính xác; bản đồ hiển thị kết quả tìm kiếm theo tên và địa chỉ.")).toBeVisible();

  const mapLink = page.getByRole("link", { name: "Tìm trên Google Maps", exact: true });
  await expect(mapLink).toHaveAttribute("href", /maps\/search\//);
  await expect(mapLink).not.toHaveAttribute("href", /maps\/dir\//);
});

test("assistant submits Enter and sends coordinates only after location permission", async ({ page, context }) => {
  await fixtures(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 10.8753844, longitude: 106.7993009 });
  let payload;
  await page.route("**/api/chat", async (route) => {
    payload = route.request().postDataJSON();
    await route.fulfill({ json: { success: true, data: {
      reply: "Đã sắp xếp theo khoảng cách.", isGeminiConfigured: false, suggestedPlaces: [],
    } } });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Hỏi trợ lý ẩm thực", exact: true }).click();
  const panel = page.getByRole("region", { name: "Trợ lý ẩm thực" });
  await panel.getByRole("button", { name: "Cho phép dùng vị trí để tìm quán gần tôi" }).click();
  await expect(panel.getByRole("status")).toContainText("Đã bật gợi ý theo vị trí");
  const composer = panel.getByRole("textbox", { name: "Câu hỏi về quán ăn" });
  await composer.fill("Quán nào gần tôi nhất?");
  await composer.press("Enter");
  await expect(panel.getByText("Đã sắp xếp theo khoảng cách.")).toBeVisible();
  expect(payload).toEqual({ message: "Quán nào gần tôi nhất?", userLat: 10.8753844, userLng: 106.7993009 });
});

test("review reactions aggregate across users and sync across views", async ({ page, browser, baseURL }) => {
  const { reactionStore } = await fixtures(page);
  const secondContext = await browser.newContext({ viewport: { width: 320, height: 850 }, hasTouch: true });
  try {
    const secondPage = await secondContext.newPage();
    await fixtures(secondPage, reactionStore, 11);
    for (const [tab, next] of [[page, "/"], [secondPage, "/quan/quan-1"]]) {
      await tab.goto(new URL(`/dang-nhap?next=${encodeURIComponent(next)}`, baseURL).href);
      await tab.getByLabel("Email", { exact: true }).fill("test@example.com");
      await tab.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
      await tab.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    }
    await page.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
    const card = page.locator(".featured-review-card").first();
    const secondCard = secondPage.locator("#reviews .review-card").filter({ hasText: "Người đánh giá" });
    await card.getByRole("button", { name: "Thả cảm xúc", exact: true }).click();
    await expect(card.getByRole("group", { name: "Chọn cảm xúc" }).getByRole("button")).toHaveCount(6);
    await card.getByRole("button", { name: "Yêu thích", exact: true }).click();
    await expect(card.getByRole("status")).toContainText("1 cảm xúc. Yêu thích 1.");

    await secondCard.getByRole("button", { name: "Thả cảm xúc", exact: true }).click();
    const palette = secondCard.getByRole("group", { name: "Chọn cảm xúc" });
    expect(await palette.evaluate((node) => {
      const bounds = node.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth;
    })).toBe(true);
    await palette.getByRole("button", { name: "Haha", exact: true }).click();
    await expect(secondCard.getByRole("status")).toContainText("2 cảm xúc. Yêu thích 1, Haha 1.");

    await card.locator(".featured-review-open").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("status")).toContainText("2 cảm xúc.");
    await dialog.getByRole("button", { name: "Yêu thích", exact: true }).click();
    await dialog.getByRole("group", { name: "Chọn cảm xúc" }).getByRole("button", { name: "Wow", exact: true }).click();
    await expect(dialog.getByRole("status")).toContainText("2 cảm xúc. Haha 1, Wow 1.");
    await page.keyboard.press("Escape");
    await expect(card.getByRole("button", { name: "Wow", exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Wow", exact: true }).click();
    await card.getByRole("group", { name: "Chọn cảm xúc" }).getByRole("button", { name: "Wow", exact: true }).click();
    await expect(card.getByRole("status")).toContainText("1 cảm xúc. Haha 1.");
    await expect(card.getByRole("button", { name: "Thả cảm xúc", exact: true })).toBeVisible();
  } finally {
    await secondContext.close();
  }
});

test("featured report submits real payload and keeps errors visible", async ({ page }) => {
  const state = await fixtures(page);
  await page.goto("/dang-nhap");
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.locator(".user-trigger")).toBeVisible();
  await page.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
  await page.locator(".featured-review-card").first().getByRole("button", { name: "Báo cáo", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").click();
  await dialog.getByRole("option", { name: "Thông tin sai lệch", exact: true }).click();
  await dialog.getByRole("textbox").fill("Please check the meal details.");
  await page.route("**/api/reviews/9/report", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await dialog.getByRole("button", { name: "Gửi báo cáo", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog).toBeVisible();
  await page.unroute("**/api/reviews/9/report");
  await dialog.getByRole("button", { name: "Gửi báo cáo", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(state.writes.some(write => write.path === "/api/reviews/9/report" && (write.body).reason === 2)).toBe(true);
});

test("clickable controls use pointer and the filter is beside the results heading", async ({ page }) => {
  test.setTimeout(60000);
  await fixtures(page);
  for (const path of ["/", "/dia-diem", "/cong-dong", "/lien-he", "/dang-nhap", "/dang-ky", "/quan/quan-1", "/thong-tin"]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.locator("h1").first().waitFor();
    const violations = await page.locator('button, a[href], [role="button"], [role="option"], select, input[type="radio"], input[type="checkbox"], input[type="file"]').evaluateAll(elements => elements.filter(el => {
      const visible = el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
      return visible && !el.matches(":disabled, [aria-disabled=true]") && getComputedStyle(el).cursor !== "pointer";
    }).map(el => ({ tag: el.tagName, text: el.textContent?.slice(0, 70), cursor: getComputedStyle(el).cursor })));
    expect(violations, path).toEqual([]);
    if (path === "/" || path === "/dia-diem") {
      await expect(page.getByRole("searchbox")).toHaveCount(0);
    }
    if (path === "/dia-diem") {
      await expect(page.locator(".places-heading").getByRole("button", { name: "Bộ lọc" })).toBeVisible();
    }
  }
  await page.goto("/dia-diem");
  await page.locator(".filter-trigger").click();
  await page.getByRole("dialog").getByRole("combobox").first().click();
  for (const option of await page.getByRole("option").all()) await expect(option).toHaveCSS("cursor", "pointer");
  await page.keyboard.press("Escape");
  for (const radio of await page.getByRole("radio").all()) await expect(radio).toHaveCSS("cursor", "pointer");
});

test("featured review opens full text, browses photos and restores keyboard focus", async ({ page }) => {
  await fixtures(page);
  const content = "A warm meal after class. ".repeat(12);
  await page.route("**/api/reviews/featured?placeId=1", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, data: [
    { id: 501, placeId: 1, placeSlug: "quan-1", placeName: "Cơm Tấm Cây Bàng", status: 1, rating: 5, content, author: { id: 77, displayName: "Review author" }, createdAt: "2026-11-18T00:00:00Z", images: [
      { id: 1, imageUrl: "/uploads/featured-1.png", altText: "First meal photo" },
      { id: 2, imageUrl: "/uploads/featured-2.png", altText: "Second meal photo" },
    ] }],
  }) }));
  await page.route("**/uploads/featured-*.png", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="orange"/></svg>' }));
  await page.goto("/");
  await page.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
  const open = page.locator(".featured-review-open").first();
  await expect(open).toContainText("...");
  await open.focus();
  await open.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".featured-review-full-content")).toHaveText(content.trim());
  await expect(dialog.getByRole("img", { name: "First meal photo" })).toBeVisible();
  await dialog.getByRole("button", { name: "Ảnh tiếp theo" }).click();
  await expect(dialog.getByRole("img", { name: "Second meal photo" })).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveText("2 / 2");
  await dialog.getByRole("button", { name: "Ảnh trước" }).click();
  await expect(dialog.getByRole("status")).toHaveText("1 / 2");
  await page.setViewportSize({ width: 390, height: 900 });
  await dialog.screenshot({ path: "test-results/featured-review-dialog.png" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.locator(".featured-review-read-more").first().click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("link", { name: "Xem quán và đánh giá" }).click();
  await expect(page).toHaveURL(/\/quan\/quan-1$/);
  await expect(dialog).toHaveCount(0);
});

test("place criteria exclude non-matching restaurants and apply only on submit", async ({ page }) => {
  const { places } = await fixtures(page);
  places[0].averageRating = 3;
  places[1].priceMax = 0;
  await page.goto("/dia-diem?page=2");
  await expect(page.getByRole("heading", { name: "Danh sách quán", exact: true })).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const sort = dialog.getByRole("combobox", { name: "Tiêu chí quán", exact: true });
  await sort.click();
  await dialog.getByRole("option", { name: "Từ 4 sao", exact: true }).click();
  await dialog.getByRole("option", { name: "Giá thấp đến cao", exact: true }).click();
  await dialog.getByRole("option", { name: "Giá cao đến thấp", exact: true }).click();
  await expect(dialog.getByRole("option", { name: "Giá thấp đến cao" })).toHaveAttribute("aria-selected", "false");
  await expect(dialog.getByRole("option", { name: "Giá cao đến thấp" })).toHaveAccessibleDescription("Ưu tiên 2");
  await expect(page).not.toHaveURL(/sort=/);
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/sort=rating&sort=price_desc/);
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page.locator(".filter-chips")).toContainText("Từ 4 sao");
  await expect(page.locator(".pagination-summary")).toContainText("12 quán");
  await expect(page.locator(".restaurant-card")).toHaveCount(6);
  await expect(page.locator(".restaurant-card").filter({ hasText: "Cơm Tấm Cây Bàng" })).toHaveCount(0);
  await expect(page.locator(".restaurant-card").filter({ hasText: "Góc ngon kiểm thử 2" })).toHaveCount(0);
  await page.locator(".filter-trigger").click();
  await expect(sort).toContainText("Từ 4 sao");
  await dialog.getByRole("button", { name: "Đặt lại", exact: true }).click();
  await expect(sort).toContainText("Tất cả quán");
  await expect(page).toHaveURL(/sort=rating/);
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).not.toHaveURL(/sort=/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Xem tất cả quán" })).toBeVisible();
});

test("community criterion shows only reviewed places and accepts legacy links", async ({ page }) => {
  const { places } = await fixtures(page);
  places.slice(1).forEach((place) => { place.reviewCount = 0; place.averageRating = 0; });

  await page.goto("/?sort=community_reviews");
  const result = page.locator("#places-results");
  await expect(result.locator(".restaurant-card")).toHaveCount(1);
  await page.locator(".filter-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Tiêu chí quán", exact: true }).click();
  await expect(dialog.getByRole("option", { name: "Có đánh giá cộng đồng", exact: true, selected: true })).toBeVisible();
  await expect(dialog.getByRole("option")).toHaveCount(5);
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/sort=popular$/);
  await expect(result.locator(".restaurant-card")).toHaveCount(1);
  await expect(result.getByRole("heading", { name: "Cơm Tấm Cây Bàng" })).toBeVisible();
});

test("food book flips between places, expands the menu and jumps beyond the first API page", async ({ page }) => {
  const { places } = await fixtures(page);
  places.push(...Array.from({ length: 101 }, (_, index) => {
    const id = index + 15;
    return { ...places[0], id, name: `Quán sổ tay ${id}`, slug: `quan-${id}`, coverImageUrl: null };
  }));
  const reviewFields = {
    placeId: 1,
    placeName: "Cơm Tấm Cây Bàng",
    placeSlug: "quan-1",
    author: { id: 99, displayName: "Featured author" },
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
    images: [],
  };
  await page.route("**/api/reviews/featured?placeId=1", route => route.fulfill({
    json: { success: true, data: [{ ...reviewFields, id: 103, status: 1, rating: 3, content: "Most reacted review" }] },
  }));
  await page.route("**/api/reviews/featured?placeId=2", route => route.fulfill({
    json: { success: true, data: [{
      ...reviewFields, id: 101, placeId: 2, placeSlug: "quan-2", placeName: places[1].name,
      status: 1, rating: 5, content: "Featured review of the second place",
    }] },
  }));
  await page.route("**/api/places/slug/quan-1", route => route.fulfill({
    json: { success: true, data: {
      ...places[0], menuItems: Array.from({ length: 41 }, (_, index) => ({
        id: index + 1, name: `Món kiểm thử ${index + 1}`, price: 28000, isAddOn: index === 5,
      })),
    } },
  }));
  await page.goto("/");
  const featured = page.locator(".featured-reviews");
  const open = featured.locator(".featured-review-open");
  const bookNav = featured.getByRole("navigation", { name: "Lật trang sổ tay" });
  const pageNumber = bookNav.getByRole("status");
  const menu = featured.locator(".featured-book-menu");
  const openBook = featured.getByRole("button", { name: "Mở sổ tay", exact: true });
  const closeBook = bookNav.getByRole("button", { name: "Đóng sổ tay", exact: true });
  await expect(openBook).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toHaveCount(0);
  const closedWidth = (await openBook.boundingBox()).width;
  const closedHeight = await openBook.evaluate((element) => element.offsetHeight);
  await openBook.press("Enter");
  await expect(closeBook).toBeVisible();
  await expect(featured.locator("#featured-book-content")).toBeFocused();
  const bookCover = featured.locator(".featured-book-cover");
  const turningVolume = featured.locator(".featured-book-volume");
  const paperEdge = featured.locator(".featured-book-paper-edge");
  await expect(turningVolume).toHaveCSS("animation-name", "featured-book-rotate-right");
  expect(await paperEdge.evaluate((edge) => edge.offsetWidth)).toBeGreaterThanOrEqual(30);
  await expect(bookCover).toHaveCSS("animation-name", "featured-book-unfold");
  await expect(featured.locator(".featured-book-profile")).toHaveCSS("animation-name", "featured-book-pages-open");
  await expect(featured.locator(".featured-book-right-page")).toHaveCSS("animation-name", "featured-book-pages-open");
  await expect(bookCover).toHaveCSS("transform", "none");
  expect(await bookCover.evaluate((element) => element.offsetHeight)).toBe(closedHeight);
  await expect(bookNav.getByRole("button")).toHaveText(["Trang trước", "Đóng sổ tay", "Trang sau"]);
  const spread = featured.locator(".featured-book-spread");
  const spreadWidth = (await spread.boundingBox()).width;
  const bookHeight = () => spread.evaluate((element) => element.offsetHeight);
  const desktopHeight = await bookHeight();
  expect(Math.abs(closedWidth - spreadWidth / 2)).toBeLessThan(2);
  await expect(open).toHaveText("Most reacted review");
  await expect(featured.locator("img.featured-book-photo")).toHaveCSS("object-fit", "contain");
  await expect(menu.getByText("Món kiểm thử 6")).toHaveCount(0);
  await menu.getByRole("button", { name: "Xem đủ 41 món" }).click();
  await expect(menu.getByRole("heading", { name: "Món thêm" })).toBeVisible();
  await expect(menu.getByText("Món kiểm thử 6")).toBeVisible();
  const menuList = menu.getByRole("region", { name: "Danh sách món" });
  expect(await menuList.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  await menu.getByText("Món kiểm thử 6", { exact: true }).scrollIntoViewIfNeeded();
  await expect(menu.getByText("Món kiểm thử 6")).toBeInViewport();
  expect(await bookHeight()).toBeGreaterThan(desktopHeight);
  await menu.getByRole("button", { name: "Thu gọn thực đơn" }).click();
  expect(await bookHeight()).toBe(desktopHeight);
  await featured.getByRole("button", { name: "Xem ảnh lớn" }).click();
  await expect(page.getByRole("dialog", { name: "Ảnh của Cơm Tấm Cây Bàng" })).toBeVisible();
  await page.keyboard.press("Escape");
  const movingFaces = spread.locator("[data-leaf-face]");
  await featured.locator(".featured-book-review .featured-review-rating").click();
  await expect(spread).toHaveAttribute("data-turning", "next");
  expect(await bookHeight()).toBe(desktopHeight);
  await expect(spread.locator('[data-leaf-face="front"]')).toHaveAttribute("data-side", "right");
  await expect(spread.locator('[data-leaf-face="back"]')).toHaveAttribute("data-side", "left");
  await expect(bookNav.getByRole("button", { name: "Trang sau" })).toBeDisabled();
  await expect(pageNumber).toHaveText(/^Trang 1 \/ 115/);
  await expect(pageNumber).toHaveText(/^Trang 2 \/ 115/);
  await expect(movingFaces).toHaveCount(0);
  await expect(open).toHaveText("Featured review of the second place");
  expect(await bookHeight()).toBe(desktopHeight);
  await closeBook.click();
  await expect(featured.locator("#featured-book-content")).toHaveAttribute("data-book-state", "closing");
  await expect(turningVolume).toHaveCSS("animation-name", "featured-book-rotate-front");
  await expect(bookCover).toHaveCSS("animation-name", "featured-book-fold");
  await expect(openBook).toBeFocused();
  await expect(menu).toBeHidden();
  await openBook.click();
  await expect(pageNumber).toHaveText(/^Trang 2 \/ 115/);
  await expect(bookCover).toHaveCSS("transform", "none");
  await spread.click({ position: { x: 10, y: 10 } });
  await expect(spread).toHaveAttribute("data-turning", "previous");
  await expect(spread.locator('[data-leaf-face="front"]')).toHaveAttribute("data-side", "left");
  await expect(pageNumber).toHaveText(/^Trang 1 \/ 115/);
  await expect(movingFaces).toHaveCount(0);
  await expect(open).toHaveText("Most reacted review");
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Most reacted review")).toBeVisible();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).last().click();
  await expect(pageNumber).toHaveText(/^Trang 1 \/ 115/);
  const index = featured.getByRole("combobox", { name: "Chọn quán trong sổ tay" });
  await index.press("End");
  await index.press("Enter");
  await expect(pageNumber).toHaveText(/^Trang 115 \/ 115/);
  await expect(featured.getByRole("heading", { name: "Quán sổ tay 115" })).toBeVisible();
  await expect(featured.getByText("Quán chưa có đánh giá nổi bật.")).toBeVisible();
  expect(await bookHeight()).toBe(desktopHeight);
  await expect(bookNav.getByRole("button", { name: "Trang sau" })).toBeDisabled();
  await index.press("Home");
  await index.press("Enter");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(bookCover).toHaveCSS("animation-name", "none");
  await expect(featured.locator(".featured-book-rotation")).toBeHidden();
  await bookNav.getByRole("button", { name: "Trang sau" }).click();
  await expect(movingFaces).toHaveCount(0);
  await bookNav.getByRole("button", { name: "Trang trước" }).click();
  const arrow = featured.getByRole("link", { name: "Ghé cộng đồng" }).locator('svg[data-icon="arrow"]');
  await expect(arrow).toHaveCSS("opacity", "1");
  expect(await featured.evaluate(el =>
    el.previousElementSibling?.id === "places-results" &&
    el.previousElementSibling.previousElementSibling?.classList.contains("hero"),
  )).toBe(true);
  await expect(page.locator(".community-preview")).toHaveCount(0);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await featured.screenshot({ path: `test-results/featured-reviews-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const mobileHeight = await bookHeight();
  await featured.locator(".featured-book-menu h3").click();
  await expect(spread.locator('[data-book-layer="current"]')).toHaveCSS("animation-name", "featured-book-mobile-out");
  await expect(pageNumber).toHaveText(/^Trang 2 \/ 115/);
  await expect(movingFaces).toHaveCount(0);
  expect(await bookHeight()).toBe(mobileHeight);
  await featured.locator(".featured-book-profile h3").click();
  await expect(pageNumber).toHaveText(/^Trang 1 \/ 115/);
  await featured.getByRole("button", { name: "Tiến một trang" }).click();
  await expect(pageNumber).toHaveText(/^Trang 2 \/ 115/);
  await featured.getByRole("button", { name: "Lùi một trang" }).click();
  await expect(pageNumber).toHaveText(/^Trang 1 \/ 115/);
  const mobileCoverHeight = await bookCover.evaluate((element) => element.offsetHeight);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await closeBook.click();
  expect(await openBook.evaluate((element) => element.offsetHeight)).toBe(mobileCoverHeight);
  await openBook.click();
  expect(await bookHeight()).toBe(mobileHeight);
  await featured.locator(".featured-review-place").first().click();
  await expect(page).toHaveURL(/\/quan\/quan-1$/);
  await page.goto("/dia-diem");
  await expect(featured).toHaveCount(0);
  await page.goto("/cong-dong");
  await expect(page.getByRole("link", { name: "Chọn quán để đánh giá" })).toHaveCount(0);
});

test("food book can read the first published review from the older API", async ({ page }) => {
  const { places } = await fixtures(page);
  await page.route("**/api/reviews/featured?placeId=1", (route) => route.fulfill({ status: 404, body: "" }));
  await page.route("**/api/reviews/place/1?pageSize=1&page=*", (route) => {
    const oldest = new URL(route.request().url()).searchParams.get("page") === "2";
    return route.fulfill({ json: { success: true, data: {
      totalPages: 2,
      items: [{
        id: oldest ? 51 : 52, placeId: 1, placeName: places[0].name, placeSlug: places[0].slug,
        author: { id: 20, displayName: "Người đánh giá" }, rating: 5,
        content: oldest ? "Bài đánh giá công khai đầu tiên" : "Bài mới hơn",
        createdAt: "2026-11-18T00:00:00Z", images: [], isSample: true,
      }],
    } } });
  });
  await page.goto("/");
  const featured = page.locator(".featured-reviews");
  await featured.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
  await expect(featured.locator(".featured-review-open")).toHaveText("Bài đánh giá công khai đầu tiên");
});

test("featured reviews show error and empty states without invented entries", async ({ page }) => {
  await fixtures(page);
  await page.route("**/api/reviews/featured?placeId=1", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.goto("/");
  const featured = page.locator(".featured-reviews");
  await featured.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
  await expect(featured.getByRole("button", { name: "Thử tải lại đánh giá" })).toBeVisible();
  await expect(featured.getByText("Cơm sườn nướng")).toBeVisible();
  await expect(featured.locator("article")).toHaveCount(0);
  await page.unroute("**/api/reviews/featured?placeId=1");
  await page.route("**/api/reviews/featured?placeId=1", route => route.fulfill({ json: { success: true, data: [] } }));
  await featured.getByRole("button", { name: "Thử tải lại đánh giá" }).click();
  await expect(featured.getByText("Quán chưa có đánh giá nổi bật.")).toBeVisible();
  await expect(featured.locator("article")).toHaveCount(0);
});

test("shared dropdown supports keyboard, selected rows and dismissal", async ({ page }) => {
  await fixtures(page);
  await page.goto("/dia-diem");
  await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const select = dialog.getByRole("combobox", { name: "Tiêu chí quán", exact: true });
  await select.focus();
  await select.press("ArrowDown");
  await expect(select).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".select-option[aria-selected=true]")).toHaveCount(0);
  await expect(select.locator(".dropdown-arrow")).toHaveCSS("border-radius", "50%");
  await expect(page.getByRole("option").first()).toHaveCSS("cursor", "pointer");
  await select.press("End");
  await select.press("Enter");
  await expect(page).not.toHaveURL(/sort=newest/);
  await expect(dialog.getByRole("option", { name: "Quán mới đăng", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(select).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".select-option[aria-selected=true]")).toHaveCount(1);
  await select.press("Escape");
  await expect(select).toHaveAttribute("aria-expanded", "false");
  await expect(select).toBeFocused();
  await select.click();
  await dialog.getByRole("heading").click();
  await expect(select).toHaveAttribute("aria-expanded", "false");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await select.click();
    const fits = await page.locator(".select-options").evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    });
    expect(fits).toBe(true);
    await dialog.screenshot({ path: `test-results/dropdown-${width}.png` });
    await select.press("Escape");
  }
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/sort=newest/);
  await expect(page.locator(".site-footer")).toHaveCSS("border-top-width", "1px");
});

async function fixtures(
  page,
  reactionStore = new Map(),
  userId = 10,
  role = "User",
) {
  // Test-only interception. These fixtures never enter the application bundle or database.
  const places = Array.from({ length: 14 }, (_, index) => ({
    id: index + 1,
    name: index === 0 ? "Cơm Tấm Cây Bàng" : `Góc ngon kiểm thử ${index + 1}`,
    slug: `quan-${index + 1}`,
    description: "Dữ liệu kiểm thử UI, không phải dữ liệu Backend thực tế.",
    address: "Địa chỉ kiểm thử, KTX Khu B",
    areaId: 2,
    areaName: "KTX Khu B",
    categoryId: 1,
    categoryName: "Cơm Trưa / Cơm Tấm",
    priceMin: 25000,
    priceMax: 40000,
    openingHours: "06:30 - 21:00",
    coverImageUrl:
      "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=700&q=80",
    averageRating: 4.5,
    reviewCount: 1,
    status: 1,
  }));
  let user = {
    id: userId,
    email: "test@example.com",
    displayName: "Bạn Kiểm Thử",
    role,
    createdAt: "2026-01-01T00:00:00Z",
    totalReviews: 1,
    totalFavorites: 0,
  };
  const saved = new Set();
  const review = {
    id: 9,
    placeId: 1,
    placeName: places[0].name,
    placeSlug: places[0].slug,
    rating: 5,
    content: "Một bữa ăn đáng nhớ quanh Làng Đại học.",
    status: 1,
    author: { id: 20, displayName: "Người đánh giá" },
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
    images: [],
  };
  let reviews = [review];
  const writes = [];
  let failed = false,
    hidden = false;
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname,
      method = req.method();
    let data;
    const ok = (value) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Test fixture",
          data: value,
        }),
      });
    if (method !== "GET")
      writes.push({
        path,
        method,
        body: path.includes("/upload") ? "multipart" : req.postDataJSON(),
      });
    if (failed)
      return route.fulfill({
        status: 503,
        contentType: "text/html",
        body: "<p>Test failure</p>",
      });
    if (path === "/api/areas")
      data = [
        { id: 2, name: "KTX Khu B", placeCount: places.length },
        { id: 3, name: "KTX Khu A", placeCount: 1 },
      ];
    else if (path === "/api/categories")
      data = [
        {
          id: 1,
          name: "Cơm Trưa / Cơm Tấm",
          slug: "com",
          placeCount: places.length,
        },
        { id: 5, name: "Món chay", slug: "chay", placeCount: 1 },
      ];
    else if (path === "/api/auth/login" || path === "/api/auth/register") {
      const body = req.postDataJSON();
      if (body.password === "wrong")
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Email hoặc mật khẩu không chính xác.",
          }),
        });
      data = {
        ...user,
        token:
          "eyJhbGciOiJIUzI1NiJ9." +
          Buffer.from(
            JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
          ).toString("base64url") +
          ".test-only-signature",
      };
    } else if (path === "/api/auth/me")
      data = { ...user, totalFavorites: saved.size };
    else if (path === "/api/auth/profile") {
      user = { ...user, ...req.postDataJSON() };
      data = user;
    } else if (path === "/api/favorites")
      data = places.filter((p) => saved.has(p.id));
    else if (/\/places\/\d+\/favorite$/.test(path)) {
      const id = Number(path.split("/")[3]);
      saved.has(id) ? saved.delete(id) : saved.add(id);
      data = { isFavorite: saved.has(id) };
    } else if (path.includes("/places/slug/")) {
      const place =
        places.find((p) => p.slug === path.split("/").at(-1)) || places[0];
      data = {
        ...place,
        status: hidden ? 2 : 1,
        latitude: 10.8801,
        longitude: 106.7792,
        isFavorite: saved.has(place.id),
        menuItems: [{ id: 1, name: "Cơm sườn nướng", price: 28000 }],
      };
    } else if (path === "/api/reviews/featured") {
      const placeId = Number(url.searchParams.get("placeId"));
      data = reviews.filter((item) => item.status === 1 && (!placeId || item.placeId === placeId))
        .slice(0, placeId ? 1 : 3);
    } else if (path.startsWith("/api/review-reactions/")) {
      const target = path.split("/").at(-1);
      const votes = reactionStore.get(target) ?? new Map();
      const account = req.headers().authorization ? user.id : null;
      if (method === "PUT") {
        if (account === null) return route.fulfill({ status: 401 });
        const reaction = req.postDataJSON().reaction;
        if (reaction) votes.set(account, reaction);
        else votes.delete(account);
        reactionStore.set(target, votes);
      }
      const counts = {};
      for (const reaction of votes.values()) counts[reaction] = (counts[reaction] ?? 0) + 1;
      data = { mine: account === null ? null : votes.get(account) ?? null, counts };
    } else if (path === "/api/upload")
      data = { url: "/uploads/test-image.webp" };
    else if (path === "/api/contact" && method === "POST") data = { id: 42 };
    else if (path.endsWith("/report")) data = { id: 40, status: 0 };
    else if (path.startsWith("/api/reviews/place/") && method === "POST") {
      const input = req.postDataJSON();
      const place = places.find((item) => item.id === Number(path.split("/").at(-1)));
      if (!place) return route.fulfill({ status: 404 });
      const created = {
        ...review,
        ...input,
        id: 30,
        placeId: place.id,
        placeName: place.name,
        author: { id: user.id, displayName: user.displayName },
        images: [],
      };
      reviews = [created, ...reviews];
      data = created;
    } else if (/\/reviews\/\d+$/.test(path) && method === "PUT") {
      const id = Number(path.split("/").at(-1));
      reviews = reviews.map((r) =>
        r.id === id
          ? { ...r, ...req.postDataJSON(), updatedAt: new Date().toISOString() }
          : r,
      );
      data = reviews.find((r) => r.id === id);
    } else if (/\/reviews\/\d+$/.test(path) && method === "DELETE") {
      reviews = reviews.filter((r) => r.id !== Number(path.split("/").at(-1)));
      data = true;
    } else if (path.startsWith("/api/reviews/")) {
      let items = path.endsWith("/my")
        ? reviews.filter((r) => r.author.id === user.id)
        : reviews;
      if (path.startsWith("/api/reviews/place/")) {
        items = items.filter((r) => r.placeId === Number(path.split("/").at(-1)));
      }
      if (path.endsWith("/community")) {
        items = items.filter((review) =>
          (!url.searchParams.has("withPhotos") || review.images.length > 0) &&
          (!url.searchParams.has("fiveStars") || review.rating === 5),
        ).map((review) => ({ ...review, placeSlug: "quan-1" }));
      }
      data = {
        items,
        totalCount: items.length,
        pageIndex: 1,
        pageSize: 5,
        totalPages: items.length ? 1 : 0,
      };
    } else if (path === "/api/places") {
      const search = (url.searchParams.get("Search") || "").toLowerCase();
      const areaIds = url.searchParams.getAll("AreaIds").map(Number);
      const categoryIds = url.searchParams.getAll("CategoryIds").map(Number);
      const minRating = Number(url.searchParams.get("MinRating") || 0);
      const list = places.filter((p) =>
        p.name.toLowerCase().includes(search)
        && (!areaIds.length || areaIds.includes(p.areaId))
        && (!categoryIds.length || categoryIds.includes(p.categoryId)),
      ).filter((p) =>
        p.averageRating >= minRating
        && (!url.searchParams.has("HasKnownPrice") || p.priceMax > 0)
        && (!url.searchParams.has("HasReviews") || p.reviewCount > 0),
      );
      const pageIndex = Number(url.searchParams.get("PageIndex") || 1);
      const pageSize = Number(url.searchParams.get("PageSize") || 6);
      data = {
        items: list.slice((pageIndex - 1) * pageSize, pageIndex * pageSize),
        totalCount: list.length,
        pageIndex,
        pageSize,
        totalPages: Math.ceil(list.length / pageSize),
      };
    } else
      return route.fulfill({
        status: 404,
        body: JSON.stringify({
          success: false,
          message: "No test fixture for route",
        }),
      });
    return ok(data);
  });
  return {
    reactionStore,
    writes,
    places,
    fail: () => {
      failed = true;
    },
    hide: () => {
      hidden = true;
    },
    saved,
  };
}

test("community links to the exact review and shares its reactions and reports", async ({ page }) => {
  const { places, writes } = await fixtures(page);
  const timestamp = "2026-11-18T00:00:00Z";
  const review = {
    id: 69,
    placeId: 1,
    placeName: places[0].name,
    placeSlug: places[0].slug,
    isSample: true,
    author: { id: 20, displayName: "Người viết bài mẫu" },
    content: "Bài đánh giá nằm ở trang thứ hai của quán.",
    rating: 5,
    status: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
    images: [],
  };
  const result = (data) => ({ json: { success: true, message: "", data } });
  const reviewPage = (items, pageIndex) => ({ items, pageIndex, pageSize: 5, totalPages: 2, totalCount: 6 });
  await page.route("**/api/reviews/community?*", (route) => route.fulfill(result({
    items: [review], pageIndex: 1, pageSize: 8, totalPages: 1, totalCount: 1,
  })));
  await page.route("**/api/places/slug/quan-1", (route) => route.fulfill(result({
    ...places[0], isDemo: true, reviewCount: 6, menuItems: [],
  })));
  await page.route("**/api/reviews/place/1?*", (route) => {
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill(result(query.get("reviewId") === "69"
      ? reviewPage([review], 2)
      : reviewPage([{ ...review, id: 70, content: "Một bài đánh giá khác." }], 1)));
  });

  await page.goto("/cong-dong?loc=five");
  const card = page.locator("#community-feed #danh-gia-69");
  await expect(card.getByRole("link", { name: "Đăng nhập để báo cáo" })).toBeVisible();
  await card.getByRole("link", { name: "Đăng nhập để thả cảm xúc" }).click();
  await expect(page).toHaveURL(/\/dang-nhap\?next=/);
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/cong-dong\?loc=five$/);
  await card.getByRole("button", { name: "Thả cảm xúc", exact: true }).click();
  await card.getByRole("button", { name: "Yêu thích", exact: true }).click();
  await expect(card.getByRole("status")).toContainText("1 cảm xúc. Yêu thích 1.");
  await card.getByRole("button", { name: "Báo cáo", exact: true }).click();
  await page.getByRole("dialog", { name: "Báo cáo đánh giá" }).getByRole("button", { name: "Gửi báo cáo" }).click();
  await expect(page.getByText("Đã gửi báo cáo đến quản trị viên.")).toBeVisible();
  expect(writes).toContainEqual({ path: "/api/reviews/69/report", method: "POST", body: { reviewId: 69, reason: 0, description: "" } });
  await expect(page).toHaveURL(/\/cong-dong\?loc=five$/);

  await card.getByRole("link", { name: review.content }).click();
  await expect(page).toHaveURL(/\/quan\/quan-1#danh-gia-69$/);
  const destination = page.locator("#reviews #danh-gia-69");
  await expect(destination).toBeFocused();
  await expect(destination).toBeInViewport();
  await expect(destination.getByRole("status")).toContainText("1 cảm xúc. Yêu thích 1.");
  await expect(destination.getByRole("button", { name: "Báo cáo", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Trang 2", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Quay lại cộng đồng" }).click();
  await expect(page).toHaveURL(/\/cong-dong\?loc=five$/);

  await page.goto("/quan/quan-1#danh-gia-69");
  await expect(destination).toBeVisible();
  await expect(destination).toBeInViewport();
});

test("place reviews show published reviews and an honest empty state", async ({ page }) => {
  const { writes } = await fixtures(page);
  await page.goto("/quan/quan-1");
  const reviews = page.getByRole("region", { name: "Đánh giá quán" });
  await expect(reviews.locator("article.review-card")).toHaveCount(1);

  await page.goto("/quan/quan-4");
  await expect(reviews.getByText(/Quán chưa có bài đánh giá/)).toBeVisible();
  await expect(reviews.locator("article.review-card")).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test("unavailable menu archive keeps the price note and valid sources", async ({ page }) => {
  const { places } = await fixtures(page);
  const archive = "https://www.foodbevg.com/archive";
  const publicSource = "https://www.foody.vn/b4";
  await page.route("**/api/places/slug/quan-1*", route => route.fulfill({
    json: { success: true, data: {
      ...places[0],
      status: 1,
      priceMin: 25000,
      priceMax: 25000,
      priceRangeFromMenu: true,
      priceRangeSourceUrl: archive,
      priceRangeNote: "Giá thực đơn tháng 9/2022.",
      menuItems: [
        { id: 1, name: "Bún bò", price: 25000, priceSourceUrl: archive },
        { id: 2, name: "Bún riêu", price: 25000, priceSourceUrl: archive, menuSourceUrl: publicSource },
        { id: 3, name: "Bún giò", price: 25000, priceSourceUrl: publicSource, note: "Giá theo bảng giá cũ." },
      ],
    } },
  }));
  await page.goto("/quan/quan-1");
  await expect(page.getByText("Giá thực đơn tháng 9/2022.")).toBeVisible();
  await expect(page.getByText(/Trang lưu trữ hiện không mở được/)).toBeVisible();
  await expect(page.locator(".menu-item")).toHaveCount(3);
  await expect(page.locator('a[href*="foodbevg.com"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Nguồn món của Bún riêu" })).toHaveAttribute("href", publicSource);
  await expect(page.getByRole("link", { name: "Nguồn giá món của Bún giò" })).toHaveAttribute("href", publicSource);
  await expect(page.getByText("Giá theo bảng giá cũ.")).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: "Mở sổ tay", exact: true }).click();
  const bookMenu = page.locator(".featured-book-menu");
  await expect(bookMenu.getByText("Bún giò")).toBeVisible();
  await expect(bookMenu.getByText("Giá theo bảng giá cũ.")).toHaveCount(0);
});

test("account review composer keeps a draft on failure and posts it to the chosen place", async ({ page }) => {
  const { places, writes } = await fixtures(page);
  places[13].isDemo = true;
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/tai-khoan");
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.getByRole("link", { name: "Viết đánh giá quán" }).click();
  const composer = page.getByRole("region", { name: "Viết đánh giá quán" });
  const picker = composer.getByRole("combobox", { name: "Quán bạn muốn đánh giá" });
  const list = composer.getByRole("listbox");
  await picker.press("ArrowDown");
  await expect(list.getByRole("option")).toHaveCount(14);
  await expect(list.getByRole("option", { name: /Góc ngon kiểm thử 14/ })).toHaveCount(0);
  await picker.press("Escape");
  await expect(list).toHaveCount(0);
  await picker.click();
  await list.getByRole("option", { name: /Góc ngon kiểm thử 7/ }).click();

  const content = composer.getByLabel("Kể một chút về bữa ăn của bạn");
  const comment = "Mình thử món này sau giờ học và thấy vừa miệng.";
  await content.fill(comment);
  const rating = composer.getByRole("radio", { name: "4 sao", exact: true });
  await rating.focus();
  await rating.press("Space");

  page.once("dialog", (dialog) => dialog.dismiss());
  await picker.click();
  await list.getByRole("option", { name: /Góc ngon kiểm thử 8/ }).click();
  await expect(picker).toContainText("Góc ngon kiểm thử 7");
  await expect(content).toHaveValue(comment);

  const submit = composer.getByRole("button", { name: "Đăng đánh giá", exact: true });
  await page.route("**/api/reviews/place/7", (route) => route.fulfill({ status: 503 }));
  await submit.click();
  await expect(composer.getByRole("alert")).toBeVisible();
  await expect(content).toHaveValue(comment);
  await expect(rating).toBeChecked();
  await page.unroute("**/api/reviews/place/7");
  await submit.click();

  await expect(picker).toHaveText("Chọn quán");
  const posted = page.locator(".account-content .review-card");
  await expect(posted).toContainText(comment);
  await expect(posted).toContainText("Góc ngon kiểm thử 7");
  expect(writes.find((write) => write.path === "/api/reviews/place/7")).toMatchObject({
    method: "POST",
    body: { content: comment, rating: 4, imageUrls: [] },
  });
});

test("search, empty results, real pagination, filters and Back preserve URL state", async ({
  page,
}) => {
  await fixtures(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Xem tất cả quán" }).click();
  const results = page.locator("#places-results");
  await expect(
    page.getByRole("navigation", { name: "Phân trang" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Trang 2", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(
    page.getByRole("heading", { name: "Góc ngon kiểm thử 7" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Góc ngon kiểm thử 7", exact: true })
    .click();
  await page.getByRole("link", { name: "Quay lại danh sách", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Trang chủ" }).click();
  await page.getByRole("link", { name: "Cơm tấm", exact: true }).click();
  await expect(page).toHaveURL(/\/dia-diem\?q=.+#places-results$/);
  await expect(
    results.getByRole("heading", { name: "Cơm Tấm Cây Bàng" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Phân trang" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Bộ lọc", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Khu vực", exact: true }).click();
  await dialog.getByRole("option", { name: "KTX Khu B", exact: true }).click();
  const price = dialog.getByRole("combobox", { name: "Mức giá", exact: true });
  await price.click();
  await dialog.getByRole("option", { name: "Đến 30.000đ", exact: true }).click();
  await expect(price).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/budget=under30/);
  await page.goto("/?q=zzzz");
  await expect(
    page.getByRole("heading", { name: "Chưa tìm thấy quán hợp ý" }),
  ).toBeVisible();
  await expect(results.getByRole("button", { name: "Trang sau" })).toHaveCount(0);
});
test("place filters select multiple groups, survive refresh and remove one choice", async ({ page }) => {
  const { places } = await fixtures(page);
  places[1].areaId = 3;
  places[1].categoryId = 5;
  places[2].categoryId = 7;
  await page.goto("/dia-diem?page=2");
  await page.locator(".filter-trigger").click();
  const dialog = page.getByRole("dialog");
  const area = dialog.getByRole("combobox", { name: "Khu vực", exact: true });
  const category = dialog.getByRole("combobox", { name: "Danh mục món", exact: true });
  await expect(dialog.getByRole("combobox")).toHaveCount(4);
  await area.focus();
  await area.press("ArrowDown");
  await area.press("Space");
  await area.press("End");
  await area.press("Enter");
  await expect(area).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByRole("listbox", { name: "Khu vực" })).toHaveAttribute("aria-multiselectable", "true");
  await expect(dialog.getByRole("option", { selected: true })).toHaveCount(2);
  await category.click();
  await expect(area).toHaveAttribute("aria-expanded", "false");
  await dialog.getByRole("option", { name: "Cơm Trưa / Cơm Tấm", exact: true }).click();
  await dialog.getByRole("option", { name: "Món chay", exact: true }).click();
  await expect(category).toContainText("Đã chọn 2 mục");
  await category.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/page=2/);
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/area=2&area=3&category=1&category=5/);
  await expect(page.getByRole("heading", { name: "Góc ngon kiểm thử 2", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Góc ngon kiểm thử 3", exact: true })).toHaveCount(0);
  await page.reload();
  await page.locator(".filter-trigger").click();
  await expect(area).toContainText("Đã chọn 2 mục");
  await expect(category).toContainText("Đã chọn 2 mục");
  await category.click();
  await dialog.getByRole("option", { name: "Món chay", exact: true }).click();
  await expect(category).toContainText("Đã chọn 1 mục");
  await dialog.getByRole("button", { name: "Đóng hộp thoại" }).click();
  await page.getByRole("button", { name: "Bỏ bộ lọc Món chay" }).click();
  await expect(page.getByRole("heading", { name: "Góc ngon kiểm thử 2", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bỏ bộ lọc KTX Khu A" })).toBeVisible();
});
test("login errors, favorites, profile, write/edit/delete review and report", async ({
  page,
}) => {
  const state = await fixtures(page);
  await page.goto("/dang-nhap");
  await page.getByLabel("Email", { exact: true }).fill("test@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("không chính xác");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  const restaurantCard = page.locator(".restaurant-card").filter({ hasText: "Cơm Tấm Cây Bàng" });
  await expect(
    restaurantCard.getByRole("heading", { name: "Cơm Tấm Cây Bàng" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Lưu Cơm Tấm Cây Bàng", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Bỏ lưu Cơm Tấm Cây Bàng", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .locator(".restaurant-card")
    .getByRole("link", { name: "Cơm Tấm Cây Bàng", exact: true })
    .click();
  const composer = page.locator(".place-review-composer");
  const comment = composer.getByLabel("Kể một chút về bữa ăn của bạn");
  await expect(comment).toBeVisible();
  await expect(page.getByRole("button", { name: "Chia sẻ trải nghiệm" })).toHaveCount(0);
  expect(await composer.evaluate((node) => node.nextElementSibling?.classList.contains("review-list"))).toBe(true);
  const fourStars = composer.getByRole("radio", { name: "4 sao", exact: true });
  await fourStars.focus();
  await fourStars.press("Space");
  await comment.fill("Review tạo trong kiểm thử tự động.");
  await composer.locator('.image-uploader input[type="file"]').setInputFiles({
    name: "review.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6aG8AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const send = composer.getByRole("button", { name: "Đăng đánh giá", exact: true });
  await page.route("**/api/reviews/place/1", route => route.fulfill({ status: 503 }));
  await send.click();
  await expect(composer.getByRole("alert")).toBeVisible();
  await expect(comment).toHaveValue("Review tạo trong kiểm thử tự động.");
  await page.unroute("**/api/reviews/place/1");
  await send.click();
  await expect(
    page.getByText("Review tạo trong kiểm thử tự động.", { exact: true }),
  ).toBeVisible();
  await expect(comment).toHaveValue("");
  expect(
    state.writes.find((w) => w.path === "/api/reviews/place/1")?.body,
  ).toMatchObject({
    rating: 4,
    content: "Review tạo trong kiểm thử tự động.",
    imageUrls: ["/uploads/test-image.webp"],
  });
  expect(
    state.writes.some(
      (write) => write.path === "/api/upload" && write.body === "multipart",
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Chỉnh sửa", exact: true }).click();
  await page.getByRole("dialog")
    .getByLabel("Kể một chút về bữa ăn của bạn")
    .fill("Review đã chỉnh sửa trong kiểm thử.");
  await page.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(
    page.getByText("Review đã chỉnh sửa trong kiểm thử.", { exact: true }),
  ).toBeVisible();
  await page.locator("#reviews article").filter({ hasText: "Người đánh giá" })
    .getByRole("button", { name: "Báo cáo", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Lý do báo cáo", exact: true })
    .click();
  await page.getByRole("option", { name: "Thông tin sai lệch", exact: true }).click();
  await page.getByRole("button", { name: "Gửi báo cáo", exact: true }).click();
  expect(state.writes.some((w) => w.path === "/api/reviews/9/report")).toBe(
    true,
  );
  await page.getByRole("button", { name: "Xóa", exact: true }).click();
  await page.getByRole("button", { name: "Xóa đánh giá", exact: true }).click();
  await expect(
    page.getByText("Review đã chỉnh sửa trong kiểm thử.", { exact: true }),
  ).toHaveCount(0);
  const accountTrigger = page.getByRole("button", { name: "Tài khoản của Bạn Kiểm Thử" });
  const accountMenu = page.getByRole("navigation", { name: "Menu tài khoản" });
  await expect(accountTrigger).toHaveText("");
  await accountTrigger.focus();
  await accountTrigger.press("Enter");
  await expect(accountMenu.getByText("Bạn Kiểm Thử", { exact: true })).toBeVisible();
  await expect(accountMenu.getByRole("link")).toHaveCount(1);
  await expect(accountMenu.getByRole("link", { name: "Trang cá nhân", exact: true })).toBeVisible();
  await expect(accountMenu.getByRole("button", { name: "Đăng xuất", exact: true })).toBeVisible();
  await expect(accountMenu.getByRole("button", { name: "Đăng tin" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(accountMenu).toHaveCount(0);
  await expect(accountTrigger).toBeFocused();
  await page.setViewportSize({ width: 320, height: 780 });
  await accountTrigger.click();
  const fitsScreen = await accountMenu.evaluate((node) => {
    const bounds = node.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= window.innerWidth;
  });
  expect(fitsScreen).toBe(true);
  await accountMenu.getByRole("link", { name: "Trang cá nhân", exact: true }).click();
  await expect(accountMenu).toHaveCount(0);
  await expect(page).toHaveURL(/\/tai-khoan$/);
  const profileNav = page.getByRole("navigation", { name: "Các mục trang cá nhân" });
  await expect(profileNav.getByRole("link")).toHaveText([
    "Hồ sơ của tôi", "Quán đã lưu", "Đánh giá của tôi", "Báo cáo của tôi",
  ]);
  for (const [label, path] of [
    ["Đánh giá của tôi", "/tai-khoan/danh-gia"],
    ["Báo cáo của tôi", "/tai-khoan/bao-cao"],
    ["Hồ sơ của tôi", "/tai-khoan"],
  ]) {
    const link = profileNav.getByRole("link", { name: label, exact: true });
    await link.click();
    await expect(page).toHaveURL(new URL(path, page.url()).href);
    await expect(link).toHaveAttribute("aria-current", "page");
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Tên hiển thị", { exact: true }).fill("Tên Mới");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(
    page.getByRole("heading", { name: "Chào Tên Mới." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Quán đã lưu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Cơm Tấm Cây Bàng" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Tên Mới/ }).click();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/dang-nhap/);
});
test("profile saves a mascot avatar and restores it on sign-in", async ({ page }) => {
  await fixtures(page);
  await page.goto("/tai-khoan");
  async function signIn() {
    await page.getByLabel("Email", { exact: true }).fill("test@example.com");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  }
  await signIn();

  const mit = page.getByRole("radio", { name: "Mít", exact: true });
  const bap = page.getByRole("radio", { name: "Bắp", exact: true });
  const preview = page.locator(".profile-avatar img");
  const header = page.locator(".account-avatar img").first();
  const save = page.getByRole("button", { name: "Lưu hồ sơ" });
  await mit.check();
  await expect(preview).toHaveAttribute("src", "/images/participation/mit.jpg");
  await save.click();
  await expect(header).toHaveAttribute("src", "/images/participation/mit.jpg");

  await bap.check();
  await expect(preview).toHaveAttribute("src", "/images/participation/bap.jpg");
  await save.click();
  await expect(header).toHaveAttribute("src", "/images/participation/bap.jpg");
  await expect.poll(() => header.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  await header.click();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await signIn();
  await expect(header).toHaveAttribute("src", "/images/participation/bap.jpg");
  await page.goto("/tai-khoan");
  await expect(bap).toBeChecked();
});

test("card hover keeps text flat and reveals text-link decoration only on interaction", async ({
  page,
}) => {
  await fixtures(page);
  await page.route("https://images.unsplash.com/photo-1555939594-58d7cb561ad1?**",
    route => route.fulfill({ path: "public/images/catalog-demo/rice.jpg" }));
  await page.goto("/");
  const card = page.locator(".restaurant-card").first();
  await expect(card).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  const box = (await card.boundingBox());
  const contentBox = await card.locator(".card-body").boundingBox();
  const cover = card.locator(".card-image-link > img");
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.25);
  await expect(cover).not.toHaveCSS("transform", "none");
  await expect.poll(() => card.evaluate(el => parseFloat(el.style.getPropertyValue("--tilt-y")))).toBeGreaterThan(0);
  await expect(card).toHaveCSS("transform", "none");
  await expect(card.locator(".card-body")).toHaveCSS("transform", "none");
  expect(await card.locator(".card-body").boundingBox()).toEqual(contentBox);
  const title = card.locator("h3 a");
  await expect(title).toHaveCSS("text-decoration-line", "none");
  await title.hover();
  await expect(title).toHaveCSS("text-decoration-line", "underline");
  await page.mouse.move(0, 0);
  await expect(title).toHaveCSS("text-decoration-line", "none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await cover.hover();
  await expect(cover).toHaveCSS("transform", "none");
  await expect
    .poll(() => card.evaluate((el) => getComputedStyle(el).transform))
    .toBe("none");
  expect(await card.getAttribute("data-tilting")).toBeNull();
  await page.goto("/dia-diem");
  await expect(page.getByRole("heading", { level: 1, name: "Địa điểm", exact: true })).toBeVisible();
  await page.locator(".filter-trigger").click();
  const select = page.getByRole("dialog").getByRole("combobox").first();
  const centers = await select.evaluate(el => {
    const text = el.querySelector(".select-value").getBoundingClientRect();
    const arrow = el.querySelector(".dropdown-arrow").getBoundingClientRect();
    return Math.abs(text.y + text.height / 2 - arrow.y - arrow.height / 2);
  });
  expect(centers).toBeLessThan(1);
});
test("home illustration stays in place and any animation plays only once", async ({ page, browser }) => {
  await fixtures(page);
  await page.goto("/");
  const story = page.locator(".food-story");
  const plate = story.locator(".food-story-plate");
  const bowl = story.locator(".food-story-dish");
  const chat = story.locator(".food-story-bubble");
  await expect(story).toBeVisible();
  const box = (await story.boundingBox());
  const inlineOffset = (element) =>
    element.evaluate(el => parseFloat(getComputedStyle(el).translate) || 0);

  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height / 2);
  await expect(story).not.toHaveAttribute("data-tilting", "true");
  expect(await inlineOffset(plate)).toBe(0);
  expect(await inlineOffset(bowl)).toBe(0);
  await expect(chat).toHaveCount(2);
  const outsideBowl = (scene) => scene.locator(".food-story-bubble").evaluateAll((bubbles) => {
    const bowl = bubbles[0].parentElement.querySelector(".food-story-dish").getBoundingClientRect();
    const [first, second] = bubbles.map((bubble) => bubble.getBoundingClientRect());
    return first.bottom < bowl.top && second.top > bowl.bottom;
  });
  expect(await outsideBowl(story)).toBe(true);
  await expect(story.getByRole("button")).toHaveCount(0);
  await expect(story.locator(".food-story-dish img")).toHaveCSS("animation-iteration-count", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => inlineOffset(bowl)).toBe(0);
  await expect(story.locator(".food-story-dish img")).toHaveCSS("animation-name", "none");

  const mobile = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 850 } });
  try {
    const mobilePage = await mobile.newPage();
    await mobilePage.goto(page.url());
    const mobileStory = mobilePage.locator(".food-story");
    expect(await outsideBowl(mobileStory)).toBe(true);
    await expect(mobileStory.locator(".food-story-dish img")).toHaveCSS("animation-name", "none");
    await expect(mobileStory.locator(".food-story-steam path").first()).toHaveCSS("animation-name", "food-story-steam-rise");
    await mobileStory.locator(".food-story-dish").tap();
    await expect(mobileStory).not.toHaveAttribute("data-tilting", "true");
  } finally {
    await mobile.close();
  }
});
test("home highlights link to the full list with filters beside the heading", async ({ page }) => {
  await fixtures(page);
  await page.goto("/");
  await expect(page.getByText("Thèm gì hôm nay?")).toBeVisible();
  const highlights = page.getByRole("region", { name: "Các quán nổi bật" });
  await expect(highlights.locator(".restaurant-card")).toHaveCount(6);
  await expect(highlights.getByRole("navigation", { name: "Phân trang" })).toHaveCount(0);
  await expect(highlights.getByRole("button", { name: "Bộ lọc" })).toHaveCount(0);

  await highlights.getByRole("link", { name: "Xem tất cả quán" }).click();
  await expect(page.getByRole("heading", { name: "Địa điểm", exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText("Thèm gì hôm nay?")).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.locator(".participation-hero")).toHaveCSS("background-color", "rgb(18, 56, 45)");
  await expect(page.getByRole("group", { name: "Lọc nhanh theo khu vực" })).toHaveCount(0);
  const filterButton = page.locator(".places-heading").getByRole("button", { name: "Bộ lọc" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(filterButton).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/lien-he");
  await expect(page.getByRole("heading", { name: "Liên hệ", exact: true })).toBeVisible();
  await expect(page.locator(".participation-hero")).toHaveCSS("background-color", "rgb(18, 56, 45)");
});
test("responsive pages fit 390px, 768px and 1440px and keep mobile navigation usable", async ({
  page,
}) => {
  test.setTimeout(60000);
  await fixtures(page);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(page.locator(".restaurant-card").first()).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.locator("img").evaluateAll(async (images) => {
      await Promise.all(
        images.map((image) => {
          if (!(image instanceof HTMLImageElement)) return;
          image.loading = "eager";
          return image.decode().catch(() => {});
        }),
      );
    });
    await page.screenshot({
      path: `test-results/home-${width}.png`,
      fullPage: true,
    });
    await page.goto("/quan/quan-1");
    await expect(
      page.getByRole("heading", { name: "Cơm Tấm Cây Bàng", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/detail-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Mở menu" }).click();
  await page
    .getByRole("navigation", { name: "Điều hướng trên điện thoại" })
    .getByRole("link", { name: "Cộng đồng" })
    .click();
  await expect(page.getByRole("heading", { name: "Đánh giá từ cộng đồng" })).toBeVisible();
  await expect(page.locator(".review-card").first()).toBeVisible();
  await expect(page.locator('.review-card a[href="/quan/quan-1#danh-gia-9"]').first()).toBeVisible();
  await expect(page.locator("#community-feed .automatic-review-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Có ảnh" }).click();
  await expect(page).toHaveURL(/loc=photos/);
  await expect(page.getByRole("button", { name: "Có ảnh" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
test("API failures are honest and hidden places are not rendered publicly", async ({
  page,
}) => {
  const state = await fixtures(page);
  state.fail();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Chưa tải được dữ liệu" }),
  ).toBeVisible();
  await expect(page.locator(".restaurant-card")).toHaveCount(0);
});
test("hidden places stay hidden and contact confirms only a successful submission", async ({
  page,
}) => {
  const state = await fixtures(page);
  state.hide();
  await page.goto("/quan/quan-1");
  await expect(
    page.getByRole("heading", { name: "Quán chưa được công khai" }),
  ).toBeVisible();
  await expect(
    page.locator(".place-review-composer"),
  ).toHaveCount(0);
  await page.goto("/lien-he");
  expect(state.writes).toHaveLength(0);
  const topic = page.getByRole("combobox", { name: "Chủ đề", exact: true });
  await expect(topic).toHaveAttribute("aria-required", "true");
  await expect(page.locator(".contact-required")).toHaveCount(2);
  await expect(page.getByText("Không bắt buộc", { exact: true })).toHaveCount(0);
  await expect(page.locator(".contact-required").first()).toHaveCSS("color", "rgb(174, 43, 32)");
  await topic.click();
  await page.getByRole("option", { name: "Báo sai thông tin quán", exact: true }).click();
  const message = "Giờ mở cửa của quán cần cập nhật.";
  await page.getByLabel("Nội dung").fill(message);
  await expect(page.getByLabel("Nội dung")).toHaveCSS("border-top-color", "rgb(114, 156, 97)");
  await page.route("**/api/contact", route => route.fulfill({ status: 503 }));
  await page.getByRole("button", { name: "Gửi góp ý" }).click();
  await expect(page.getByRole("alert")).toContainText("Máy chủ chưa xử lý");
  await expect(page.getByLabel("Nội dung")).toHaveValue(message);
  await expect(topic).toContainText("Báo sai thông tin quán");
  await page.unroute("**/api/contact");
  await page.getByRole("button", { name: "Gửi góp ý" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Mã tiếp nhận #42" })).toBeVisible();
  await expect(topic).toContainText("Đề xuất quán mới");
  expect(state.writes).toEqual([{ path: "/api/contact", method: "POST", body: { topic: "correction", message } }]);
});
