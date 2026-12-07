import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  within,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { readFilters, placeQuery, updateSortOrders } from "../src/features/places/usePlaceFilters";
import { googleMapsAction, placeMapEmbed } from "../src/features/places/placeSources";
import { pageWindow, Pagination } from "../src/shared/ui/Pagination";
import { useResource } from "../src/shared/hooks/useResource";
import { ApiError, getAccessToken, query, request, setAccessToken } from "../src/shared/api/http";
import { reviewsApi } from "../src/features/reviews/reviewsApi";
import { uploadApi } from "../src/shared/api/uploadApi";
import { validateImage, safeExternalUrl, safeReturnTo } from "../src/shared/format";
import { ExplorePage } from "../src/pages/ExplorePage";
import { PlaceDetailPage } from "../src/pages/PlaceDetailPage";
import { AccountPage } from "../src/pages/AccountPage";
import { ToastProvider } from "../src/shared/ui/ToastContext";
import { AuthProvider, useAuth } from "../src/features/account/AuthContext";
import { FavoritesProvider } from "../src/features/account/FavoritesContext";
import { Modal } from "../src/shared/ui/Modal";
import { FoodAssistant } from "../src/features/assistant/FoodAssistant";
const response = (data, status = 200) =>
  new Response(
    JSON.stringify({
      success: status < 400,
      data,
      message: status < 400 ? "OK" : "Thông tin không hợp lệ",
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
beforeEach(() => {
  setAccessToken(null);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("URL filters and pagination regression", () => {
  it("opens directions for exact map destinations and searches by name otherwise", () => {
    const place = { name: "Quán cơm", address: "KTX Khu B" };
    const byCoordinates = googleMapsAction({ ...place, latitude: 10.8, longitude: 106.8 });
    expect(byCoordinates.label).toBe("Chỉ đường");
    expect(new URL(byCoordinates.href).searchParams.get("destination")).toBe("10.8,106.8");
    const byPlaceId = googleMapsAction({
      ...place, googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Com&query_place_id=ChIJExample",
    });
    expect(byPlaceId.label).toBe("Chỉ đường");
    expect(new URL(byPlaceId.href).searchParams.get("destination_place_id")).toBe("ChIJExample");
    const fallback = googleMapsAction(place);
    expect(fallback.label).toBe("Tìm trên Google Maps");
    expect(new URL(fallback.href).searchParams.get("query")).toBe("Quán cơm, KTX Khu B");
    expect(googleMapsAction({ ...place, googleMapsUrl: "https://maps.app.goo.gl/example" }).label)
      .toBe("Xem trên Google Maps");
  });
  it("uses coordinates over an old directions URL and never turns invalid coordinates into directions", () => {
    const place = {
      name: "Quán cơm",
      address: "KTX Khu B",
      latitude: 10.8,
      longitude: 106.8,
      googleMapsUrl: "https://www.google.com/maps/dir/?api=1&destination=0%2C0",
    };
    const byCoordinates = googleMapsAction(place);
    expect(new URL(byCoordinates.href).searchParams.get("destination")).toBe("10.8,106.8");
    const invalid = googleMapsAction({ ...place, latitude: 910, longitude: 106.8 });
    expect(invalid.label).toBe("Tìm trên Google Maps");
    expect(new URL(invalid.href).pathname).toBe("/maps/search/");
  });
  it("searches by restaurant name when no reliable coordinates or saved destination exist", () => {
    const result = googleMapsAction({ name: "Quán cơm", address: "KTX Khu B" });
    expect(result.label).toBe("Tìm trên Google Maps");
    expect(new URL(result.href).pathname).toBe("/maps/search/");
    expect(new URL(result.href).searchParams.get("query")).toBe("Quán cơm, KTX Khu B");
    expect(new URL(result.href).searchParams.get("query")).not.toContain("0,0");
  });
  it("falls back to a name search for partial or out-of-range coordinates", () => {
    for (const invalidPlace of [
      { latitude: 10.8, longitude: null },
      { latitude: null, longitude: 106.8 },
      { latitude: 91, longitude: 106.8 },
      { latitude: 10.8, longitude: 181 },
      { latitude: Number.NaN, longitude: 106.8 },
    ]) {
      const place = {
        name: "Quán kiểm thử",
        address: "KTX Khu B",
        googleMapsUrl: "https://www.google.com/maps/dir/?api=1&destination=0%2C0",
        ...invalidPlace,
      };
      const action = googleMapsAction(place);
      expect(action.label).toBe("Tìm trên Google Maps");
      expect(new URL(action.href).pathname).toBe("/maps/search/");
      expect(new URL(action.href).searchParams.get("query")).toBe("Quán kiểm thử, KTX Khu B");
      const embed = placeMapEmbed(place);
      expect(embed.isSearch).toBe(true);
      expect(new URL(embed.src).searchParams.get("q")).toBe("Quán kiểm thử, KTX Khu B");
    }
  });
  it("embeds a keyless Google Maps share view and uses the Embed API when keyed", () => {
    const place = { name: "Quán kiểm thử", address: "KTX Khu B", latitude: 10.8, longitude: 106.8 };
    const fallback = placeMapEmbed(place);
    expect(fallback.provider).toBe("Google Maps");
    const fallbackUrl = new URL(fallback.src);
    expect(fallbackUrl.hostname).toBe("www.google.com");
    expect(fallbackUrl.pathname).toBe("/maps/embed");
    expect(fallbackUrl.searchParams.get("pb")).toContain("10.8,106.8");

    const keyed = placeMapEmbed(place, "restricted-browser-key");
    expect(keyed.provider).toBe("Google Maps");
    expect(new URL(keyed.src).searchParams.get("key")).toBe("restricted-browser-key");
    const searchEmbed = placeMapEmbed({ ...place, latitude: null, longitude: null });
    expect(searchEmbed.isSearch).toBe(true);
    expect(new URL(searchEmbed.src).searchParams.get("q")).toBe("Quán kiểm thử, KTX Khu B");
    expect(placeMapEmbed({ ...place, latitude: 91 }).isSearch).toBe(true);
  });
  it("maps budgets and server parameter names without matching formatted price strings", () => {
    const filters = readFilters(
      new URLSearchParams("q=cơm&area=2&budget=30to50&page=4&sort=price_asc"),
    );
    expect(placeQuery(filters)).toMatchObject({
      Search: "cơm",
      AreaIds: ["2"],
      MinPrice: 30000,
      MaxPrice: 50000,
      PageIndex: 4,
      SortOrders: ["price_asc"],
    });
  });
  it("rejects invalid query page and sort inputs", () => {
    expect(
      readFilters(new URLSearchParams("page=-3&area=abc&sort=sql&budget=fake")),
    ).toMatchObject({ page: 1, area: [], sort: [], budget: "" });
  });
  it("keeps sort priority in the URL and replaces a conflicting price order in place", () => {
    const filters = readFilters(new URLSearchParams("sort=rating&sort=price_asc&sort=price_desc&sort=newest&sort=rating"));
    expect(filters.sort).toEqual(["rating", "price_asc", "newest"]);
    expect(updateSortOrders(filters.sort, [...filters.sort, "price_desc"])).toEqual(["rating", "price_desc", "newest"]);
    expect(new URLSearchParams(query(placeQuery(filters))).getAll("SortOrders")).toEqual(filters.sort);
  });
  it("round-trips distinct filter IDs as repeated API parameters", () => {
    const filters = readFilters(new URLSearchParams("area=2&area=3&area=2&area=0&category=1&category=5&category=no"));
    const params = new URLSearchParams(query(placeQuery(filters)));
    expect(params.getAll("AreaIds")).toEqual(["2", "3"]);
    expect(params.getAll("CategoryIds")).toEqual(["1", "5"]);
  });
  it("supports many result pages and hides pagination for zero or one page", () => {
    expect(pageWindow(500, 1000000)).toEqual([
      1,
      "gap-left",
      499,
      500,
      501,
      "gap-right",
      1000000,
    ]);
    const { rerender } = render(
      <Pagination page={1} totalPages={0} onChange={() => {}} />,
    );
    expect(screen.queryByRole("navigation")).toBeNull();
    rerender(<Pagination page={1} totalPages={1} onChange={() => {}} />);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("Food assistant keyboard behavior", () => {
  it("sends a non-empty message when Enter is pressed", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({
      reply: "Có quán phù hợp.", suggestedPlaces: [], isGeminiConfigured: true,
    }));
    vi.stubGlobal("fetch", fetcher);
    render(<MemoryRouter><FoodAssistant /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi quán ăn" }));
    const composer = screen.getByRole("textbox", { name: "Câu hỏi về quán ăn" });
    fireEvent.change(composer, { target: { value: "Quán cơm gần đây" } });

    expect(fireEvent.keyDown(composer, { key: "Enter", code: "Enter" })).toBe(false);
    await screen.findByText("Có quán phù hợp.");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).message).toBe("Quán cơm gần đây");
  });

  it("keeps Shift+Enter available for a newline and does not send", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(<MemoryRouter><FoodAssistant /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi quán ăn" }));
    const composer = screen.getByRole("textbox", { name: "Câu hỏi về quán ăn" });
    fireEvent.change(composer, { target: { value: "Quán cơm gần đây" } });

    expect(fireEvent.keyDown(composer, { key: "Enter", code: "Enter", shiftKey: true })).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not submit an unfinished IME composition or a one-character message", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(<MemoryRouter><FoodAssistant /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi quán ăn" }));
    const composer = screen.getByRole("textbox", { name: "Câu hỏi về quán ăn" });
    fireEvent.change(composer, { target: { value: "a" } });
    fireEvent.keyDown(composer, { key: "Enter", code: "Enter", isComposing: true });
    expect(fetcher).not.toHaveBeenCalled();
    expect(composer.value).toBe("a");
  });
  it("shows server failure without losing the sent prompt", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("<html>unavailable</html>", { status: 503 }),
    ));
    render(<MemoryRouter><FoodAssistant /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi quán ăn" }));
    const composer = screen.getByRole("textbox", { name: "Câu hỏi về quán ăn" });
    fireEvent.change(composer, { target: { value: "Quán cơm gần tôi" } });
    fireEvent.keyDown(composer, { key: "Enter", code: "Enter" });
    expect(await screen.findByText("Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại sau.")).toBeTruthy();
    expect(screen.getByText("Quán cơm gần tôi", { exact: true })).toBeTruthy();
  });
});

describe("Backend contract", () => {
  it("uses the actual review route and sends integer rating with image URLs", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ id: 3 }));
    vi.stubGlobal("fetch", fetcher);
    await reviewsApi.createReview(8, {
      rating: 4,
      content: "Ngon",
      imageUrls: ["/uploads/test.webp"],
    });
    expect(fetcher.mock.calls[0][0]).toBe("/api/reviews/place/8");
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      rating: 4,
      content: "Ngon",
      imageUrls: ["/uploads/test.webp"],
    });
  });
  it("uploads a multipart file without overriding its boundary header", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(response({ url: "/uploads/a.jpg" }));
    vi.stubGlobal("fetch", fetcher);
    await uploadApi.upload(new File(["photo"], "a.jpg", { type: "image/jpeg" }));
    const init = fetcher.mock.calls[0][1];
    expect(init.body.get("file").name).toBe("a.jpg");
    expect(init.headers.has("Content-Type")).toBe(false);
  });
  it("expires the local session on authenticated 401 responses", async () => {
    setAccessToken("test-only-token");
    const expired = vi.fn();
    window.addEventListener("foodreview:unauthorized", expired);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 401 })),
    );
    await expect(request("/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledOnce();
    window.removeEventListener("foodreview:unauthorized", expired);
  });
  it("keeps the current session when an earlier session request returns 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 401 })));
    const expired = vi.fn();
    window.addEventListener("foodreview:unauthorized", expired);
    try {
      setAccessToken("earlier-token");
      const earlierRequest = request("/auth/me");
      setAccessToken("current-token");
      await expect(earlierRequest).rejects.toBeInstanceOf(ApiError);
      expect(expired).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("foodreview:unauthorized", expired);
    }
  });
  it("handles ProblemDetails and proxy HTML errors without a JSON parse crash", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ errors: { Content: ["Bắt buộc"] } }), {
            status: 400,
          }),
        )
        .mockResolvedValueOnce(
          new Response("<html>Bad gateway</html>", { status: 502 }),
        ),
    );
    try {
      await request("/reviews");
    } catch (error) {
      expect((error).fields).toEqual({ Content: ["Bắt buộc"] });
    }
    await expect(request("/places")).rejects.toThrow("Máy chủ chưa xử lý");
  });
});
describe("Safe forms and request lifecycle", () => {
  it("allows web links and rejects other protocols, relative URLs and embedded credentials", () => {
    expect(safeExternalUrl("https://www.foody.vn/")).toBe("https://www.foody.vn/");
    for (const url of ["javascript:void(0)", "//example.org", "https://user:pass@example.org"]) {
      expect(safeExternalUrl(url)).toBeNull();
    }
  });
  it("rejects unsupported and oversized images, accepts a valid WebP", () => {
    expect(
      validateImage(new File(["x"], "x.svg", { type: "image/svg+xml" })),
    ).toContain("JPG");
    expect(
      validateImage(
        new File([new Uint8Array(5 * 1024 * 1024 + 1)], "x.jpg", {
          type: "image/jpeg",
        }),
      ),
    ).toContain("5 MB");
    expect(
      validateImage(new File(["x"], "x.webp", { type: "image/webp" })),
    ).toBeNull();
    expect(safeReturnTo("//untrusted.example")).toBe("/");
    expect(safeReturnTo("/quan/com-tam")).toBe("/quan/com-tam");
  });
  it("aborts a stale request and prevents its response replacing newer results", async () => {
    let oldResolve,
      newResolve;
    const oldLoad = vi.fn(
      (_signal) =>
        new Promise((resolve) => {
          oldResolve = resolve;
        }),
    );
    const newLoad = vi.fn(
      (_signal) =>
        new Promise((resolve) => {
          newResolve = resolve;
        }),
    );
    const { result, rerender } = renderHook(({ load }) => useResource(load), {
      initialProps: { load: oldLoad },
    });
    rerender({ load: newLoad });
    expect(oldLoad.mock.calls[0][0].aborted).toBe(true);
    await act(async () => newResolve("new"));
    await waitFor(() => expect(result.current.data).toBe("new"));
    await act(async () => oldResolve("old"));
    expect(result.current.data).toBe("new");
  });
  it("opens an accessible native dialog and returns focus when closed", () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    const close = vi.fn();
    const { unmount } = render(
      <Modal title="Bộ lọc" onClose={close}>
        <p>Nội dung</p>
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Bộ lọc" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đóng hộp thoại" }));
    expect(close).toHaveBeenCalledOnce();
    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
describe("Explore integration with test-only API fixtures", () => {
  const place = {
    id: 7,
    name: "Quán kiểm thử",
    slug: "quan-kiem-thu",
    categoryId: 1,
    categoryName: "Cơm",
    areaId: 2,
    areaName: "KTX B",
    priceMin: 25000,
    priceMax: 40000,
    averageRating: 4.5,
    reviewCount: 2,
    address: "Địa chỉ kiểm thử",
    status: 1,
  };
  function mount(
    search,
    items,
    totalPages,
    failed = false,
  ) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (url.includes("/areas")) return response([]);
        if (url.includes("/categories")) return response([]);
        if (failed) return new Response("Unavailable", { status: 503 });
        if (url.includes("/reviews/featured")) return response([]);
        if (url.includes("/places/slug/")) return response({ ...place, menuItems: [] });
        return response({
          items,
          pageIndex: 1,
          pageSize: 6,
          totalCount: items.length,
          totalPages,
        });
      }),
    );
    return render(
      <MemoryRouter initialEntries={[`/?q=${search}`]}>
        <ToastProvider>
          <AuthProvider>
            <FavoritesProvider>
              <ExplorePage />
            </FavoritesProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );
  }
  it("shows one filtered restaurant with no stale three-page controls", async () => {
    mount("cơm", [place], 1);
    const results = screen.getByRole("region", { name: "Danh sách quán" });
    await within(results).findByRole("heading", { name: place.name });
    expect(screen.queryByRole("navigation", { name: "Phân trang" })).toBeNull();
    expect(
      screen.getByText("Trang 1 / 1 · Hiển thị 1 / 1 quán"),
    ).not.toBeNull();
  });
  it("gives illustrative places the standard card layout with an illustrative price", async () => {
    const cover = "/images/catalog-food/com-tam-bep-soi.jpg";
    mount("", [{ ...place, isDemo: true, coverImageUrl: cover, reviewCount: 0 }], 1);
    const results = screen.getByRole("region", { name: "Danh sách quán" });
    const heading = await within(results).findByRole("heading", { name: place.name });
    const card = heading.closest("article");
    if (!card) throw new Error("Demo restaurant card is missing.");
    expect(within(card).queryByText("Quán demo", { exact: true })).toBeNull();
    expect(within(card).getByText("Chưa có đánh giá")).not.toBeNull();
    expect(card.querySelector("img")?.getAttribute("src")).toBe(cover);
    expect(within(card).queryByText("Ảnh minh họa", { exact: true })).toBeNull();
    expect(screen.getByText("Giá minh họa")).not.toBeNull();
  });
  it("shows a legacy demo menu and an empty sample review section without directions", async () => {
    const fetcher = vi.fn(async (path) => {
      if (path.includes("/reviews/place/")) return response({ items: [], pageIndex: 1, totalPages: 0, totalCount: 0 });
      return response({
        ...place,
        isDemo: true,
        menuItems: [{ id: 1, name: "Cơm sườn", price: 32000 }],
      });
    });
    vi.stubGlobal("fetch", fetcher);
    render(
      <MemoryRouter initialEntries={[`/quan/${place.slug}`]}>
        <ToastProvider><AuthProvider><FavoritesProvider>
          <Routes><Route path="/quan/:slug" element={<PlaceDetailPage />} /></Routes>
        </FavoritesProvider></AuthProvider></ToastProvider>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: "Thực đơn minh họa" });
    expect(screen.getByText(/Thông tin địa điểm và thực đơn.*minh họa/)).not.toBeNull();
    expect(screen.getByText("Cơm sườn")).not.toBeNull();
    expect(screen.queryByRole("link", { name: /Google Maps/ })).toBeNull();
    expect(await screen.findByText("Quán chưa có đánh giá mẫu.")).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "Viết đánh giá của bạn" })).toBeNull();
    expect(screen.queryByText("Đánh giá tự động · Hư cấu")).toBeNull();
  });
  it("shows a real empty state and no stale next-page button", async () => {
    mount("nothing", [], 0);
    await screen.findByRole("heading", { name: "Chưa tìm thấy quán hợp ý" });
    expect(screen.queryByRole("button", { name: "Trang sau" })).toBeNull();
  });
  it("shows an API failure instead of silently switching to fabricated restaurants", async () => {
    mount("", [], 0, true);
    const results = screen.getByRole("region", { name: "Danh sách quán" });
    await within(results).findByRole("heading", { name: "Chưa tải được dữ liệu" });
    expect(screen.queryByRole("heading", { name: place.name })).toBeNull();
    expect(within(results).getByRole("button", { name: "Thử lại" })).not.toBeNull();
  });
});
describe("Session persistence across reloads", () => {
  const makeJwt = (expSeconds) => {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(JSON.stringify({ exp: expSeconds }));
    return `${header}.${payload}.sig`;
  };

  it("persists and clears the access token in localStorage", () => {
    const token = makeJwt(Math.floor(Date.now() / 1000) + 3600);
    setAccessToken(token);
    expect(getAccessToken()).toBe(token);
    expect(window.localStorage.getItem("foodreview_access_token")).toBe(token);
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
    expect(window.localStorage.getItem("foodreview_access_token")).toBeNull();
  });

  it("restores the authenticated user on mount and keeps AccountPage from redirecting", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1000) + 3600);
    setAccessToken(token);
    const fetcher = vi.fn(async (url) => {
      if (url.includes("/auth/me")) {
        return response({ id: 2, email: "sv@uit.edu.vn", displayName: "Minh Hoàng", role: "User" });
      }
      if (url.includes("/favorites")) return response([]);
      return response([]);
    });
    vi.stubGlobal("fetch", fetcher);

    render(
      <MemoryRouter initialEntries={["/tai-khoan"]}>
        <ToastProvider>
          <AuthProvider>
            <FavoritesProvider>
              <Routes>
                <Route path="/tai-khoan" element={<AccountPage />} />
                <Route path="/dang-nhap" element={<div>Login Page</div>} />
              </Routes>
            </FavoritesProvider>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Đang khôi phục phiên đăng nhập…")).not.toBeNull();
    await screen.findByRole("heading", { name: /Chào Minh Hoàng/ });
    expect(screen.queryByText("Login Page")).toBeNull();
  });

  it("clears an expired stored token without calling /auth/me", async () => {
    const expiredToken = makeJwt(Math.floor(Date.now() / 1000) - 60);
    setAccessToken(expiredToken);
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    function Probe() {
      const { user, restoring } = useAuth();
      return <span>{restoring ? "restoring" : user ? "authed" : "guest"}</span>;
    }

    render(
      <ToastProvider>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </ToastProvider>,
    );

    expect(screen.getByText("guest")).not.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(getAccessToken()).toBeNull();
  });
});
