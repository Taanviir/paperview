#!/bin/sh
# Makes site/link-preview.png, in light, and the README's banners, for light and dark, from index.html here.
set -eu
cd "$(dirname "$0")/../.."
here=$(mktemp -d); trap 'rm -rf "$here"' EXIT
cp tools/brand/index.html "$here/"; cp -r site/fonts "$here/"
SITE=$here PAGE='index.html?paper' WIDTH=1200 HEIGHT=630 tools/site-picture.sh brand wait:500 shot:link
for look in paper black; do
    SITE=$here PAGE="index.html?$look" WIDTH=1280 HEIGHT=440 tools/site-picture.sh brand wait:500 shot:$look
    cp .work/shots/brand-$look.png docs/images/banner-$look.png
done
cp .work/shots/brand-link.png site/link-preview.png
# GitHub takes this one by hand, in the repository's settings.
SITE=$here PAGE='index.html?paper' WIDTH=1280 HEIGHT=640 tools/site-picture.sh brand wait:500 shot:github
cp .work/shots/brand-github.png .work/github-preview.png
