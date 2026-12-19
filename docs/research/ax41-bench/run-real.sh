#!/bin/bash
# Echte Landingpages (fixtures/real-pages.json, Produktions-Extraktor) je Kandidat: Ende-zu-Ende-Zeit je Seite bei 40 000 und 12 000 Zeichen.
# Aufruf aus dem Repo-Wurzelordner: docs/research/ax41-bench/run-real.sh <name> <gguf> [extra-llama-server-args]
set -u
NAME=$1; GGUF=$2; shift 2; EXTRA="$*"
HOST=udi@ubuntu-resolute-latest-amd64-base
OUT=docs/research/ax41-bench/results
for i in $(seq 1 240); do
  IDLE=$(ssh $HOST "vmstat 1 5 | tail -4 | awk '{s+=\$15} END{printf \"%d\", s/NR}'")
  [ "${IDLE:-0}" -ge 80 ] && break; echo "warte: Server nicht ruhig (idle ${IDLE}%)"; sleep 30
done
echo "start real $NAME $(date '+%H:%M:%S') idle=${IDLE}%"
export LLAMA_KEY=$(openssl rand -hex 16)
ssh $HOST "export LLAMA_API_KEY=$LLAMA_KEY; cd ~/ax41-llm-bench; export LD_LIBRARY_PATH=\$PWD/bin/llama-b13501; nohup nice -n 5 bin/llama-b13501/llama-server -m models/$GGUF -t 6 -c 16384 -np 1 --host 100.84.254.40 --port 18090 --jinja --no-webui $EXTRA > logs/server-real-$NAME.log 2>&1 & echo \$! > logs/server-real.pid"
for i in $(seq 1 90); do curl -sf http://100.84.254.40:18090/health >/dev/null 2>&1 && break; sleep 2; done
for LIM in ${LIMITS:-40000 12000}; do
  rm -f $OUT/$NAME.real$LIM.timings.jsonl
  SHIM_LOG=$OUT/$NAME.real$LIM.timings.jsonl node docs/research/ax41-bench/shim.mjs 11436 http://100.84.254.40:18090 $NAME & SHIM=$!
  sleep 1
  echo "== real pages $NAME limit=$LIM"
  FIXTURE=real-pages.json CHAR_LIMIT=$LIM OLLAMA_URL=http://127.0.0.1:11436 OLLAMA_MODEL=$NAME AI_TIMEOUT_MS=90000 npx tsx docs/research/ax41-bench/bench-long.ts | tee $OUT/$NAME.real$LIM.jsonl
  kill $SHIM; sleep 1
done
ssh $HOST 'kill $(cat ~/ax41-llm-bench/logs/server-real.pid)'
