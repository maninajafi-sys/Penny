# Node / TypeScript profile
- Install: `npm ci --silent` / `pnpm i --silent`
- Test: `npx vitest run --reporter=dot` / `npx jest --silent`; single file only when iterating.
- Type-check: `npx tsc --noEmit --pretty false | head -40`
- Never read: `node_modules/`, `dist/`, `build/`, `.next/`, `*.min.js`, `*.map`, `package-lock.json`, `pnpm-lock.yaml`
- package.json: `jq '.scripts, .dependencies' package.json` instead of reading it whole if it's large.
