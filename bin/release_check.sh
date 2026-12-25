#!/usr/bin/env bash
# Release readiness gate shared by CI and local dry runs.
set -euo pipefail

VERSION=$(node -p "require('./package.json').version")
if git rev-parse -q --verify "refs/tags/v$VERSION" >/dev/null; then
  echo "tag v$VERSION already exists" >&2
  exit 1
fi

awk -v h="## $VERSION - " 'index($0, h) == 1 && substr($0, length(h) + 1) ~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/ {f=1} END {exit !f}' CHANGELOG.md \
  || { echo "CHANGELOG.md has no '## $VERSION - YYYY-MM-DD' heading" >&2; exit 1; }

if awk '/^## Unreleased$/ {u=1; next} /^## / {u=0} u && NF {found=1} END {exit !found}' CHANGELOG.md; then
  echo "CHANGELOG.md has entries under '## Unreleased'; move them into the $VERSION section or bump the version" >&2
  exit 1
fi

rm -rf tmp/release && mkdir -p tmp/release
pnpm build
pnpm pack --pack-destination tmp/release >/dev/null
archives=(tmp/release/*.tgz)
[ -f "${archives[0]}" ] && [ "${#archives[@]}" -eq 1 ] || {
  echo "Expected one release archive from pnpm pack" >&2
  exit 1
}
TARBALL=${archives[0]}
SHA256=$(shasum -a 256 "$TARBALL" | cut -d' ' -f1)
bash bin/release_consumer_smoke.sh "$TARBALL"
echo "ready: v$VERSION $TARBALL ($SHA256)"
