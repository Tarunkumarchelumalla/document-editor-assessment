import { AwsClient } from "aws4fetch";

/**
 * Original uploads live in a private R2 bucket, keyed by document id. The key is
 * derived rather than stored, so nobody can point a document at someone else's file.
 */
function bucket() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  const client = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  const url = (id: string) =>
    `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/originals/${id}`;
  return { client, url };
}

export const r2Configured = () => bucket() !== null;

async function request(id: string, method: "GET" | "PUT" | "DELETE", bytes?: Buffer) {
  const r2 = bucket();
  if (!r2) throw new Error("R2 is not configured");
  const body = bytes && new Uint8Array(bytes);
  // Sign first, then send the raw bytes. Sending the signed Request itself can stream
  // the body without a Content-Length, which R2 rejects with 411.
  const { headers } = await r2.client.sign(r2.url(id), { method, body });
  const response = await fetch(r2.url(id), { method, headers, body, cache: "no-store" });
  if (!response.ok) throw new Error(`R2 ${method} failed: ${response.status}`);
  return response;
}

export const putOriginal = (id: string, bytes: Buffer) =>
  request(id, "PUT", bytes);
export const getOriginal = (id: string) => request(id, "GET");
export const deleteOriginal = (id: string) => request(id, "DELETE");
