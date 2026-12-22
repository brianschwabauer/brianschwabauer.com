#!/usr/bin/env bash
# Builds static/games/<slug>/ for the Flash rebuilds from the original movies.
#
#   scripts/flash/build.sh <bear|hirons|flava|treasure|ksms> <dir with the originals> <ffdec export dir>
#
# The originals live on schwabserver. The FFDec folder is the output of
#   ffdec-cli -export image,sound,movie <dir> <movie.swf>
# (treasure is a DVD and has none: pass any path).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source "$here/media.sh"
games="$here/../../static/games"
which="$1" src="$2" dump="$3"

pictures() {
	local out="$1"
	for file in "$dump"/images/*; do
		local name
		name="$(basename "$file")"
		picture "$file" "$out/${name%.*}.avif" "${2:-}"
	done
}

case "$which" in
	bear)
		out="$games/bear-bus-bash"
		mkdir -p "$out"
		# The two scrolling tree lines are 1500-frame tweens of one drawing at a
		# steady speed, so the game moves them itself.
		node "$here/swf-export.mjs" "$src/BearBusBash.swf" "$out/movie.json" \
			--images "$dump/images" --fonts 1 --keep "bearLineBus,BoostBar,BusStop,buttonIcons,PauseButton,CloudSymbols,InGameInstructions,LockSymbol,MENU_Achievements,MENU_Driver,MENU_Instructions,MENU_Level,MENU_Lose,MENU_main,MENU_Win,menuBGVideo,menuLogoVideo,miniMapBG,myTransition,newObstacles,PauseScreen,RoadLine,RoadSignLeft,RoadSignRight,Scenery,SkyBG,WarningText,WarningTextBoost,GradientMask,GradientMaskRight,9"
		pictures "$out" 1200
		clip "$dump/movies/109.flv" "$out/menu"
		alpha_clip "$dump/movies/107.flv" "$out/logo"
		alpha_clip "$dump/movies/95.flv" "$out/transition"
		alpha_clip "$dump/movies/37.flv" "$out/sign-right"
		alpha_clip "$dump/movies/39.flv" "$out/sign-left"
		cp "$src/Music/"BearBusBash_Music*.mp3 "$out/"
		for i in 1 2 3 4 5 6 7 MENU; do mv "$out/BearBusBash_Music$i.mp3" "$out/music-${i,,}.mp3"; done
		cp "$src/SoundEffects/CoinSoundEffect.mp3" "$out/coin.mp3"
		cp "$src/SoundEffects/carHit.mp3" "$out/hit.mp3"
		cp "$src/SoundEffects/Turbo.mp3" "$out/turbo.mp3"
		cp "$src/SoundEffects/BearBusBashTransition.mp3" "$out/transition.mp3"
		;;
	hirons)
		out="$games/scott-hirons-experience"
		mkdir -p "$out"
		node "$here/swf-export.mjs" "$src/shexperience.swf" "$out/movie.json" \
			--root --images "$dump/images"
		pictures "$out" 1600
		clip "$src/introvid2.flv" "$out/intro"
		cp "$dump/sounds/20.mp3" "$out/menu.mp3"
		cp "$dump/sounds/153.mp3" "$out/game.mp3"
		;;
	flava)
		out="$games/flava-g"
		mkdir -p "$out"
		node "$here/swf-export.mjs" "$src/flavaggame.swf" "$out/movie.json" --root --images "$dump/images"
		pictures "$out"
		clip "$dump/movies/7.flv" "$out/stage"
		clip "$dump/movies/24.flv" "$out/stage-open"
		alpha_clip "$dump/movies/49.flv" "$out/opening"
		alpha_clip "$dump/movies/95.flv" "$out/closing"
		moves=(cardriver flavagdance handstand irish jerk stankyleg thriller weird)
		for i in "${!moves[@]}"; do
			alpha_clip "$dump/movies/$((27 + i * 2)).flv" "$out/${moves[$i]}"
		done
		# The two long ones are streamed from the CDN: upload.sh puts them there.
		streamed="$here/../../media/games/flava-g"
		mkdir -p "$streamed"
		alpha_clip "$src/wholesong1.flv" "$streamed/wholesong" null 4
		clip "$src/dodaflavag.flv" "$streamed/dodaflavag" null 3
		songs=(chosenone dodaflavag tupelo tributetothepeople)
		files=(TheChosenOne DoDaFlavaG TuPelo TributetothePeople)
		for i in "${!songs[@]}"; do
			ffmpeg -hide_banner -loglevel error -y -i "$src/../${files[$i]}.mp3" -map 0:a -map_metadata -1 -c:a libmp3lame -b:a 112k "$out/${songs[$i]}.mp3"
		done
		;;
	treasure)
		# Not Flash: a branching film authored as a DVD, one title per scene.
		# <dir> is its VIDEO_TS folder. The pillarbox is cropped off.
		out="$here/../../media/games/search-for-the-treasure"
		mkdir -p "$out"
		for i in $(seq -w 1 58); do
			clip "$src/VTS_${i}_1.VOB" "$out/$i" "crop=656:480:32:0,scale=640:480" 1
		done
		;;
	ksms)
		# A website made in Flash Catalyst: src/lib/ksms/ rebuilds the pages, so
		# only its pictures and videos come from here. <dir> is the folder with
		# "_Final Website Code" in it.
		out="$here/../../static/ksms"
		videos="$here/../../media/games/ksms"
		mkdir -p "$out/thumbs" "$videos"
		final="$src/_Final Website Code/assets/media"
		older="$src/ksmswebsite simple 10/deploy-to-web/assets/media"
		loops="$src/ksmswebsite simple 2/deploy-to-web/assets/media"
		while read -r name image; do
			picture "$(echo "$dump"/images/*_components."$image"__embed*)" "$out/$name.avif"
		done <"$here/ksms-pictures.txt"
		picture "$dump/images/122.png" "$out/feature-rps.avif"
		for sponsor in innovadex:751 cinzettis:721 hy-vee:801 last-tangle:731 trip-mate:761 ubc:781 smith-boucher:811 best-buy:831 rosatis:851 sonic:741 chipotle:771 applebees:791 chick-fil-a:821 firstwatch:841 spin:861; do
			picture "$(echo "$dump"/images/*_Image"${sponsor#*:}"_*)" "$out/sponsor-${sponsor%:*}.avif"
		done
		magick "$dump/images/122.png" -crop 400x270+148+0 +repage -background '#cfe0e4' -flatten -resize 225x /tmp/ksms-rps.png
		picture /tmp/ksms-rps.png "$out/extras-rps.avif"
		clip "$final/ksmsintro.flv" "$out/intro"
		ffmpeg -nostdin -hide_banner -loglevel error -y -ss 18 -i "$final/ksmsintro.flv" -frames:v 1 /tmp/ksms-intro.png
		picture /tmp/ksms-intro.png "$out/intro.avif"
		SILENT=1 clip "$final/ksmsbg.flv" "$out/background" "fps=15" 6
		SILENT=1 clip "$loops/videosbutton.flv" "$out/button-shows" "scale=170:118" 2
		SILENT=1 clip "$loops/extrasbutton.flv" "$out/button-extras" "scale=170:118" 2
		SILENT=1 clip "$src/menu video thumbnails/hallviewthumbnail.mov" "$out/button-hallview" "scale=240:160,fps=15" 6
		SILENT=1 clip "$src/menu video thumbnails/live broadcast clips.mp4" "$out/button-live" "scale=240:160,fps=15" 6
		while IFS=$'\t' read -r name file; do
			from="$final/$file"
			[ -f "$from" ] || from="$older/$file"
			H264_ONLY=1 clip "$from" "$videos/$name" "scale='min(720,iw)':'min(480,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2" 2
		done <"$here/ksms-videos.txt"
		# The site's own copy was a placeholder; the real trailer is already on the CDN.
		H264_ONLY=1 clip "https://cdn.brianschwabauer.com/media/2011-04-15_block_party_trailer/master.m3u8" "$videos/block-party" null 2
		;;
esac
du -sh "$out"
