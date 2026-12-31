import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [...next, ...ts, { rules: { "react/no-unescaped-entities": "off" } }, { files: ["e2e/**"], rules: { "react-hooks/rules-of-hooks": "off", "no-empty-pattern": "off" } }, { ignores: ["src/generated/**", ".next/**", "next-env.d.ts"] }];
export default config;
