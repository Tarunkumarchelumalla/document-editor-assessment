export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Calls our API. Failures become a RequestError whose message can be shown as is. */
export async function api<T = void>(path: string, method = "GET", body?: object): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      cache: "no-store",
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new RequestError(0, "You appear to be offline.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError(response.status, data?.error ?? "Something went wrong.");
  return data as T;
}

export const messageOf = (error: unknown) =>
  error instanceof RequestError ? error.message : "Something went wrong.";
