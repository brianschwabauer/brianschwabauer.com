#!/usr/bin/env bash
# Builds static/pickvid/ from the original PhoneGap app and its promo video.
#
#   scripts/flash/build-pickvid.sh <app dir> <promo's "App Pictures for Trailer">
#
# Leave js/s3uploader-unsecured.js and config*.xml on the server: they hold keys.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source "$here/media.sh"
app="$1" photos="$2" out="$here/../../static/pickvid"
mkdir -p "$out"

for person in brian:BrianSchwabauer chris:ChrisBuynak sara:SaraMantooth stephanie:Stephanie; do
	for i in 1 2 3 4 5 6; do
		picture "$photos/${person#*:}_$i.jpg" "$out/${person%:*}-$i.avif"
	done
done
picture "$app/img/PickVidLogo.png" "$out/logo.avif" 600
picture "$app/img/PickVidFullScreenLogo.jpg" "$out/title.avif"
cp "$app/fonts/pacifico-webfont.woff" "$out/pacifico.woff"
cp "$app/fonts/lato-reg-webfont.woff" "$out/lato.woff"
ffmpeg -nostdin -hide_banner -loglevel error -y -i "$app/audio/01_Action_60.mp3" -map 0:a -map_metadata -1 -c:a libmp3lame -b:a 112k "$out/action.mp3"
# The app flipped through every second frame at 12.5 a second; all of them at 25 is the same speed.
frames="$(mktemp --suffix=.mkv)"
ffmpeg -nostdin -hide_banner -loglevel error -y -framerate 25 -i "$app/vid/sequence/EarthExplosion_%05d.jpg" -c:v copy "$frames"
clip "$frames" "$out/explosion"
unlink "$frames"
