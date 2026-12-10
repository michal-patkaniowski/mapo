# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Use GitHub's private reporting:
**Security tab → Report a vulnerability**. If that is unavailable, email michal.patkaniowski@gmail.com.

Include what you found, how to reproduce it, and the impact you expect. You will get an acknowledgement within a few days.
This is a one-person project, so fixes are made on a best-effort basis; credit is given unless you prefer otherwise.

## Supported versions

Only the latest commit on `main`.

## What counts

Most relevant to this tool:

- **Injection in the generated page**: any way that text from a spec, a commit message, a file name or source code could be turned into running script or markup in the built HTML (the viewer is designed to insert such text only as text).
- **Path or command injection in the CLI**: for example a crafted `feature.json`, `config.json` or git data making `codematrix` read or write outside its data folder, or run something unexpected.
- Anything that makes the tool publish more than the user configured.

## A reminder about the output

The built HTML and `derived.json` contain source code, diffs and commit messages of the repository they describe.
That is by design, not a vulnerability. Treat them like the repository itself and do not publish them for a private codebase.
