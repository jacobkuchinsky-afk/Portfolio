#!/bin/sh
# BananaVinci's clip for its scene 2 card (src/content/portfolio.js): keeps a
# copy of the demo video in assets-src/, then writes a small looping H.264
# file, 960 px wide with no sound, plus a frame from it as the poster.
#   sh scripts/work/bananavinci-clip.sh <video> [start seconds] [length seconds]
set -e
SRC=${1:?give the demo video}
START=${2:-0}
LENGTH=${3:-12}
mkdir -p assets-src/video public/video
ext=${SRC##*.}
cp "$SRC" "assets-src/video/bananavinci-demo.$ext"
ffmpeg -hide_banner -loglevel error -y -ss "$START" -t "$LENGTH" -i "assets-src/video/bananavinci-demo.$ext" \
  -vf "scale=960:-2:flags=lanczos,fps=30" -an -c:v libx264 -profile:v high \
  -pix_fmt yuv420p -crf 27 -preset slow -movflags +faststart public/video/bananavinci.mp4
ffmpeg -hide_banner -loglevel error -y -ss 0.2 -i public/video/bananavinci.mp4 -frames:v 1 /tmp/bananavinci-poster.png
node -e "require('sharp')('/tmp/bananavinci-poster.png').webp({quality:80}).toFile('public/video/bananavinci-poster.webp')"
ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 public/video/bananavinci.mp4
ls -l public/video
