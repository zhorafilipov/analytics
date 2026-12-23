import { config } from "@repo/eslint-config/node";

export default [{ ignores: ["src/generated/**"] }, ...config];
