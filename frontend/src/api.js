export const SESSION_KEY = "komisio-session";

export function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export async function request(
  path,
  {
    token = readSession()?.token,
    method = "GET",
    body,
    signal,
    binary = false,
  } = {},
) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch("/api/" + path, { method, headers, body, signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Server Komisio tidak bisa dihubungi. Coba lagi.");
  }
  if (response.ok && binary) return response;
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    const error = new Error(
      result?.message || "Server Komisio belum siap. Coba lagi.",
    );
    error.status = response.status;
    error.details = result?.details;
    if (response.status === 401 && token)
      window.dispatchEvent(new Event("komisio:expired"));
    throw error;
  }
  return result;
}

export const rupiah = (value) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(Number(value));
export const label = (value) => {
  if (value === "MENUNGGU_DP") return "Menunggu DP";
  const words = value?.toLowerCase().replaceAll("_", " ") || "—";
  return words[0].toUpperCase() + words.slice(1);
};
export const date = (value) =>
  value
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(new Date(value)) + " WIB"
    : "—";
