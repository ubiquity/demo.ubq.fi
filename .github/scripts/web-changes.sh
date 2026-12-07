#!/usr/bin/env bash
set -euo pipefail

changed_files=$(mktemp)
trap 'rm -f "$changed_files"' EXIT

# NUL delimiters preserve unusual paths. Disabling rename detection checks both paths.
if ! git diff --no-renames --name-only -z "$1...$2" -- > "$changed_files"; then
  echo 'Could not compare pull request commits. Running web checks.' >&2
  echo 'code=true' >> "$GITHUB_OUTPUT"
  exit 0
fi

code=false
while IFS= read -r -d '' path; do
  case "$path" in
    README.md|ci-optimization-report.md|docs/*.md|.github/CODEOWNERS|.github/pull_request_template.md|\
    contracts/*|foundry.toml|remappings.txt|utils/select-test-repos.sh)
      ;;
    *)
      code=true
      break
      ;;
  esac
done < "$changed_files"

echo "code=$code" >> "$GITHUB_OUTPUT"
