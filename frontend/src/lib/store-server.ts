import { cookies } from "next/headers";
import { ApiError } from "./api";
import type { StoreInfoResponse } from "./types";

export async function fetchStoreServer<T>(
  path: string,
): Promise<{ data: T | null; status: number }> {
  const apiUrl = process.env.API_URL ?? "http://localhost:8080";
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  try {
    const res = await fetch(`${apiUrl}${path}`, {
      headers: cookieHeader ? { Cookie: cookieHeader } : undefined,
      cache: "no-store",
    });
    if (!res.ok) {
      return { data: null, status: res.status };
    }
    const data = (await res.json()) as T;
    return { data, status: res.status };
  } catch (err) {
    if (err instanceof ApiError) {
      return { data: null, status: err.status };
    }
    return { data: null, status: 503 };
  }
}

export async function loadStoreInfo(storeSlug: string) {
  return fetchStoreServer<StoreInfoResponse>(
    `/api/stores/${encodeURIComponent(storeSlug)}/info`,
  );
}
