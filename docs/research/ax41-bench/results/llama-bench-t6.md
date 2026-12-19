### LFM3-1.7B-Q4_K_M.gguf  2026-12-19T10:54:14+01:00  load: 1.83 4.27 7.39
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| lfm3 1.7B Q4_K - Medium        |   1.02 GiB |     1.73 B | CPU        |       6 |          pp2048 |        145.60 ± 0.00 |
| lfm3 1.7B Q4_K - Medium        |   1.02 GiB |     1.73 B | CPU        |       6 |          pp6144 |        135.04 ± 0.00 |
| lfm3 1.7B Q4_K - Medium        |   1.02 GiB |     1.73 B | CPU        |       6 |           tg128 |         26.01 ± 0.00 |

build: 76559a2ae (13501)
### Qwen3.5-2B-Q4_K_M.gguf  2026-12-19T10:56:20+01:00  load: 7.33 5.60 7.48
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| qwen35 2B Q4_K - Medium        |   1.18 GiB |     1.88 B | CPU        |       6 |          pp2048 |        127.59 ± 0.00 |
| qwen35 2B Q4_K - Medium        |   1.18 GiB |     1.88 B | CPU        |       6 |          pp6144 |        120.20 ± 0.00 |
| qwen35 2B Q4_K - Medium        |   1.18 GiB |     1.88 B | CPU        |       6 |           tg128 |         20.32 ± 0.00 |

build: 76559a2ae (13501)
### gemma-4-E2B-it-Q4_K_M.gguf  2026-12-19T10:58:42+01:00  load: 8.89 6.96 7.72
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| gemma4 E2B Q4_K - Medium       |   2.88 GiB |     4.65 B | CPU        |       6 |          pp2048 |        251.08 ± 0.00 |
| gemma4 E2B Q4_K - Medium       |   2.88 GiB |     4.65 B | CPU        |       6 |          pp6144 |        232.24 ± 0.00 |
| gemma4 E2B Q4_K - Medium       |   2.88 GiB |     4.65 B | CPU        |       6 |           tg128 |         17.90 ± 0.00 |

build: 76559a2ae (13501)
### granite-4.2-3b-Q4_K_M.gguf  2026-12-19T11:00:04+01:00  load: 8.75 7.31 7.78
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| granite 3B Q4_K - Medium       |   2.09 GiB |     3.66 B | CPU        |       6 |          pp2048 |         52.43 ± 0.00 |
| granite 3B Q4_K - Medium       |   2.09 GiB |     3.66 B | CPU        |       6 |          pp6144 |         41.39 ± 0.00 |
| granite 3B Q4_K - Medium       |   2.09 GiB |     3.66 B | CPU        |       6 |           tg128 |         13.31 ± 0.00 |

build: 76559a2ae (13501)
### Qwen3.5-4B-Q4_K_M.gguf  2026-12-19T11:06:32+01:00  load: 12.25 9.41 8.53
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| qwen35 4B Q4_K - Medium        |   2.54 GiB |     4.21 B | CPU        |       6 |          pp2048 |         56.37 ± 0.00 |
| qwen35 4B Q4_K - Medium        |   2.54 GiB |     4.21 B | CPU        |       6 |          pp6144 |         52.92 ± 0.00 |
| qwen35 4B Q4_K - Medium        |   2.54 GiB |     4.21 B | CPU        |       6 |           tg128 |          9.68 ± 0.00 |

build: 76559a2ae (13501)
### LFM2.5-8B-A1B-Q4_K_M.gguf  2026-12-19T11:11:55+01:00  load: 8.49 8.89 8.55
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| lfm2moe 8B.A1B Q4_K - Medium   |   4.79 GiB |     8.47 B | CPU        |       6 |          pp2048 |        113.33 ± 0.00 |
| lfm2moe 8B.A1B Q4_K - Medium   |   4.79 GiB |     8.47 B | CPU        |       6 |          pp6144 |        105.96 ± 0.00 |
| lfm2moe 8B.A1B Q4_K - Medium   |   4.79 GiB |     8.47 B | CPU        |       6 |           tg128 |         27.23 ± 0.00 |

build: 76559a2ae (13501)
### gemma-4-26B-A4B-it-UD-Q4_K_M.gguf  2026-12-19T11:14:54+01:00  load: 7.42 8.13 8.30
| model                          |       size |     params | backend    | threads |            test |                  t/s |
| ------------------------------ | ---------: | ---------: | ---------- | ------: | --------------: | -------------------: |
| gemma4 26B.A4B Q4_K - Medium   |  15.77 GiB |    25.23 B | CPU        |       6 |          pp2048 |         38.98 ± 0.00 |
| gemma4 26B.A4B Q4_K - Medium   |  15.77 GiB |    25.23 B | CPU        |       6 |          pp6144 |         36.80 ± 0.00 |
| gemma4 26B.A4B Q4_K - Medium   |  15.77 GiB |    25.23 B | CPU        |       6 |           tg128 |          8.25 ± 0.00 |

build: 76559a2ae (13501)
