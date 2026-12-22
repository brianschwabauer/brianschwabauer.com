#!/usr/bin/env bash
# Media helpers for the Flash rebuilds, sourced by build.sh.

# picture <in> <out.avif> [max width]: a bitmap, transparency kept.
picture() {
	local in="$1" out="$2" max="${3:-}"
	local tmp
	tmp="$(mktemp --suffix=.png)"
	if [ -n "$max" ]; then magick "$in" -resize "${max}x>" "PNG32:$tmp"; else magick "$in" "PNG32:$tmp"; fi
	avifenc -q 62 --qalpha 80 -s 4 -y 420 "$tmp" "$out" >/dev/null
	unlink "$tmp"
}

# clip <in> <out basename> [filter] [crf shift]: a video without transparency,
# as <out>-av1.mp4 and <out>-h264.mp4. Sound is kept when there is any, unless
# SILENT is set. With H264_ONLY it is a single <out>.mp4.
clip() {
	local in="$1" out="$2" filter="${3:-null}" shift="${4:-0}"
	encode "$in" "$out" "[0:v]$filter,setsar=1,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]" "$shift"
}

# alpha_clip <in> <out basename> [filter] [crf shift]: a video with
# transparency, its matte stacked underneath (see src/lib/games/alpha-video.ts).
alpha_clip() {
	local in="$1" out="$2" filter="${3:-null}" shift="${4:-0}"
	encode "$in" "$out" "[0:v]$filter,setsar=1,format=yuva444p,split[a][b];[b]alphaextract,format=yuv444p[m];[a]format=yuv444p[c];[c][m]vstack,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]" "$shift"
}

encode() {
	local in="$1" out="$2" graph="$3" shift="$4"
	local tags=(-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv)
	local sound=(-map '0:a?' -c:a aac -b:a 112k -ac 2 -ar 44100)
	[ -n "${SILENT:-}" ] && sound=(-an)
	if [ -n "${H264_ONLY:-}" ]; then
		ffmpeg -nostdin -hide_banner -loglevel error -y -i "$in" -filter_complex "$graph" -map '[v]' "${sound[@]}" \
			-c:v libx264 -preset slow -crf $((25 + shift)) -g 120 "${tags[@]}" -movflags +faststart "$out.mp4"
		return
	fi
	ffmpeg -nostdin -hide_banner -loglevel error -y -i "$in" -filter_complex "$graph" -map '[v]' "${sound[@]}" \
		-c:v libsvtav1 -preset 4 -crf $((36 + shift)) -g 60 "${tags[@]}" -movflags +faststart "$out-av1.mp4"
	ffmpeg -nostdin -hide_banner -loglevel error -y -i "$in" -filter_complex "$graph" -map '[v]' "${sound[@]}" \
		-c:v libx264 -preset slower -crf $((25 + shift)) -g 60 "${tags[@]}" -movflags +faststart "$out-h264.mp4"
}
