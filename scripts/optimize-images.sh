#!/usr/bin/env bash
# Re-encodes the full-resolution photographs in source-images/ into the WebP
# files the site serves from public/images/. Requires cwebp (brew install webp).
# Gallery prints are prepared separately; see AGENTS.md.
set -euo pipefail
cd "$(dirname "$0")/.."

encode() {
  local source="source-images/$1" name="$2" width="$3" quality="${4:-82}"
  cwebp -quiet -q "$quality" -m 6 -sharp_yuv -resize "$width" 0 "$source" -o "public/images/$name"
}

# Full-bleed story photographs: 1920 for phones, 1600 and 2400 for wider screens.
for width in 1600 1920 2400; do
  encode img-3327.jpg "img-3327-$width.webp" "$width"
  encode about-portrait.jpg "about-portrait-$width.webp" "$width"
done

# Portrait phones get the same photographs without the sides they never show: a 3:4
# crop, placed where `object-position` in src/styles.css puts it (44% and 60% across),
# so the framing does not change. They keep more of the film grain than the 1920 files
# at a little over half the size. AVIF was tried and smoothed the grain.
tall() {
  local source="source-images/$1" name="$2" across="$3" width height side left
  read -r width height < <(sips -g pixelWidth -g pixelHeight "$source" | awk '/pixel/ { printf "%s ", $2 } END { print "" }')
  side=$((height * 3 / 4))
  left=$(((width - side) * across / 100))
  for tall in 850 1280; do
    cwebp -quiet -q 84 -m 6 -sharp_yuv -crop "$left" 0 "$side" "$height" -resize 0 "$tall" "$source" -o "public/images/$name-tall-$tall.webp"
  done
}
tall img-3327.jpg img-3327 44
tall about-portrait.jpg about-portrait 60

# About a kilobyte each, built into the page and shown until the photograph is there.
for name in img-3327 about-portrait; do
  cwebp -quiet -q 40 -m 6 -sharp_yuv -resize 96 0 "source-images/$name.jpg" -o "src/previews/$name.webp"
done

# The Career background is heavy film grain under a dark gradient, so it takes
# a lower quality setting without a visible difference.
encode career-building.jpg career-building.webp 1545 72

# The two About prints. Their originals are Display P3, so they are converted to sRGB
# first: dropping the profile alone would dull them.
about_print() {
  local plain width="$3" height="$4"
  plain="$(mktemp -t about-print)"
  osascript -l JavaScript arrange/upright.js "$1" "$plain" '' > /dev/null
  cwebp -quiet -metadata none -q "$5" -m 6 -sharp_yuv -resize "$width" "$height" "$plain" -o "public/images/$2.webp"
  rm "$plain"
}
about_print source-images/about-family.jpg about-family 1800 1442 82
about_print source-images/about-father-and-children.jpg about-father-and-children 671 1024 82
# Every pixel of the class photograph, for a print in the hand. Its original stays out of
# this public repository. IMG_7445.HEIC beside it is the uncropped shot: do not use it.
family="$HOME/Pictures/Wallpapers/IMG_7445 2.heic"
if [ -f "$family" ]; then about_print "$family" about-family-full 3626 2905 93; fi

cwebp -quiet -q 88 -m 6 -sharp_yuv source-images/work-japan-map.jpg -o public/images/work-japan-map.webp

# Tidepool's own moonlit pool with the text, header and creatures hidden (see AGENTS.md).
cwebp -quiet -q 74 -m 6 -sharp_yuv source-images/work-tidepool-pool.png -o public/images/work-tidepool-pool.webp
