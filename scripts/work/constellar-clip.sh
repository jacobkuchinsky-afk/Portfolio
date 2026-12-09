#!/bin/sh
# Constellar's clip for the condensed portfolio (src/work/objects/Constellar.jsx):
# downloads the game's Steam trailer, keeps 10.4 s of gameplay with no
# captions (18 s in), crops the side bars off the 4:3 game area and writes a
# small looping H.264 file plus its first frame as a poster.
#   sh scripts/work/constellar-clip.sh
set -e
mkdir -p assets-src/video public/video
URL=$(curl -s "https://store.steampowered.com/api/appdetails?appids=4148950" | python3 -c "import json,sys;print(json.load(sys.stdin)['4148950']['data']['movies'][0]['hls_h264'])")
ffmpeg -hide_banner -loglevel error -y -i "$URL" -c copy assets-src/video/constellar-trailer.mp4
ffmpeg -hide_banner -loglevel error -y -ss 18 -t 10.4 -i assets-src/video/constellar-trailer.mp4 \
  -vf "crop=1440:1080:240:0,scale=960:720:flags=lanczos,fps=30" -an -c:v libx264 -profile:v high \
  -pix_fmt yuv420p -crf 27 -preset slow -movflags +faststart public/video/constellar.mp4
ffmpeg -hide_banner -loglevel error -y -ss 0.2 -i public/video/constellar.mp4 -frames:v 1 /tmp/constellar-poster.png
node -e "require('sharp')('/tmp/constellar-poster.png').webp({quality:80}).toFile('public/video/constellar-poster.webp')"
ls -l public/video
