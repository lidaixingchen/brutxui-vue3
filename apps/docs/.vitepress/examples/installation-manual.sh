brutx_repo="$(pwd)"
pnpm install
pnpm --filter brutx-registry-vue build
pnpm --filter brutx-vue build

stage_dir="$(mktemp -d)"
cd "$stage_dir"
pnpm create vite source-stage --template vue-ts --no-interactive
cd source-stage
pnpm install
pnpm add -D tailwindcss
node "$brutx_repo/packages/cli/dist/index.js" init --yes
node "$brutx_repo/packages/cli/dist/index.js" add button --yes \
    --registry "$brutx_repo/packages/registry/registry"
