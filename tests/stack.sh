#!/bin/sh
# Code that is nested to the limit must fit in the 2 MB of a small thread.
set -eu
cd "$(git rev-parse --show-toplevel)"
ulimit -s 2048
blood test . --release -k "too deep"
