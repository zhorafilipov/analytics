const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

let parsedUrl;
try {
  parsedUrl = new URL(apiUrl);
} catch {
  throw new Error("NEXT_PUBLIC_API_URL must be an absolute HTTP(S) URL");
}
if (!["http:", "https:"].includes(parsedUrl.protocol)) {
  throw new Error("NEXT_PUBLIC_API_URL must be an absolute HTTP(S) URL");
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_API_URL: apiUrl },
};

export default nextConfig;
