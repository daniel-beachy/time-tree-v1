#!/bin/bash
# Which project may this run take? Prints STOP, or the free projects in order.
# NOW (epoch seconds) and ROOT can be set for tests.
now=${NOW:-$(date -u +%s)}
start=1798304400   # 2026-12-26 17:00 UTC
end=1798909200     # 2027-01-02 17:00 UTC
if [ "$now" -lt "$start" ] || [ "$now" -ge "$end" ]; then echo "STOP: outside the work week"; exit 0; fi
epoch() { date -u -d "$1" +%s 2>/dev/null || date -u -j -f '%Y-%m-%d %H:%M' "$1" +%s 2>/dev/null || echo 0; }
active=0; free=""
for r in time-tree-v1 nfl-hub gospels-explorer-v1 finance-hub travel-hub daniel-beachy.github.io claude-hub fly-brain-sim genome-hub game-pass-companion-v1; do
  d=""
  for c in "${ROOT:-.}/$r" "./$r" "../$r" "/home/user/$r" "/workspace/$r"; do [ -d "$c/.git" ] && { d=$c; break; }; done
  [ -z "$d" ] && { echo "MISSING: $r"; continue; }
  b=main; [ "$r" = time-tree-v1 ] && b=human-story
  git -C "$d" fetch -q origin "+refs/heads/$b:refs/remotes/origin/$b" || { echo "FETCH FAILED: $r"; continue; }
  # Only event lines count: dated notes under "For the owner" must not hide a lock.
  last=$(git -C "$d" show "origin/$b:docs/cruise-log.md" | sed 's/^[-* ]*//' | grep -iE '^20[0-9]{2}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}[^|]*\| *(lock|done|blocked|start|end) *(\||$)' | sort -s -k1,2 | tail -1)
  age=$(( (now - $(epoch "${last:0:16}")) / 60 ))
  if echo "$last" | grep -qiE '\| *lock *(\||$)' && [ "$age" -lt 180 ] && [ "$age" -gt -30 ]; then
    active=$((active+1)); echo "BUSY: $r | $last"
  else
    free="$free
FREE: $r | $d | branch $b | last: ${last:-none}"
  fi
done
if [ "$active" -ge 2 ]; then echo "STOP: two runs are already working"; exit 0; fi
echo "$free"
