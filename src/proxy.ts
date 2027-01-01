import { NextResponse, type NextRequest } from "next/server";

/** Only scripts carrying this request's nonce can run. Razorpay is the one outside party the page may talk to. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Animation sets inline styles, which cannot carry a nonce.
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://*.razorpay.com", "font-src 'self' data:", "media-src 'self' blob:", "worker-src 'self' blob:",
    `connect-src 'self' https://*.razorpay.com${dev ? " ws:" : ""}`, "frame-src https://api.razorpay.com https://checkout.razorpay.com", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  return res;
}
export const config = { matcher: [{ source: "/((?!api|_next/static|_next/image|icon.svg|icon-192.png|icon-512.png|apple-icon.png|pcm-worklet.js|voice/|manifest.webmanifest).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }] };
