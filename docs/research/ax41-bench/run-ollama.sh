#!/bin/bash
# Eigener Ollama-Container (Port 11500, Tailnet-IP, --cpus 6) mit Modell; Korpus unverändert, echte Seiten über Shim-Durchleitung mit IDEAS_MAX/MAXTOK.
# Aufruf aus dem Repo-Wurzelordner: docs/research/ax41-bench/run-ollama.sh <modellname-im-ollama> <label> [IDEAS_MAX MAXTOK]
set -u
M=$1; L=$2; export IDEAS_MAX=${3:-} MAXTOK=${4:-}; [ -z "$IDEAS_MAX" ] && unset IDEAS_MAX; [ -z "$MAXTOK" ] && unset MAXTOK
HOST=udi@ubuntu-resolute-latest-amd64-base; OUT=docs/research/ax41-bench/results
ssh $HOST 'docker start ax41bench-ollama >/dev/null'; sleep 4
ssh $HOST "docker exec ax41bench-ollama ollama stop $M" >/dev/null 2>&1
echo "== korpus (App-Parameter unverändert) $L"
OLLAMA_URL=http://100.84.254.40:11500 OLLAMA_MODEL=$M AI_TIMEOUT_MS=90000 npm run -s ai:eval > $OUT/ollama-$L.corpus.json 2>/dev/null
python3 -c "
import json;d=json.load(open('$OUT/ollama-$L.corpus.json'));print('korpus',d['matched'],'/',d['total']);[print(' FAIL',r['id'],r['actual'][:60]) for r in d['results'] if not r['valid']]"
ssh $HOST "docker exec ax41bench-ollama ollama stop $M" >/dev/null 2>&1
rm -f $OUT/ollama-$L.real12000.timings.jsonl
PASS=ollama SHIM_LOG=$OUT/ollama-$L.real12000.timings.jsonl node docs/research/ax41-bench/shim.mjs 11437 http://100.84.254.40:11500 $M & SHIM=$!
sleep 1
echo "== echte Seiten 12000 $L (IDEAS_MAX=${IDEAS_MAX:-}, MAXTOK=${MAXTOK:-})"
FIXTURE=real-pages.json CHAR_LIMIT=12000 OLLAMA_URL=http://127.0.0.1:11437 OLLAMA_MODEL=$M AI_TIMEOUT_MS=90000 npx tsx docs/research/ax41-bench/bench-long.ts | tee $OUT/ollama-$L.real12000.jsonl | cut -c1-170
ssh $HOST 'docker exec ax41bench-ollama ollama ps'; kill $SHIM
