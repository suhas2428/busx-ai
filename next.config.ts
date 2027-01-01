import type { NextConfig } from "next";

const TAMIL = ["./models/tamil-voice/*.onnx", "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime.so.1", "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/onnxruntime_binding.node"];

const config: NextConfig = {
  serverExternalPackages: ["pdfkit", "onnxruntime-node"],
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  outputFileTracingIncludes: {
    "/*": ["./certs/*.pem"], "/api/bookings/[id]/ticket": ["./src/server/ticket/fonts/*.ttf"],
    // The Tamil voice, and the Linux build of the library that runs it.
    "/api/voice/synthesize": TAMIL, "/api/voice/check": TAMIL,
  },
  // That library comes for every kind of computer, and together they would not fit in one function.
  outputFileTracingExcludes: { "/*": ["darwin/**", "win32/**", "linux/arm64/**", "linux/x64/libonnxruntime_providers*"].map((d) => `./node_modules/onnxruntime-node/bin/napi-v6/${d}`) },
  async headers() {
    return [{ source: "/voice/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ],
    }];
  },
};
export default config;
