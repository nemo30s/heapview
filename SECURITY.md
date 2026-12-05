# Security policy

Heapview is a static site: the C++ runs as WebAssembly in the reader's browser and nothing is sent to
a server. The most likely issues are in the build pipeline, the dependencies, or content that could
run script in a reader's browser.

## Supported versions

Only the latest release and `main` receive fixes.

## Reporting a vulnerability

Report it privately through
[GitHub's private vulnerability reporting](https://github.com/nemo30s/heapview/security/advisories/new).
Please do not open a public issue. Expect an acknowledgement within a week.
