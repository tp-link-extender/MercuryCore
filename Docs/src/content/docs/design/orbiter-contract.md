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
| Public | `:64992` in dev, `gs.{DOMAIN}` on 443 in production | Browsers, Launcher, and Android Client | Read-only status or a single-use code over TLS |

The public listener serves `GET /{id}` for status and `wss://gs.{DOMAIN}/relay` for game traffic. The relay requires TLS even during development. Keep the private and loopback routes off this listener.

### Admission and release requirements

1. The Site issues a 20-character launch code that expires after 5 minutes. A digest is stored separately from the session ID. The Launcher or Android Client opens the relay with **X-Mercury-Year** and **X-Mercury-Port** for its local UDP listener. Android also sends **X-Mercury-Mobile**. The 1st text frame carries the code. Keep launch URIs, authentication headers, and frame bodies out of logs.
2. The Orbiter assigns a connection ID, claims the code, and checks the account and active launch with the Site. A successful commit can be retried for that connection. The reply is a session ID. The Client receives 1 signed configuration for that session over HTTPS. The Windows 2016 Launcher passes the signed bytes through standard input. The session ID also appears in the 2013 appearance URL. It cannot authorise relay traffic.
3. Each binary frame carries 1 UDP datagram. The Orbiter owns a separate loopback socket per connection. The host must match the socket port, account, and username within 120 seconds. Studio also compares the session ID. The Orbiter renews every 8 seconds and disconnects after 25 seconds without a successful renewal. The Client has no presence endpoint.
4. Drain old jobs and update the Site schema and routes, Orbiter, Launcher, 2013 loadscript templates and Mariner, 2016 RCC and Client, and Android Client together. Register the MD5 of the final packaged 2016 Windows Client in **AllowedMD5Hashes** before rollout. Keep the Site and Orbiter on HTTPS or isolated loopback. Check both the public certificate and the proxy's WebSocket support.
5. Block external UDP access to ports 10000-34999. RCC binds hosted games to loopback and requires strict filtering. All published 2013 places use the same hosted Studio admission check. Mariner consumes a matching approval from the Orbiter before Studio assigns its parent. Existing scripts can use **PlayerAdded**, **ChildAdded**, and **GetPlayers()** without changes. The place controls **CharacterAutoLoads** and respawning. The optional **ServerStorage.MercuryPlayerAdmitted.Event** remains available for compatibility.
6. The Orbiter accepts a burst of 20 relay attempts per transport IP address and restores 4 attempts per second. Each job accepts a burst of 32 authorised registrations and restores 16 per second. The existing limits of 16 simultaneous connections per IP per job and 256 connections per job still apply. Check the transport address that the Orbiter sees when a proxy or shared gateway is used. An exhausted limit can affect other players who share that address.
7. The 250 ms deadlines cover local work after game traffic reaches the Orbiter or a pending Player reaches RCC. The Windows Launcher allows 20 seconds to establish the relay and 15 seconds to download the 2016 configuration. RCC requires the pending peer to be at most 30 seconds old at approval. The first game datagram and player binding are subject to the 120-second binding window. Once traffic starts, a relay that receives no further datagrams for 30 seconds disconnects. The engine can also time out independently.
8. Check the Studio and RCC logs for maximum heartbeat gaps in 30-second windows. RCC reports active HTTP requests and join counts. For Studio, the Orbiter reports pending, successful, timed-out, and excess joins with their maximum local wait. These measurements contain no player credentials.

### Removing moderated players

The Site checks for active moderation when it issues a launch code, claims it, admits a connection, issues a configuration, confirms a join, and renews a session. A ban, termination, or unacknowledged warning blocks play on both versions. Expired temporary bans and warnings require account reactivation. A termination cannot be cleared through self-reactivation.

A moderation ends the account's claimed sessions and deletes its unused codes in the same transaction. The Site immediately sends the resulting removal notices to the Orbiter, independently of older retries. Each notice identifies a single session, connection, place, and server launch. Existing players on other connections keep playing. After an unban or reactivation, a fresh launch code is required.

Host approval and Site confirmation are separate. On both versions, `PlayerAdded` and `CharacterAdded` can fire before the Site confirms the visit. If a ban is committed during this interval, or an earlier approval reaches the host after the ban, then game scripts may briefly see a Player. The Site rejects the pending confirmation, the Orbiter closes the connection, and the initial profile load fails. No visit is counted. If confirmation was committed first, then the visit is retained and the player is removed as an existing player. Game scripts should avoid granting persistent rewards solely on `PlayerAdded`.

The Site retries pending notices every 2 seconds. If the notice cannot be delivered, then the next denied renewal closes the relay. Renewals normally run every 8 seconds. A relay without a successful renewal closes after 25 seconds. The host checks for removals every 2 seconds, so the Player can remain visible briefly after game traffic stops.

## Auth

There is one secret, `ORBITER_KEY`, at least 16 characters and not an example value. It is the same on both sides and is sent as `Authorization: Bearer <key>`. Both sides compare it in constant time and refuse all requests that need it if it is unset or unusable. There is no IP fallback.

The key is an environment variable only. It is never placed in **mercury.core.ts**, which is committed.

The key also guards the Site's `GET /game/{id}` place-file route and `GET /game/{id}/serve`, which replaces `GAMESERVER_KEY` on that route.

## Private listener (Site calls the Orbiter)

- `POST /revoke` takes a session ID, connection ID, place ID, and launch digest. The Site queues this notice transactionally when the session ends and retries until acknowledged. Only the matching relay connection is closed. A repeated or stale notification receives the same 204 acknowledgement.
- `POST /render/{id}`: starts a render. The body is the render loadscript as `text/plain`, at most 8 MiB. The Site fills in `PING_URL` as `http://127.0.0.1:64990/ping/{id}`, the loopback callback. Responds `202` with an empty body once the render is accepted.
- `GET /gameservers`: lists current gameservers. Responds `200` with `[[placeId, {"pid": number, "startTime": number, "status": number}], ...]`. `status` is `0` closed, `1` starting, `2` running. Before saved data is purged, the Site checks that every entry for the place has closed.
- `PUT /gameserver/{placeId}?engine=studio|rcc`: starts a gameserver. `engine` defaults to the Orbiter's `DEFAULT_ENGINE`. Responds `202` when started. If the gameserver is already running, responds `202` too, so that 2 players starting the same place at once do not see an error.
- `DELETE /gameserver/{placeId}`: closes a gameserver. Idempotent. Responds `204` whether or not it existed.
- `DELETE /gameserver/{placeId}/drain`: required before purging a game's saved data. Pending starts are cancelled and the Orbiter waits for Studio to exit or RCC to acknowledge closure. A `204` confirms shutdown, including when no server exists. If shutdown cannot be verified, then the purge is refused. The Site reserves the place against new runtime credentials for up to 60 seconds and allows 35 seconds for the Orbiter's 30-second drain. Deploy the Orbiter first. The Site never falls back to the ordinary close route.

Gameserver ids are decimal integers. Render ids are SurrealDB record ids, validated by the Orbiter as `[A-Za-z0-9_-]`, 1 to 64 characters.

## Loopback listener (RCC calls the Orbiter)

- `POST /ping/{renderId}/{token}`: render status from the RCC render script. The body is a status line, then for `Completed` the base64 body and head images, as sent today.
- `POST /hostping/{placeId}/{token}`: status from a hosted gameserver. The body is a status line, then an optional user id. Statuses are `Loaded`, `Ready`, `Heartbeat`, `PlayerAdded`, `PlayersLeft`, `Unoccupied`, and `Closed`.
- `POST /validatejoin/{placeId}/{token}?port=&userId=&username=` matches an incoming RCC peer to a live relay connection exactly once. RCC sends the request asynchronously and gives each peer 250 ms to receive a decision. The Orbiter returns `OK <session>` for a match or `NO` for a denial. The host closes only that peer on failure or on the first heartbeat at or after its deadline. A late reply cannot publish a Player.
- Once native approval succeeds, RCC posts the session in the body to the same URL with `&action=confirm`. This receipt is asynchronous. It must match the original job, port, user ID, username, and session. A missing receipt closes only that relay connection after 1 second. A duplicate or stale receipt returns `NO`. The separate 90-second inactivity watchdog still monitors the RCC job. Drain old jobs when releasing the Orbiter, which supplies the matching RCC host script.
- `POST /studio/{token}/admission-ready?placeId=` is checked by the signed 2013 host before opening its port. The Orbiter creates a separate loopback TCP listener and a random nonce for each Studio launch. Only the hosted Studio child receives **MERCURY_STUDIO_ADMISSION**. A compatible Mariner registers its native check on this channel. A missing host check or native channel prevents the relay from forwarding game traffic. The native check targets the December 2013 Studio build. Validate the hosted Mariner and Studio together before replacing either binary.
- The 2016 host allows up to 4 individual checks and 2 grouped requests at a time. An HTTP slot stays occupied until the request and any receipt finish. The host sends overflow via **action=batch** with 1 line per peer containing the port, user ID, and URL-encoded username, separated by spaces. Responses begin with **OK** and list only matching 1-based indices and session IDs. **action=receipts** adds the session ID to each confirmed line. Groups are limited to 256 peers and 32,768 bytes before and after decompression. A full set of slots closes excess peers individually. After 4 timed-out decisions, checks use the group capacity for up to 1 second. A successful check clears this restriction early.
- Mariner registers with **MJ03** and the 32 hexadecimal characters of the launch nonce. A worker thread handles all subsequent messages on this connection. Losing registration closes the relay. Release the hosted Mariner and the Orbiter together. Older registration formats are rejected.
- The Orbiter waits for the first game datagram on an admitted relay connection. It then gives the local worker 250 ms to stage a one-use approval before forwarding any game traffic. A timeout closes only this relay connection. At most 16 preparations may be pending per job. After 4 timeouts, up to 2 preparations may be pending for 1 second or until a successful preparation.
- Each message contains a 1-byte action and a 48-byte identity. The identity contains the loopback source port and user ID as little-endian 16-bit and 32-bit integers, a 1-byte username length, a 21-byte username field padded with zeroes, and the 20-byte session reference. The Orbiter sends **+** to stage and **-** to withdraw. Mariner sends **R** when ready, **Y** on consumption, and **N** on refusal. The Studio callback compares the complete identity before parenting a Player. It performs no network operation. Unused approvals expire within 120 seconds, independently of the relay binding deadline.
- `POST /checkplayers/{placeId}/{token}` and `POST /studio/{token}/checkplayers?placeId=` accept up to 200 session IDs as a JSON array. The response begins with `OK`, followed by 1 line per session to remove. During play, the host checks the local relay every 2 seconds. If it loses contact with the Orbiter then its local approval expires after 25 seconds.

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

The Orbiter handles native GET and gzipped POST requests on engine-specific loopback profile routes. RCC profile URLs use a separate credential derived from the job token. The Orbiter sends the session ID in **X-Mercury-Player-Ticket** to **POST /persistence/profileLoad** or **POST /persistence/profileSave**, with the launch ID and bearer key. Opening requires a live admission for the current launch. A trusted final save is allowed for up to 90 seconds from the last ping, including after archival, until a newer session opens the profile or the launch ends.

Opening creates a temporary **profileLease** for the account and place. Retirement, rotation and place deletion clear these leases. The 1st meaningful save consumes profile quota, and clearing the last key releases it. The Orbiter compares snapshots with the last confirmed value and skips unchanged uploads. Profile uploads have separate concurrency, traffic and request limits from DataStores.

During a planned shutdown, the Orbiter refuses new profile loads and signals the host through the authenticated loopback status route. The host disconnects players to run leave handlers. The Orbiter allows up to 6 seconds for final snapshots before retiring the launch. Transient save failures get up to 3 attempts. A repeat of the last committed sequence must contain the same data. Rejections and shutdown timeouts are logged without tickets or profile contents. An abrupt process failure or extended outage can still lose unsaved changes.

Each host queues a snapshot every 60 seconds and when the player leaves. The engine does not acknowledge completion to Lua. A failed load can signal `DataReady`, so the host requires the reserved boolean `__MercuryProfileReady` before enabling saves. Leave that key untouched. Each profile is limited to 262,144 bytes of XML, 8,192 elements and 32 levels. Invalid XML or excessive input causes rejection of the whole snapshot. Previous data is retained. The separate profile quota per place is 100,000 accounts and 268,435,456 bytes.

## Orbiter calls the Site

- `GET {SITE_URL}/game/{placeId}/serve`: fetches the serve loadscript for a gameserver. Sends the bearer key. Responds `200` with the script as text.
- `GET {SITE_URL}/game/{placeId}`: fetches the place file for a gameserver hosted by Studio. Sends the bearer key. Responds `200` with the file.
- `POST {SITE_URL}/api/game/validatejoin` accepts only authenticated Orbiter requests. **X-Mercury-Action** selects **claim**, **admit**, **confirm**, **renew**, or **close**. The connection ID is required throughout. Claim consumes the code. The remaining operations require the place, launch, and session identifiers. Admission also checks the engine, account, username, access rules, capacity, and moderation. A denied operation returns 403.
- Admission reserves a slot while the Client loads. Only **confirm** starts a visit and lists the player on the Site. The Orbiter sends it asynchronously after Studio consumes the approval or RCC returns a matching receipt. The Site requires the issued configuration and the same live connection, session, place, and launch. Retries preserve the original join time. The initial profile load waits for the Site to acknowledge confirmation. If confirmation fails twice or is denied, then the Orbiter closes the connection. Renewals preserve the slot during loading without recording a visit.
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
