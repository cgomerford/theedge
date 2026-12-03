#!/bin/bash
# Runs a pipeline script inside venv-xsit. xgboost needs an OpenMP library (libomp); this machine has none on the usual path, so the copy bundled inside scikit-learn is used.
#   bash pipeline/run.sh pipeline/ingest.py --seasons 2025
cd "$(dirname "$0")/.."
export DYLD_FALLBACK_LIBRARY_PATH="$PWD/venv-xsit/lib/python3.14/site-packages/sklearn/.dylibs:$DYLD_FALLBACK_LIBRARY_PATH"
exec ./venv-xsit/bin/python "$@"
