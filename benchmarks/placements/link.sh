#!/bin/sh
# Links as clang does, and keeps the objects and the arguments in $KEEP for benchmarks/placements/run.mjs.
for argument in "$@"; do
  case $argument in
    @*)
      rm -rf "$KEEP" && mkdir -p "$KEEP"
      cp "${argument#@}" "$KEEP/inputs"
      printf '%s\n' "$@" > "$KEEP/arguments"
      i=0
      tr -d "\"'" < "$KEEP/inputs" | tr ' ' '\n' | while read -r file; do
        if [ -f "$file" ]; then cp "$file" "$KEEP/$i.o"; i=$((i + 1)); fi
      done
      ;;
  esac
done
exec clang "$@"
