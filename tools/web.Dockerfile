# The Playwright image CI uses, with pnpm already installed, so a local check starts at the tests.
ARG base
FROM ${base}
ARG pnpm
RUN npm install --global --silent "pnpm@${pnpm}"
