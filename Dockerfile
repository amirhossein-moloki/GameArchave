# syntax=docker/dockerfile:1

FROM rust:1-bookworm AS builder

WORKDIR /app

# Cache dependency compilation
COPY Cargo.toml Cargo.lock ./
RUN mkdir -p src \
    && echo "pub fn dummy() {}" > src/lib.rs \
    && echo "fn main() {}" > src/main.rs \
    && cargo build --release \
    && rm -rf src

# Build the actual application
COPY src ./src
COPY migrations ./migrations
RUN touch src/lib.rs src/main.rs \
    && cargo build --release

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 phonepro \
    && useradd --system --uid 1001 --gid phonepro --no-create-home --shell /usr/sbin/nologin phonepro

WORKDIR /app

RUN mkdir -p /app/uploads \
    && chown -R phonepro:phonepro /app

COPY --from=builder /app/target/release/phonepro /app/phonepro

ENV BIND_ADDR=0.0.0.0:8080 \
    UPLOADS_DIR=/app/uploads

VOLUME ["/app/uploads"]
EXPOSE 8080

USER phonepro

CMD ["/app/phonepro"]
