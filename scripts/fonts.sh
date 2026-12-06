#!/bin/sh
# Builds the web fonts in public/fonts/ from the originals in assets-src/fonts/
# (Google Fonts' latin woff2 files; licences alongside them):
#
#   sh scripts/fonts.sh      (needs Python's fonttools and brotli)
#
# Rubik Dirt (scene 4's story titles and the GO LEFT paint) is 310 KB even as
# latin: its rough edges are a lot of points. The titles are all capitals
# (text-transform: uppercase), so only capitals, digits and punctuation are
# kept: about 150 KB, fetched only once scene 4's text shows. Ubuntu (the
# story's text) and Chewy (Babo's name) are small already and copied as is.
set -e
mkdir -p public/fonts
python3 -m fontTools.subset assets-src/fonts/RubikDirt-latin.woff2 \
  --unicodes="U+0020-0040,U+0041-005A,U+005B-0060,U+007B-007E,U+2018-201D" \
  --layout-features='kern' --flavor=woff2 \
  --output-file=public/fonts/rubik-dirt-caps.woff2
cp assets-src/fonts/Ubuntu-400-latin.woff2 public/fonts/ubuntu-400.woff2
cp assets-src/fonts/Ubuntu-700-latin.woff2 public/fonts/ubuntu-700.woff2
cp assets-src/fonts/Chewy-latin.woff2 public/fonts/chewy-400.woff2
ls -l public/fonts
# Caveat (the pen writing on the taped photo, OFL): only the letters the photo
# actually has on it ("me" on the front, the free-flight keys on the back), with
# its contextual alternates so repeated letters don't look stamped: about 13 KB.
# Change the text on the photo -> add any new letters here and rerun.
python3 -m fontTools.subset assets-src/fonts/Caveat-latin.woff2 \
  --text="Ctrl + Option + Shift + Y to fly the plane. me" \
  --layout-features='kern,calt' --flavor=woff2 \
  --output-file=public/fonts/caveat-note.woff2
ls -l public/fonts/caveat-note.woff2
