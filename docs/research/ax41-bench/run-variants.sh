#!/bin/bash
# Varianten auf den echten Seiten (nur 12 000 Zeichen): Ideen-Obergrenze, Ausgabegrenze, spekulative Dekodierung, anderes Modell.
B=docs/research/ax41-bench
export LIMITS=12000
IDEAS_MAX=3 MAXTOK=800 $B/run-real.sh gemma4-e2b-ideas3 gemma-4-E2B-it-Q4_K_M.gguf 2>&1 | cut -c1-240
$B/run-real.sh qwen3.5-4b-spec-draft Qwen3.5-4B-Q4_K_M.gguf -md models/Qwen3.5-0.8B-Q4_K_M.gguf --spec-type draft-simple --spec-draft-n-max 4 2>&1 | cut -c1-240
$B/run-real.sh qwen3.5-4b-spec-ngram Qwen3.5-4B-Q4_K_M.gguf --spec-type ngram-mod --spec-ngram-mod-n-match 12 --spec-ngram-mod-n-min 8 --spec-ngram-mod-n-max 32 2>&1 | cut -c1-240
$B/run-real.sh gemma4-e4b gemma-4-E4B-it-Q4_K_M.gguf 2>&1 | cut -c1-240
