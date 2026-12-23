# use the official Bun image
# see all versions at https://hub.docker.com/r/oven/bun/tags
FROM oven/bun:1.4.4 AS base
WORKDIR /app

# install dependencies in a separate layer so they are cached
FROM base AS install

# The Site depends on ../Economy/client, so it must exist at the same relative path during install and build. The release stage copies it too, so Bun's file: dependency resolves whether it is copied or symlinked.
COPY --chown=bun:bun Economy/client Economy/client
COPY --chown=bun:bun Site/package.json Site/bun.lock Site/
WORKDIR /app/Site
RUN bun install --frozen-lockfile

FROM base AS release
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
COPY --from=install --chown=bun:bun /app/Site/node_modules /app/Site/node_modules
COPY --chown=bun:bun Economy/client Economy/client
COPY --chown=bun:bun Assets Assets
COPY --chown=bun:bun Site Site
COPY --chown=bun:bun mercury.core.ts mercury.core.ts
WORKDIR /app/Site
# Placeholders satisfy the build-time env check; the real values are passed at runtime
RUN ORBITER_KEY=build-placeholder OPEN_CLOUD_KEY=build-placeholder bun run build
RUN mkdir -p /app/data && chown bun:bun /app/data
USER bun

# # run the app
ENTRYPOINT ["bun", "-b", "./build"]
