import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// eslint-config-next 16 exports native flat configs; no eslintrc compat needed.
const config = [
  { ignores: [".next/**", "node_modules/**", "coverage/**"] },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default config;
