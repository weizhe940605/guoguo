#!/bin/sh
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$repo_root"

output_dir=plugin
mkdir -p "$output_dir"

for module_dir in */; do
  module=${module_dir%/}
  [ -f "$module/main.js" ] && [ -f "$module/manifest.json" ] || continue

  archive="$output_dir/$module.zip"
  rm -f -- "$archive"
  zip -q -r "$archive" "$module"
  printf '已打包 %s\n' "$archive"
done
