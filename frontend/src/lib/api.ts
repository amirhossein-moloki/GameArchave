import type { ApiErrorBody } from "./types";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const GUEST_CSRF_COOKIE = "phonepro_csrf";

let adminCsrfToken: string | null = null;

export function setAdminCsrfToken(token: string | null) {
  adminCsrfToken = token;
}

export function getAdminCsrfToken(): string | null {
  return adminCsrfToken;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  /** Use admin in-memory CSRF token instead of guest cookie */
  csrf?: "admin" | "guest" | "none";
}

function resolveBaseUrl(): string {
  if (typeof window !== "undefined") return "";
  return process.env.API_URL ?? "http://localhost:8080";
}

export async function apiFetch<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, headers, method = "GET", csrf, ...rest } = options;
  const upperMethod = method.toUpperCase();
  const finalHeaders = new Headers(headers);

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !isFormData && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }

  if (STATE_CHANGING_METHODS.has(upperMethod) && csrf !== "none") {
    const mode =
      csrf ??
      (path.startsWith("/api/admin/") || path.startsWith("/api/store/")
        ? "admin"
        : "guest");
    const token =
      mode === "admin" ? adminCsrfToken : readCookie(GUEST_CSRF_COOKIE);
    if (token) {
      finalHeaders.set("X-CSRF-Token", token);
    }
  }

  const res = await fetch(`${resolveBaseUrl()}${path}`, {
    method: upperMethod,
    headers: finalHeaders,
    credentials: "include",
    body:
      body === undefined
        ? undefined
        : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
    ...rest,
  });

  if (!res.ok) {
    let message = `خطای سرور (${res.status})`;
    try {
      const data = (await res.json()) as Partial<ApiErrorBody>;
      if (typeof data.error === "string" && data.error.trim()) {
        message = data.error;
      }
    } catch {
      // Keep fallback status message when response is not JSON
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const ERROR_TRANSLATIONS: Record<string, string> = {
  "Authentication required": "برای ادامه لطفاً وارد حساب کاربری خود شوید.",
  "Insufficient permissions": "شما دسترسی انجام این عملیات را ندارید.",
  "Too many requests, please try again later":
    "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.",
  "Resource not found": "مورد درخواستی پیدا نشد.",
  "An internal error occurred": "خطای داخلی سرور رخ داد. لطفاً دوباره تلاش کنید.",
};

export function translateApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (ERROR_TRANSLATIONS[err.message]) return ERROR_TRANSLATIONS[err.message];
    if (err.status === 401) return "نام کاربری/ایمیل یا رمز عبور اشتباه است.";
    if (err.status === 429)
      return "تعداد درخواست‌ها بیش از حد مجاز است. کمی صبر کنید.";
    return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return "خطایی در ارتباط با سرور رخ داد.";
}
