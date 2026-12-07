import { avatarPresets } from "../avatarPresets";

const base = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
let accessToken = null;
export function setAccessToken(token) {
  accessToken = token;
}
export class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.name = "ApiError";
  }
}
/**
 * Gọi một endpoint của ứng dụng và đọc dữ liệu trong phản hồi chuẩn của API.
 * @param {string} path Đường dẫn bên dưới URL gốc của API.
 * @param {RequestInit} [init] Tùy chọn gửi yêu cầu và hủy yêu cầu.
 */
export async function request(path, init = {}) {
  const headers = new Headers(init.headers);
  const requestToken = accessToken;
  if (requestToken) headers.set("Authorization", `Bearer ${requestToken}`);
  if (init.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  let response;
  try {
    response = await fetch(`${base}${path}`, { ...init, headers });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError(
      "Chưa kết nối được máy chủ. Vui lòng kiểm tra kết nối hoặc thử lại sau.",
      0,
    );
  }
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    /* A proxy may return a non-JSON error. */
  }
  if (!response.ok || body?.success === false) {
    if (response.status === 401 && requestToken && requestToken === accessToken)
      window.dispatchEvent(new Event("foodreview:unauthorized"));
    const fallback =
      response.status === 401
        ? "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."
        : response.status === 403
          ? "Bạn không có quyền thực hiện thao tác này."
          : response.status === 404
            ? "Không tìm thấy nội dung bạn yêu cầu."
            : response.status >= 500
              ? "Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại sau."
              : "Vui lòng kiểm tra thông tin đã nhập.";
    throw new ApiError(
      typeof body?.message === "string" && body.message.trim() ? body.message : fallback,
      response.status,
      body?.errors,
    );
  }
  if (body?.success !== true || !Object.hasOwn(body, "data"))
    throw new ApiError(
      "Máy chủ trả dữ liệu không đúng định dạng.",
      response.status,
    );
  return body.data;
}
export function query(params) {
  const result = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => result.append(key, String(item)));
    } else if (value !== undefined && value !== "") {
      result.set(key, String(value));
    }
  });
  return result.toString();
}
export const json = (body) => JSON.stringify(body);
export function mediaUrl(value) {
  if (!value) return undefined;
  if (Object.values(avatarPresets).includes(value)) return value;
  try {
    const api = new URL(base, window.location.origin);
    const url = new URL(value, api.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}
