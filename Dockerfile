FROM node:24-alpine AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.26-alpine AS go
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
COPY --from=web /web/dist ./web/dist
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /travelbastion .

FROM alpine:3
RUN apk add --no-cache ca-certificates && adduser -D -u 1000 app
USER app
COPY --from=go /travelbastion /travelbastion
ENV DB_PATH=/data/places.db MAP_DIR=/map
EXPOSE 8740
ENTRYPOINT ["/travelbastion"]
