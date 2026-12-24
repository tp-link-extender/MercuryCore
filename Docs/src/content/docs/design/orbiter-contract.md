---
title: Orbiter contract
description: The wire contract between the Site and the Orbiter, the combined gameserver and render service.
---

The Orbiter is the single service on the RCC machine that manages gameservers and renders. It replaces the separate RCCService proxy and Orbiter. This page is the contract between the Site and the Orbiter. Changes to it need both sides updated together. The Orbiter side lives in the [RCCService](https://github.com/tp-link-extender/RCCService) repository.

## Listeners

| Listener | Address | Caller | Auth |
| --- | --- | --- | --- |
| Private | `127.0.0.1:64991` (configurable with `PRIVATE_ADDR`) | Site | Bearer `ORBITER_KEY` |
| Loopback | `127.0.0.1:64990` | RCC scripts on the same machine | None (loopback only); callback pings carry a per-job token |
| Public | `:64992` in dev, `gs.{DOMAIN}` on 443 in production | Browsers | None (read-only) |

The public listener serves only `GET /{id}`, on its own mux. It must never expose the private or loopback routes.

## Auth

There is one secret, `ORBITER_KEY`, at least 16 characters and not an example value. It is the same on both sides and is sent as `Authorization: Bearer <key>`. Both sides compare it in constant time and refuse all requests that need it if it is unset or unusable. There is no IP fallback.

The key is an environment variable only. It is never placed in **mercury.core.ts**, which is committed.

The key also guards the Site's `GET /game/{id}` place-file route and `GET /game/{id}/serve`, which replaces `GAMESERVER_KEY` on that route.

## Private listener (Site calls the Orbiter)

- `POST /render/{id}`: starts a render. The body is the render loadscript as `text/plain`, at most 8 MiB. The Site fills in `PING_URL` as `http://127.0.0.1:64990/ping/{id}`, the loopback callback. Responds `202` with an empty body once the render is accepted.
- `GET /gameservers`: lists current gameservers. Responds `200` with `[[placeId, {"pid": number, "startTime": number, "status": number}], ...]`. `status` is `0` closed, `1` starting, `2` running. The Site reads only `pid` and `startTime`.
- `PUT /gameserver/{placeId}?engine=studio|rcc`: starts a gameserver. `engine` defaults to the Orbiter's `DEFAULT_ENGINE`. Responds `202` when started. If the gameserver is already running, responds `202` too, so that 2 players starting the same place at once do not see an error.
- `DELETE /gameserver/{placeId}`: closes a gameserver. Idempotent. Responds `204` whether or not it existed.

Gameserver ids are decimal integers. Render ids are SurrealDB record ids, validated by the Orbiter as `[A-Za-z0-9_-]`, 1 to 64 characters.

## Loopback listener (RCC calls the Orbiter)

- `POST /ping/{renderId}/{token}`: render status from the RCC render script. The body is a status line, then for `Completed` the base64 body and head images, as sent today.
- `POST /hostping/{placeId}/{token}`: status from a hosted gameserver. The body is a status line, then an optional user id. Statuses are `Loaded`, `Ready`, `Heartbeat`, `PlayerAdded`, `PlayersLeft`, `Unoccupied`, and `Closed`.
- `POST /validatejoin/{placeId}/{token}?ticket=&userId=&username=`: asks whether a joining player's ticket is valid, for a gameserver hosted by RCC. The Orbiter forwards the question to the Site and responds `200` with `OK` or `NO` as text.
- `POST /checkplayers/{placeId}/{token}`: asks which of the players it has admitted should be removed, for a gameserver hosted by RCC. The body and the response are the same as those of the Site's `checkplayers` route below. As a request from a RCC script blocks the engine, the Orbiter never waits for the Site here. It responds at once with the tickets to remove from the last answer it has, and refreshes that answer in the background. The 1st response may therefore be only `OK`.

The Orbiter generates a token for each job, and a callback with a missing or outdated token receives `404`. For a render, the token is added to the `PING_URL` which the Site filled in. The Orbiter writes its own loopback URLs into the scripts it sends to RCC.

For 2013 Studio, the Orbiter saves the signed script from the Site in a temporary file under Studio's **content** directory, and Studio loads it through `rbxasset://`. The file is removed when the server starts listening or stops.

## Orbiter calls the Site

- `GET {SITE_URL}/game/{placeId}/serve`: fetches the serve loadscript for a gameserver. Sends the bearer key. Responds `200` with the script as text.
- `GET {SITE_URL}/game/{placeId}`: fetches the place file for a gameserver hosted by Studio. Sends the bearer key. Responds `200` with the file.
- `GET {SITE_URL}/api/game/validatejoin?ticket=&userId=&username=&placeId=`: checks a joining player's ticket. Sends the bearer key. Responds `200` with `OK` and uses up the ticket if it was claimed for that user and place and the server is not full, and otherwise responds `400`, `403`, or `409` with `NO`. A gameserver hosted by Studio calls this route itself, with the `serverTicket` from its serve script in place of the bearer key.
- `POST {SITE_URL}/api/game/checkplayers?placeId=`: checks which players a gameserver should remove. Accepts the bearer key or a `serverTicket`, in the same way as `validatejoin`. The body is a JSON array of the tickets of the players which the gameserver has admitted, such as `["abc","def"]`, with `Content-Type: application/json`. At most 200 tickets are accepted, each as `[A-Za-z0-9_-]`, 1 to 64 characters. Responds `200` with `OK` as text, followed by 1 line for each ticket to remove, and otherwise responds `400` or `403` with `NO`.
	- The body cannot be sent as `text/plain`, as SvelteKit refuses such requests in production if they have no matching `Origin` header.
	- A ticket is returned if it was used to join that place, and either its user has since been moderated or they have since claimed another ticket. Tickets which are unknown or for another place are ignored, as are missed pings, old sessions, and full servers.
	- Gameservers ask about every 15 seconds while they have players. They remove nobody if the request fails or if the 1st line of the response is not `OK`.
- `POST {SITE_URL}/api/render/update/{renderId}`: reports render progress. Sends the bearer key with `Content-Type: application/octet-stream`. The body is the status line and a newline, then for `Completed` the big-endian `uint32` body length, the big-endian `uint32` head length, the body image, and the head image. The status is `Rendering`, `Completed`, or `Error`. The Site responds `200`.

`SITE_URL` is the one Site address that the Orbiter uses for all of these, including a scheme and no trailing slash.

## Errors

Error responses are JSON `{"error": "<message>"}` with one of these statuses:

- `400`: bad id or body
- `401`: missing or wrong bearer
- `404`: unknown gameserver or render
- `409`: the place shares a port with another gameserver which is running or starting, is still closing, or was closed while it was starting, or the Orbiter is shutting down
- `413`: body too large
- `500`: the Orbiter failed to do the work

Success responses are JSON except for `202` and `204`. The Site treats any non-2xx response as a failed call and reports the `error` message.

## Config

Site (**mercury.core.ts** and **Site/.env**):

- `Orbiter.PrivateURL` and `Orbiter.PublicURL` are kept.
- `RCCServiceProxyURL` is removed.
- `ORBITER_KEY` replaces `RCC_KEY` and `GAMESERVER_KEY`.

Orbiter (**.env**):

- Required: `ORBITER_KEY`, `DOMAIN`, `SITE_URL`, `SETUPDOMAIN`, `MAX_JOBS_PER_RCC`, `RCC_BASE_PORT`, `HOST_EXPIRATION`, `ENV`.
- Optional: `DEFAULT_ENGINE` (defaults to `rcc`), `RCC_MAP_LOCATION`, `RCC_SPAWN`.
- Removed: `IP`, `IPV4`, `IPV6`, `ENDPOINT`, `RCC_KEY`, `GAMESERVER_KEY`, `PROXY_URL`, `PROXY_KEY`, `HOST_ENDPOINT`.

## Cutover

The Site and the Orbiter switch in one window. Stop the old proxy and Orbiter, start the new Orbiter with its new **.env**, then deploy the Site with its new config and `ORBITER_KEY`. The old and new routes are not compatible, so there is no overlap period.
