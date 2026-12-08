#!/usr/bin/env bash
# Build cc65's assembler (ca65) and linker (ld65) as WebAssembly, using the
# official Emscripten Docker image. Output: src/cc65/wasm/{ca65,ld65}.{mjs,wasm}
#
# Usage: scripts/build-cc65.sh
set -euo pipefail

CC65_TAG=V2.19
EMSDK_IMAGE=emscripten/emsdk:4.0.10

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SRC="$ROOT/.cc65-src"
OUT="$ROOT/src/cc65/wasm"

if [ ! -d "$SRC" ]; then
  git clone --depth 1 --branch "$CC65_TAG" https://github.com/cc65/cc65.git "$SRC"
fi
mkdir -p "$OUT"

docker run --rm --platform linux/amd64 \
  -v "$SRC:/cc65:ro" \
  -v "$OUT:/out" \
  -w /cc65/src \
  "$EMSDK_IMAGE" \
  bash -euc '
    CFLAGS="-O2 -I common -w -DBUILD_ID='"$CC65_TAG"' -DCA65_INC=/asminc -DLD65_CFG=/cfg -DLD65_LIB=/lib -DLD65_OBJ=/lib"
    LDFLAGS="-sMODULARIZE=1 -sEXPORT_ES6=1 -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 \
      -sFORCE_FILESYSTEM=1 -sALLOW_MEMORY_GROWTH=1 -sENVIRONMENT=web,worker,node \
      -sEXPORTED_RUNTIME_METHODS=FS,callMain"
    for prog in ca65 ld65; do
      echo "building $prog"
      emcc $CFLAGS common/*.c $prog/*.c $LDFLAGS -sEXPORT_NAME=create_$prog -o /out/$prog.mjs
    done
  '

ls -l "$OUT"
