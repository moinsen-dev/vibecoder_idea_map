#!/bin/bash
# Mac-Seite: startet llama-server auf dem AX41 (nur als udi, Tailnet-IP, Port 18090, mit zufälligem API-Key; SSH-Portweiterleitung ist dort gesperrt),
# übersetzt per shim.mjs die Ollama-API und lässt den Idea-Map-Korpus (npm run ai:eval) plus die Langtext-Fälle laufen.
# Aufruf aus dem Repo-Wurzelordner: docs/research/ax41-bench/run-candidate.sh <name> <gguf> [extra-llama-server-args]
set -u
NAME=$1; GGUF=$2; shift 2; EXTRA="$*"
HOST=udi@ubuntu-resolute-latest-amd64-base
OUT=docs/research/ax41-bench/results; mkdir -p $OUT
# Messung nur im ruhigen Fenster: Mittelwert der CPU-Leerlaufzeit (5 s) muss > 80 % sein, sonst warten (max. 60 Min).
for i in $(seq 1 120); do
  IDLE=$(ssh $HOST "vmstat 1 5 | tail -4 | awk '{s+=\$15} END{printf \"%d\", s/NR}'")
  [ "${IDLE:-0}" -ge 80 ] && break; echo "warte: Server nicht ruhig (idle ${IDLE}%)"; sleep 30
done
echo "start $NAME $(date '+%H:%M:%S') idle=${IDLE}% load=$(ssh $HOST 'cut -d" " -f1-3 /proc/loadavg')"
export LLAMA_KEY=${LLAMA_KEY:-$(openssl rand -hex 16)}
ssh $HOST "export LLAMA_API_KEY=$LLAMA_KEY; cd ~/ax41-llm-bench; export LD_LIBRARY_PATH=\$PWD/bin/llama-b13501; nohup nice -n 5 bin/llama-b13501/llama-server -m models/$GGUF -t 6 -c 16384 -np 1 --host 100.84.254.40 --port 18090 --jinja --no-webui $EXTRA > logs/server-$NAME.log 2>&1 & echo \$! > logs/server.pid"
for i in $(seq 1 90); do curl -sf http://100.84.254.40:18090/health >/dev/null 2>&1 && break; sleep 2; done
SHIM_LOG=$OUT/$NAME.timings.jsonl node docs/research/ax41-bench/shim.mjs 11435 http://100.84.254.40:18090 $NAME & SHIM=$!
sleep 1
rm -f $OUT/$NAME.timings.jsonl
echo "== korpus $NAME $(date '+%H:%M:%S')"
OLLAMA_URL=http://127.0.0.1:11435 OLLAMA_MODEL=$NAME AI_TIMEOUT_MS=90000 npm run -s ai:eval > $OUT/$NAME.corpus.json 2> $OUT/$NAME.corpus.err
python3 -c "
import json;d=json.load(open('$OUT/$NAME.corpus.json'));print('korpus',d['matched'],'/',d['total']);[print('  FAIL',r['id'],r['actual']) for r in d['results'] if not r['valid']]"
echo "ende load=$(ssh $HOST 'cut -d" " -f1-3 /proc/loadavg')"
ssh $HOST 'P=$(cat ~/ax41-llm-bench/logs/server.pid); grep -E "VmHWM|VmRSS" /proc/$P/status; kill $P' | tee $OUT/$NAME.mem.txt
kill $SHIM 2>/dev/null; sleep 2
