/** Parse a GapLens API reply. A missing backend (static preview, server stopped) becomes a clear, translated state. */
export const SERVICE_UNREACHABLE =
  "The GapLens service isn't reachable from this page. Your studies are safe. Try an example, or paste comments instead.";
export async function readApi(response: Response): Promise<any> {
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new Error(SERVICE_UNREACHABLE);
  try {
    return await response.json();
  } catch {
    throw new Error(SERVICE_UNREACHABLE);
  }
}
