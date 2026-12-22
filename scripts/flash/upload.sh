#!/usr/bin/env bash
# Puts the rebuilds' long videos (media/games/**) on the CDN. A file already
# there at the same size is skipped.
#
#   scripts/flash/upload.sh [folder under media/games]
set -euo pipefail

cd "$(dirname "$0")/../.."
find "media/games/${1:-}" -type f | sort | while read -r file; do
	size=$(stat -c%s "$file")
	remote=$(curl -s -r 0-0 -D - -o /dev/null "https://cdn.brianschwabauer.com/$file" | tr -d '\r' |
		awk -F/ 'tolower($0) ~ /^content-range:/ {print $NF}')
	[ "$remote" = "$size" ] && continue
	case "$file" in
		*.mp4) type=video/mp4 ;;
		*.mp3) type=audio/mpeg ;;
		*.avif) type=image/avif ;;
		*.jpg) type=image/jpeg ;;
		*) echo "skipping $file"; continue ;;
	esac
	echo "uploading $file ($size bytes)"
	pnpm exec wrangler r2 object put "brianschwabauer/$file" --file="$file" \
		--content-type="$type" --cache-control="public, max-age=31536000" --remote </dev/null >/dev/null
done
