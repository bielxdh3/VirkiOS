#!/usr/bin/env python3
"""Fail when a portal or sub-app Dockerfile uses an unpinned base image."""
import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
VARIABLE = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*)")
DIGEST = re.compile(r"@sha256:[0-9a-f]{64}$", re.IGNORECASE)


def resolve(reference, arguments):
    for _ in range(10):
        expanded = VARIABLE.sub(
            lambda match: arguments.get(match.group(1) or match.group(2), match.group(0)),
            reference,
        )
        if expanded == reference:
            return expanded
        reference = expanded
    return reference


def main():
    dockerfiles = [ROOT / "app" / "Dockerfile"]
    dockerfiles.extend(sorted((ROOT / "apps").glob("*" + "/Dockerfile")))
    failures = []
    references = 0

    for dockerfile in dockerfiles:
        if not dockerfile.is_file():
            failures.append(f"{dockerfile.relative_to(ROOT)}: Dockerfile is missing")
            continue

        arguments = {}
        saw_from = False
        for number, line in enumerate(dockerfile.read_text(encoding="utf-8").splitlines(), 1):
            parts = line.strip().split()
            if not parts:
                continue
            instruction = parts[0].upper()
            if instruction == "ARG" and not saw_from and len(parts) > 1 and "=" in parts[1]:
                name, value = parts[1].split("=", 1)
                arguments[name] = value
            elif instruction == "FROM":
                saw_from = True
                index = 1
                while index < len(parts) and parts[index].startswith("--"):
                    index += 1
                if index >= len(parts):
                    failures.append(f"{dockerfile.relative_to(ROOT)}:{number}: FROM has no image reference")
                    continue
                reference = resolve(parts[index], arguments)
                references += 1
                if not DIGEST.search(reference):
                    failures.append(
                        f"{dockerfile.relative_to(ROOT)}:{number}: FROM image is not digest-pinned: {reference}"
                    )

    for failure in failures:
        print(f"FAIL {failure}")
    if failures:
        print(f"{len(failures)} unpinned or invalid FROM reference(s)")
        return 1
    print(f"all {references} FROM references in {len(dockerfiles)} Dockerfiles are digest-pinned")
    return 0


if __name__ == "__main__":
    sys.exit(main())
