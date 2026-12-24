FROM golang:1.28rc1 AS build

WORKDIR /economy

# pre-copy/cache go.mod for pre-downloading dependencies and only redownloading them in subsequent builds if they change
COPY go.mod go.sum ./
RUN go mod download && go mod verify

COPY . .

RUN CGO_ENABLED=0 go build -trimpath -o /out/Economy .

FROM debian:bookworm-slim
RUN useradd --system --uid 65532 --create-home economy \
	&& mkdir -p /data/economy \
	&& chown economy:economy /data/economy
COPY --from=build --chown=economy:economy /out/Economy /economy
USER economy
WORKDIR /data/economy

# the compose volume mounts ./data/economy at /data/economy
# :2009 (all interfaces) is needed for the Site container to reach it over the compose network; the host port stays loopback-only
CMD ["/economy", "-db", "/data/economy/mydb.db", "-addr", ":2009"]
