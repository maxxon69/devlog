import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Module boundaries from docs/ARCHITECTURE.md ("Import rules"), enforced by lint
// so a violation fails `npm run lint` instead of relying on a reviewer.
const boundary = {
  featureInternals: {
    regex: "^@/features/[^/]+/(?!(server|core)$).+",
    message:
      "Import a feature only via @/features/<f> (client-safe), @/features/<f>/core (pure rules and schemas) or @/features/<f>/server (server-only), not its internal files. See docs/ARCHITECTURE.md › Import rules.",
  },
  db: {
    regex: "^@/db(/|$)",
    message:
      "Only features/*/server/repository.ts may import @/db. Go through the feature's service. See docs/ARCHITECTURE.md › Import rules.",
  },
  serverFromClient: {
    regex: "^(@/features/[^/]+/server|(\\.\\.?/)+(.*/)?server)(/|$)",
    message:
      "components/ and client/ must never import server code. Use the client api-client + hooks. See docs/ARCHITECTURE.md › Import rules.",
  },
  impure: {
    regex: "^(react|react-dom|next|server-only|drizzle-orm)(/|$)|^\\./(server|client|components)(/|$)",
    message:
      "domain.ts, schemas.ts and core.ts must stay pure: no React, Next, DB, server-only, or server/client/components imports. See docs/ARCHITECTURE.md › Import rules.",
  },
  featuresFromShared: {
    regex: "^(@/features|(\\.\\./)+features)(/|$)",
    message:
      "Shared code (lib/, components/ui/, components/common/) must not depend on features. Move the shared part here or keep the code inside the feature. See docs/ARCHITECTURE.md › Import rules.",
  },
};

const restrict = (...patterns) => ({
  "no-restricted-imports": ["error", { patterns }],
});

const { featureInternals, db, serverFromClient, impure, featuresFromShared } = boundary;

// Flat config replaces the rule options for a file with the last matching block,
// so every block lists its full set of patterns. Order matters: later blocks win.
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: restrict(featureInternals, db),
  },
  {
    // Client-side code.
    files: [
      "src/components/**/*.{ts,tsx}",
      "src/features/*/components/**/*.{ts,tsx}",
      "src/features/*/client/**/*.{ts,tsx}",
    ],
    rules: restrict(featureInternals, db, serverFromClient),
  },
  {
    // Pure modules shared by client and server.
    files: ["src/features/*/domain.ts", "src/features/*/schemas.ts", "src/features/*/core.ts"],
    rules: restrict(featureInternals, db, impure),
  },
  {
    // Shared, feature-agnostic code.
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: restrict(featureInternals, db, featuresFromShared),
  },
  {
    files: ["src/components/ui/**/*.{ts,tsx}", "src/components/common/**/*.{ts,tsx}"],
    rules: restrict(featureInternals, db, serverFromClient, featuresFromShared),
  },
  {
    // The persistence layer itself and each feature's repository may use @/db.
    files: ["src/db/**/*.ts", "src/features/*/server/repository.ts"],
    rules: restrict(featureInternals),
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
