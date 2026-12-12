#!/usr/bin/env bash
# Rebuilds the placeholder voice in audio/ (one MP3 per letter name).
# Needs: espeak-ng, mbrola, mbrola-hb2 (Hebrew female voice), ffmpeg.
#   sudo apt-get install espeak-ng mbrola mbrola-hb2 ffmpeg
# The names are given as phonemes (tools/phonemes.txt) because espeak-ng
# misreads Hebrew letter names written in letters.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
while read -r id ph; do
  [ -z "$id" ] && continue
  espeak-ng -v mb-hb2 -s 100 -q --pho "[[$ph]]" < /dev/null \
    | sed 's#^l/#l#' > "$tmp/$id.pho"
  mbrola -e /usr/share/mbrola/hb2/hb2 "$tmp/$id.pho" "$tmp/$id.wav" < /dev/null
  ffmpeg -nostdin -loglevel error -y -i "$tmp/$id.wav" \
    -af "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,adelay=60,apad=pad_dur=0.12,loudnorm=I=-16:TP=-1.5" \
    -ac 1 -ar 22050 -b:a 48k "audio/$id.mp3"
  echo "audio/$id.mp3"
done < tools/phonemes.txt
