#!/bin/bash
# Reihenfolge der Kandidaten: Idea-Map-Korpus (20 Fälle) plus echte Landingpages bei 40 000 und 12 000 Zeichen. Aus dem Repo-Wurzelordner starten.
B=docs/research/ax41-bench
for pair in "gemma4-e2b gemma-4-E2B-it-Q4_K_M.gguf" "lfm3-1.7b LFM3-1.7B-Q4_K_M.gguf" "lfm2.5-8b-a1b LFM2.5-8B-A1B-Q4_K_M.gguf" "qwen3.5-2b Qwen3.5-2B-Q4_K_M.gguf" "qwen3.5-4b Qwen3.5-4B-Q4_K_M.gguf"; do
  set -- $pair
  echo "################ $1"; $B/run-candidate.sh $1 $2 2>&1 | cut -c1-240; $B/run-real.sh $1 $2 2>&1 | cut -c1-240
done
