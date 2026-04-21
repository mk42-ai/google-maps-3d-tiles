# google-maps-3d-tiles

Serverless proxy for Google Map Tiles API — Photorealistic 3D Tiles (Enterprise SKU).

## Endpoints

- `GET /root-tileset` — fetch the 3D Tiles root manifest from `tile.googleapis.com/v1/3dtiles/root.json`. Returns summary + full tileset JSON. One request valid ~3 hours.
- `GET /fetch-child?uri=<relative_or_absolute_uri>` — fetch a child sub-tileset or glTF tile referenced from the root. JSON returned inline; binary glTF returned base64.
- `GET /health` — liveness probe.

## Env

- `GOOGLE_MAPS_API_KEY` — Google Cloud API key with Map Tiles API enabled and project on Google Maps Platform Enterprise tier (3D Photorealistic requires Enterprise).

## Deploy

Registered on on-demand.io at `https://serverless.on-demand.io/apps/google-maps-3d-tiles`.
