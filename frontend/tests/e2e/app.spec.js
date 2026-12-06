import { test, expect } from "@playwright/test";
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
  await page.route("**/api/reviews/place/*?*", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, data: {
    items: [{ id: 501, placeId: 1, status: 1, rating: 5, content, author: { id: 77, displayName: "Review author" }, createdAt: "2026-11-18T00:00:00Z", images: [
      { id: 1, imageUrl: "/uploads/featured-1.png", altText: "First meal photo" },
      { id: 2, imageUrl: "/uploads/featured-2.png", altText: "Second meal photo" },
    ] }], totalCount: 1, pageIndex: 1, totalPages: 1,
  } }) }));
  await page.route("**/uploads/featured-*.png", route => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="orange"/></svg>' }));
  await page.goto("/");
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
  await expect(page.locator(".places-heading").getByRole("button", { name: "Bộ lọc" })).toBeVisible();
});

test("community criterion lists places and accepts legacy links", async ({ page }) => {
  const { places } = await fixtures(page);
  places.slice(1).forEach((place) => { place.reviewCount = 0; place.averageRating = 0; });

  await page.goto("/dia-diem?sort=community_reviews");
  const result = page.locator("#places-results");
  const exampleOnly = result.locator(".restaurant-card").filter({
    has: page.getByRole("heading", { name: "Góc ngon kiểm thử 2", exact: true }),
  });
  await expect(exampleOnly.locator(".card-rating")).toHaveText(/0 đánh giá/);
  await result.getByRole("button", { name: "Trang 2", exact: true }).click();
  await expect(result.getByRole("heading", { name: "Góc ngon kiểm thử 7", exact: true })).toBeVisible();

  await page.locator(".filter-trigger").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Tiêu chí quán", exact: true }).click();
  await expect(dialog.getByRole("option", { name: "Có đánh giá cộng đồng", exact: true, selected: true })).toBeVisible();
  await expect(dialog.getByRole("option")).toHaveCount(5);
  await dialog.getByRole("button", { name: "Áp dụng bộ lọc" }).click();
  await expect(page).toHaveURL(/sort=popular$/);
  await expect(result.locator(".restaurant-card")).toHaveCount(6);
  await expect(result.getByRole("heading", { name: "Cơm Tấm Cây Bàng" })).toBeVisible();
  await expect(result.getByRole("navigation", { name: "Phân trang" })).toBeVisible();
});

test("home featured book shows published high ratings and hides pending or low ratings", async ({ page }) => {
  await fixtures(page);
  const reviewFields = {
    placeId: 1,
    placeName: "Cơm Tấm Cây Bàng",
    author: { id: 99, displayName: "Featured author" },
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
    images: [],
  };
  await page.route("**/api/reviews/place/1?*", route => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ success: true, data: {
      items: [
        { ...reviewFields, id: 101, status: 0, rating: 5, content: "Pending review must stay hidden" },
        { ...reviewFields, id: 102, status: 1, rating: 3, content: "Low rating must stay hidden" },
        { ...reviewFields, id: 103, status: 1, rating: 4, content: "Published featured experience" },
      ], totalCount: 3, pageIndex: 1, totalPages: 1,
    } }),
  }));
  await page.goto("/");
  const book = page.locator(".hp-book-section");
  await expect(book.getByText("Published featured experience")).toBeVisible();
  await expect(book.locator(".hp-book-bars button")).toHaveCount(1);
  await expect(book.getByText("Đánh giá tự động · Hư cấu")).toHaveCount(0);
  await expect(book.getByText("Pending review must stay hidden")).toHaveCount(0);
  await expect(book.getByText("Low rating must stay hidden")).toHaveCount(0);
  await book.locator(".hp-book-cta").click();
  await expect(page).toHaveURL(/\/quan\/quan-1$/);
});

test("home featured book hides when community reviews fail or are empty", async ({ page }) => {
  await fixtures(page);
  await page.route("**/api/reviews/place/*?*", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.goto("/");
  await expect(page.locator(".hp-hero")).toBeVisible();
  await expect(page.locator(".hp-book-section")).toHaveCount(0);
  await expect(page.getByText("Đánh giá tự động · Hư cấu")).toHaveCount(0);
  await page.unroute("**/api/reviews/place/*?*");
  await page.route("**/api/reviews/place/*?*", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ success: true, data: { items: [], totalCount: 0, pageIndex: 1, totalPages: 0 } }) }));
  await page.reload();
  await expect(page.locator(".hp-hero")).toBeVisible();
  await expect(page.locator(".hp-book-section")).toHaveCount(0);
});

test("shared dropdown supports keyboard, selected rows and dismissal", async ({ page }) => {
  await fixtures(page);
  await page.goto("/");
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
        recentReviews: reviews,
      };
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

test("place reviews show only user reviews", async ({ page }) => {
  const { writes } = await fixtures(page);
  await page.goto("/quan/quan-1");
  const reviews = page.getByRole("region", { name: "Đánh giá quán" });
  await expect(reviews.locator(".automatic-review-card")).toHaveCount(0);
  await expect(reviews.getByText("Đánh giá tự động · Hư cấu")).toHaveCount(0);
  await expect(reviews.locator("article.review-card")).toHaveCount(1);
  expect(writes).toHaveLength(0);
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
  const picker = composer.getByLabel("Quán bạn muốn đánh giá");
  await expect(picker.locator("option")).toHaveCount(14);
  await expect(picker.locator('option[value="14"]')).toHaveCount(0);
  await picker.selectOption("7");

  const content = composer.getByLabel("Kể một chút về bữa ăn của bạn");
  const comment = "Mình thử món này sau giờ học và thấy vừa miệng.";
  await content.fill(comment);
  const rating = composer.getByRole("radio", { name: "4 sao", exact: true });
  await rating.focus();
  await rating.press("Space");

  page.once("dialog", (dialog) => dialog.dismiss());
  await picker.selectOption("8");
  await expect(picker).toHaveValue("7");
  await expect(content).toHaveValue(comment);

  const submit = composer.getByRole("button", { name: "Đăng đánh giá", exact: true });
  await page.route("**/api/reviews/place/7", (route) => route.fulfill({ status: 503 }));
  await submit.click();
  await expect(composer.getByRole("alert")).toBeVisible();
  await expect(content).toHaveValue(comment);
  await expect(rating).toBeChecked();
  await page.unroute("**/api/reviews/place/7");
  await submit.click();

  await expect(picker).toHaveValue("");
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
  await page.getByRole("button", { name: "Cơm tấm", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Cơm Tấm Cây Bàng" }),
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
  await expect(page.getByRole("button", { name: "Trang sau" })).toHaveCount(0);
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
  await expect(
    page.getByRole("heading", { name: "Cơm Tấm Cây Bàng" }),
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
test("card hover keeps text flat and reveals text-link decoration only on interaction", async ({
  page,
}) => {
  await fixtures(page);
  await page.route("https://images.unsplash.com/photo-1555939594-58d7cb561ad1?**",
    route => route.fulfill({ path: "public/images/catalog-demo/rice.jpg" }));
  await page.goto("/");
  const card = page.locator(".restaurant-card").first();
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
  const chat = story.locator(".food-story-bubbles");
  const box = (await story.boundingBox());
  const inlineOffset = (element) =>
    element.evaluate(el => parseFloat(getComputedStyle(el).translate) || 0);

  await page.mouse.move(box.x + box.width * 0.82, box.y + box.height / 2);
  await expect(story).not.toHaveAttribute("data-tilting", "true");
  expect(await inlineOffset(plate)).toBe(0);
  expect(await inlineOffset(bowl)).toBe(0);
  expect(await inlineOffset(chat)).toBe(0);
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
    await expect(mobileStory.locator(".food-story-dish img")).toHaveCSS("animation-name", "none");
    await expect(mobileStory.locator(".food-story-steam path").first()).toHaveCSS("animation-name", "food-story-steam-rise");
    await mobileStory.locator(".food-story-dish").tap();
    await expect(mobileStory).not.toHaveAttribute("data-tilting", "true");
  } finally {
    await mobile.close();
  }
});
test("quick suggestions stay on home and the Places and Contact banners use the dark theme", async ({ page }) => {
  await fixtures(page);
  await page.goto("/");
  await expect(page.getByText("Thèm gì hôm nay?")).toBeVisible();

  await page.goto("/dia-diem");
  await expect(page.getByText("Thèm gì hôm nay?")).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await expect(page.locator(".participation-hero")).toHaveCSS("background-color", "rgb(18, 56, 45)");

  await page.goto("/lien-he");
  await expect(page.getByRole("heading", { name: "Liên hệ", exact: true })).toBeVisible();
  await expect(page.locator(".participation-hero")).toHaveCSS("background-color", "rgb(18, 56, 45)");
});
test("responsive pages fit 390px, 768px and 1440px and keep mobile navigation usable", async ({
  page,
}) => {
  await fixtures(page);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(page.locator(".hp-place").first()).toBeVisible();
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
  await expect(page.locator('.review-card a[href="/quan/quan-1"]').first()).toBeVisible();
  await expect(page.locator("#community-feed .automatic-review-card")).toHaveCount(0);
  await page.getByRole("button", { name: "5 sao", exact: true }).click();
  await expect(page.locator("#community-feed .review-rating").first()).toHaveText("5/5");
  await page.getByRole("button", { name: "Có ảnh" }).click();
  await expect(page).toHaveURL(/loc=photos/);
  await expect(page.getByRole("button", { name: "Có ảnh" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#community-feed .review-card")).toHaveCount(0);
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
