#!/bin/sh
# Makes site/link-preview.png and docs/images/banner.png from index.html here.
set -eu
cd "$(dirname "$0")/../.."
here=$(mktemp -d); trap 'rm -rf "$here"' EXIT
cp tools/brand/index.html "$here/"; cp -r site/fonts "$here/"
SITE=$here WIDTH=1200 HEIGHT=630 tools/site-picture.sh brand wait:500 shot:link
SITE=$here WIDTH=1280 HEIGHT=440 tools/site-picture.sh brand wait:500 shot:banner
cp .work/shots/brand-link.png site/link-preview.png
cp .work/shots/brand-banner.png docs/images/banner.png
