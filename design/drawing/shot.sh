cd "$(dirname "$0")"; D=$(cygpath -m "$PWD"); mkdir -p out
one(){  "/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --user-data-dir="$D/prof-$1" --allow-file-access-from-files --hide-scrollbars --window-size=1440,900 --screenshot="$D/out/$1.png" "file:///$D/f.html#$1" >/dev/null 2>&1; rm -rf "prof-$1"; }
n=0; for f in "$@"; do one $f & n=$((n+1)); [ $((n%6)) = 0 ] && wait; done; wait; ls out
