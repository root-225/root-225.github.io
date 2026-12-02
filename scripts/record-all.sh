#!/usr/bin/env bash
# Records raw promo clips (portrait, short GOP for frame-accurate seeking) and landscape loops.
set -u
cd "$(dirname "$0")/.."
B=http://localhost:4173
GOP=10 node scripts/record.mjs "$B/?autoplay=1" promo/clips/portfolio.mp4 1080 1920
for d in automobile restaurant pharmacie garage immobilier; do
  GOP=10 node scripts/record.mjs "$B/demos/$d/?autoplay=1" promo/clips/$d.mp4 1080 1920
  CRF=30 node scripts/record.mjs "$B/demos/$d/?autoplay=1" public/demos-assets/videos/$d-loop.mp4 1280 720 12
  ffmpeg -v error -y -ss 9 -i public/demos-assets/videos/$d-loop.mp4 -frames:v 1 -q:v 4 public/demos-assets/thumbs/$d.jpg
done
echo ALL_DONE
