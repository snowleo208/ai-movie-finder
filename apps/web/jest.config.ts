import type { Config } from "jest";

export default {
  preset: "ts-jest",
  testEnvironment: "jest-fixed-jsdom",
  transform: {
    "^.+\\.[cm]?[tj]sx?$": ["ts-jest", { tsconfig: "tsconfig.test.json" }],
  },
  transformIgnorePatterns: [
    "node_modules/.pnpm/(?!(?:@open-draft\\+deferred-promise|rettime|until-async)@)",
    "node_modules/(?!.pnpm|@open-draft/deferred-promise|rettime|until-async)",
  ],
  "moduleNameMapper": {
    '^ai/rsc$': '<rootDir>/node_modules/ai/rsc/dist'
  },
} satisfies Config;
