#!/usr/bin/env bash
# Turns your own recordings into the files the game uses.
# Put the phone recordings in one folder, named by letter id
# (alef.m4a, bet.m4a ... any format ffmpeg reads), then run:
#   tools/convert-recordings.sh path/to/folder
# Each file is trimmed of silence, evened out in loudness and saved as audio/<id>.mp3.
set -euo pipefail
src="${1:?usage: $0 <folder with recordings>}"
cd "$(dirname "$0")/.."
shopt -s nullglob
for f in "$src"/*; do
  id="$(basename "${f%.*}")"
  if ! grep -q "^$id " tools/phonemes.txt; then
    echo "skip $f (unknown letter id '$id')"; continue
  fi
  ffmpeg -nostdin -loglevel error -y -i "$f" \
    -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,adelay=60,apad=pad_dur=0.12,loudnorm=I=-16:TP=-1.5" \
    -ac 1 -ar 22050 -b:a 64k "audio/$id.mp3"
  echo "audio/$id.mp3  <-  $f"
done
