#!/bin/bash
# Kalte Messung: je Lauf ein frisch gestarteter Server und nur EINE Zeichengrenze, damit kein Prompt-Cache früherer Läufe dieselben Seiten beschleunigt.
B=docs/research/ax41-bench
LIMITS=12000 IDEAS_MAX=3 MAXTOK=800 $B/run-real.sh cold-gemma4-e2b-ideas3 gemma-4-E2B-it-Q4_K_M.gguf 2>&1 | cut -c1-240
LIMITS=12000 $B/run-real.sh cold-qwen3.5-4b Qwen3.5-4B-Q4_K_M.gguf 2>&1 | cut -c1-240
LIMITS=40000 IDEAS_MAX=3 MAXTOK=800 $B/run-real.sh cold-gemma4-e2b-ideas3 gemma-4-E2B-it-Q4_K_M.gguf 2>&1 | cut -c1-240
LIMITS=12000 IDEAS_MAX=1 MAXTOK=500 $B/run-real.sh cold-gemma4-e2b-ideas1 gemma-4-E2B-it-Q4_K_M.gguf 2>&1 | cut -c1-240
