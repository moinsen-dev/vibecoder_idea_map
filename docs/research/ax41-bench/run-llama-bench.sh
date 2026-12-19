#!/bin/sh
# Auf dem AX41 als udi: misst pp (Prompt-Verarbeitung) und tg (Generierung) je Modell. Aufruf: ./run-llama-bench.sh THREADS modell1.gguf modell2.gguf ...
cd ~/ax41-llm-bench || exit 1
export LD_LIBRARY_PATH=$PWD/bin/llama-b13501
T=$1; shift
for m in "$@"; do
  echo "### $m  $(date -Is)  load: $(cut -d' ' -f1-3 /proc/loadavg)"
  nice -n 5 bin/llama-b13501/llama-bench -m models/$m -t $T -p 2048,6144 -n 128 -r 1 -o md 2>&1 | grep -v load_backend
done
