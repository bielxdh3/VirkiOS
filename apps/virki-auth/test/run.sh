#!/bin/sh
# Runs the auth service tests in a throwaway copy (npm needs a writable node_modules).
set -e
cp -r /src /work && cd /work && npm ci --ignore-scripts >/dev/null 2>&1 && npm test
