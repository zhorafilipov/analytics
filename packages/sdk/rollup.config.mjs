export default {
  input: "dist/index.js",
  output: [
    { file: "dist/sdk.js", format: "es" },
    { file: "dist/sdk.iife.js", format: "iife", name: "SaasAnalytics" },
  ],
};
