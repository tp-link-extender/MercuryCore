---
title: Orbiter contract
description: The wire contract between the Site and the Orbiter, the combined gameserver and render service.
---

The Orbiter is the single service on the RCC machine that manages gameservers and renders. It replaces the separate RCCService proxy and Orbiter. This page is the contract between the Site and the Orbiter. Changes to it need both sides updated together. The Orbiter side lives in the [RCCService](https://github.com/tp-link-extender/RCCService) repository.

## Listeners

| Listener | Address | Caller | Auth |
| --- | --- | --- | --- |
| Private | `127.0.0.1:64991` (configurable with `PRIVATE_ADDR`) | Site | Bearer `ORBITER_KEY` |
| Loopback | `127.0.0.1:64990` | RCC and hosted Studio on the same machine | Per-job token for callbacks and DataStores |
| Public | `:64992` in dev, `gs.{DOMAIN}` on 443 in production | Browsers | None (read-only) |

The public listener serves only `GET /{id}`, on its own mux. It must never expose the private or loopback routes.

## Auth

There is one secret, `ORBITER_KEY`, at least 16 characters and not an example value. It is the same on both sides and is sent as `Authorization: Bearer <key>`. Both sides compare it in constant time and refuse all requests that need it if it is unset or unusable. There is no IP fallback.

The key is an environment variable only. It is never placed in **mercury.core.ts**, which is committed.

The key also guards the Site's `GET /game/{id}` place-file route and `GET /game/{id}/serve`, which replaces `GAMESERVER_KEY` on that route.

## Private listener (Site calls the Orbiter)

- `POST /render/{id}`: starts a render. The body is the render loadscript as `text/plain`, at most 8 MiB. The Site fills in `PING_URL` as `http://127.0.0.1:64990/ping/{id}`, the loopback callback. Responds `202` with an empty body once the render is accepted.
- `GET /gameservers`: lists current gameservers. Responds `200` with `[[placeId, {"pid": number, "startTime": number, "status": number}], ...]`. `status` is `0` closed, `1` starting, `2` running. Before saved data is purged, the Site checks that every entry for the place has closed.
- `PUT /gameserver/{placeId}?engine=studio|rcc`: starts a gameserver. `engine` defaults to the Orbiter's `DEFAULT_ENGINE`. Responds `202` when started. If the gameserver is already running, responds `202` too, so that 2 players starting the same place at once do not see an error.
- `DELETE /gameserver/{placeId}`: closes a gameserver. Idempotent. Responds `204` whether or not it existed.
- `DELETE /gameserver/{placeId}/drain`: required before purging a game's saved data. Pending starts are cancelled and the Orbiter waits for Studio to exit or RCC to acknowledge closure. A `204` confirms shutdown, including when no server exists. If shutdown cannot be verified, then the purge is refused. The Site reserves the place against new runtime credentials for up to 60 seconds and allows 35 seconds for the Orbiter's 30-second drain. Deploy the Orbiter first. The Site never falls back to the ordinary close route.

Gameserver ids are decimal integers. Render ids are SurrealDB record ids, validated by the Orbiter as `[A-Za-z0-9_-]`, 1 to 64 characters.

## Loopback listener (RCC calls the Orbiter)

- `POST /ping/{renderId}/{token}`: render status from the RCC render script. The body is a status line, then for `Completed` the base64 body and head images, as sent today.
- `POST /hostping/{placeId}/{token}`: status from a hosted gameserver. The body is a status line, then an optional user id. Statuses are `Loaded`, `Ready`, `Heartbeat`, `PlayerAdded`, `PlayersLeft`, `Unoccupied`, and `Closed`.
- `POST /validatejoin/{placeId}/{token}?ticket=&userId=&username=`: asks whether a joining player's ticket is valid, for a gameserver hosted by RCC. The Orbiter forwards the question to the Site and responds `200` with `OK` or `NO` as text.
- `POST /checkplayers/{placeId}/{token}`: asks which of the players it has admitted should be removed, for a gameserver hosted by RCC. The body and the response are the same as those of the Site's `checkplayers` route below. As a request from a RCC script blocks the engine, the Orbiter never waits for the Site here. It responds at once with the tickets to remove from the last answer it has, and refreshes that answer in the background. The 1st response may therefore be only `OK`.

The Orbiter generates a token for each job, and a callback with a missing or outdated token receives `404`. For a render, the token is added to the `PING_URL` which the Site filled in. The Orbiter writes its own loopback URLs into the scripts it sends to RCC.

For 2013 Studio, the Orbiter saves the signed script from the Site in a temporary file under Studio's **content** directory, and Studio loads it through `rbxasset://`. The file is removed when the server starts listening or stops.

## DataStores

Drain existing jobs before updating the Site, the compiled 2013 **host.lua**, the 2013 Studio settings and Mariner, the 2016 **RCCService.exe**, and the Orbiter together. Restart hosted places so that each gets a fresh launch. Old Orbiters cannot authenticate saves against the updated Site. No Player update is needed.

The Site creates **dataStoreEntry** during database initialisation. Records are keyed by place ID, store type, scope, name, and entry key. The 2013 global scope `universe` and 2016 global scope `u` share a record only when the target is empty. Named and ordered stores remain separate. Updates compare the original serialised JSON in the same transaction as the write. Each place has a quota of 100,000 keys and 268,435,456 bytes of serialised JSON across all stores. Existing entries are counted on the 1st write. Overwrites are charged by the change in size. Values are limited to 262,144 bytes and 32 levels of nesting. Invalid UTF-8, embedded null characters, unpaired surrogates, and non-finite numbers are rejected.

Each launch has a separate persistence credential and a generation ID. Only the Orbiter and the Site need the generation ID. The Orbiter sends it in **X-Mercury-Store-Launch** when requesting the serve script and on each authenticated persistence request. The Site replaces the generation when issuing a runtime ticket. Every write updates the place's revision and quota counters in the same transaction as the entry, so a concurrent launch change or deletion conflicts. Shutdown cancels pending requests and retires the matching generation with **POST /persistence/close?placeId=…**. This endpoint is only for the Orbiter.

The Orbiter allows 8 concurrent requests and 134,217,728 bytes of traffic per minute per launch, with up to 64 concurrent requests per Orbiter. Body reads have a 10-second deadline. RCC refreshes up to 8 keys at a time. Larger legacy batches have a 2,097,152-byte limit on the total stored values before JSON escaping. The Site returns HTTP 429 when a storage or read budget is exceeded.

**FLogDataStore** must stay at 0. The Site overrides old flag values when serving client settings. The Orbiter also disables verbose DataStore logging in local Studio settings on startup. Keep engine log directories private. Treat old logs as sensitive even after jobs have stopped.

- For 2013, the Orbiter sends a fresh `X-Mercury-Studio-Job` token with the Studio map header. The Site sets `_PERSISTENCE_URL` in the signed host script. After loading the map, the script opens the global store against the loopback URL, then restores the Site URL before enabling game scripts. The engine checks `/game/GetAllowedExperimentalFeatures` when opening the store. The feature response alone grants no data access.
- For 2016, the Orbiter calls `DataStoreService:SetPersistenceToken` in the trusted RCC launch script. The engine sends `POST /persistence/{operation}` to loopback. The first form field is `job`, containing the persistence token. Host callbacks use a separate token. The Orbiter removes that field before forwarding.
- The Orbiter checks the token against the requested place and forwards the operation to the Site with its bearer key. The route is `POST /persistence/{operation}` with the query parameters and the form bytes as `application/octet-stream`. The operations are `get`, `getV2`, `set`, `increment`, and `getSortedValues`. The Site returns JSON with caching disabled. A conditional write conflict returns HTTP 200 with `error` and `currentValue`, allowing the engine to rerun the transform.

### Player persistence for 2013 and 2016

Deploy the Site schema and routes, the Orbiter, then the compiled **2013/out/server/loadscripts/host.lua** in **MercuryCore/data/server/loadscripts/host.lua**. The template is outside the Site build. The 2016 host script is embedded in the Orbiter. Start fresh Studio and RCC jobs after updating all 3 components.

After join validation, both hosts call `Player:LoadData()`. Server scripts can wait for `Player:WaitForDataReady()` and save and load numbers, booleans and strings. Profiles are independent of DataStores. Both versions share the profile for the same place and Mercury account. Different accounts remain separate even when numeric game IDs collide.

The native `SaveInstance` and `LoadInstance` methods may still operate in memory during a session. The Site drops instance entries when saving and when loading older profiles. Other supported values in the same valid snapshot are preserved. Existing stored instances are removed when a replacement snapshot is written. To recreate an object across sessions, save a string identifier and look it up in a server-controlled list of templates.

The Orbiter handles native GET and gzipped POST requests on engine-specific loopback profile routes. RCC profile URLs use a separate credential derived from the job token. It sends the join ticket in **X-Mercury-Player-Ticket** to **POST /persistence/profileLoad** or **POST /persistence/profileSave**, with the launch ID and bearer key. Join validation checks the Studio server ticket or the RCC launch ID and records the launch digest in the same transaction. The Orbiter adds the RCC launch ID only after authenticating the host callback. Opening requires a live admission for that launch. Saves are accepted for up to 90 seconds from the last ping, including after archival, until a newer session opens the profile or the launch ends.

Opening creates a temporary **profileLease** for the account and place. Retirement, rotation and place deletion clear these leases. The 1st meaningful save consumes profile quota, and clearing the last key releases it. The Orbiter compares snapshots with the last confirmed value and skips unchanged uploads. Profile uploads have separate concurrency, traffic and request limits from DataStores.

During a planned shutdown, the Orbiter refuses new profile loads and signals the host through the authenticated loopback status route. The host disconnects players to run leave handlers. The Orbiter allows up to 6 seconds for final snapshots before retiring the launch. Transient save failures get up to 3 attempts. A repeat of the last committed sequence must contain the same data. Rejections and shutdown timeouts are logged without tickets or profile contents. An abrupt process failure or extended outage can still lose unsaved changes.

Each host queues a snapshot every 60 seconds and when the player leaves. The engine does not acknowledge completion to Lua. A failed load can signal `DataReady`, so the host requires the reserved boolean `__MercuryProfileReady` before enabling saves. Leave that key untouched. Each profile is limited to 262,144 bytes of XML, 8,192 elements and 32 levels. Invalid XML or excessive input causes rejection of the whole snapshot. Previous data is retained. The separate profile quota per place is 100,000 accounts and 268,435,456 bytes.

## Orbiter calls the Site

- `GET {SITE_URL}/game/{placeId}/serve`: fetches the serve loadscript for a gameserver. Sends the bearer key. Responds `200` with the script as text.
- `GET {SITE_URL}/game/{placeId}`: fetches the place file for a gameserver hosted by Studio. Sends the bearer key. Responds `200` with the file.
- `GET {SITE_URL}/api/game/validatejoin?ticket=&userId=&username=&placeId=`: checks a joining player's ticket. Sends the bearer key. Responds `200` with `OK` and uses up the ticket if it was claimed for that user and place and the server is not full, and otherwise responds `400`, `403`, or `409` with `NO`. A gameserver hosted by Studio calls this route itself, with the `serverTicket` from its serve script in place of the bearer key.
- `POST {SITE_URL}/api/game/checkplayers?placeId=`: checks which players a gameserver should remove. Accepts the bearer key or a `serverTicket`, in the same way as `validatejoin`. The body is a JSON array of the tickets of the players which the gameserver has admitted, such as `["abc","def"]`, with `Content-Type: application/json`. At most 200 tickets are accepted, each as `[A-Za-z0-9_-]`, 1 to 64 characters. Responds `200` with `OK` as text, followed by 1 line for each ticket to remove, and otherwise responds `400` or `403` with `NO`.
	- The body cannot be sent as `text/plain`, as SvelteKit refuses such requests in production if they have no matching `Origin` header.
	- A ticket is returned if it was used to join that place, and either its user has since been moderated or they have since claimed another ticket. Tickets which are unknown or for another place are ignored, as are missed pings, old sessions, and full servers.
	- Gameservers ask about every 15 seconds while they have players. They remove nobody if the request fails or if the 1st line of the response is not `OK`.
- `POST {SITE_URL}/api/render/update/{renderId}`: reports render progress. Sends the bearer key with `Content-Type: application/octet-stream`. The body is the status line and a newline, then for `Completed` the big-endian `uint32` body length, the big-endian `uint32` head length, the body image, and the head image. The status is `Rendering`, `Completed`, or `Error`. The Site responds `200`.

For avatars, RCC may append a newline and a JSON scene after the 2 base64 images in the loopback callback. The Orbiter forwards up to 12 MiB of scene JSON immediately after the length-delimited PNGs, without an extra delimiter. The image lengths exclude the scene. If the scene is missing, too large, or unusable, then the Site can still publish the 2D images.

The Site converts the scene into a self-contained GLB and publishes the files together only if the render still belongs to the current appearance. Deploy the Orbiter first to enable 3D previews. Accounts with legacy images receive a versioned render when Character is first opened.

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
