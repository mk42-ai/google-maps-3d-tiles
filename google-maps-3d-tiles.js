const express = require('express');
const app = express();
app.use(express.json());

const TILE_BASE = 'https://tile.googleapis.com/v1';
const PROXY_BASE = 'https://serverless.on-demand.io/apps/google-maps-3d-tiles';

// Normalize session parameter: allow ?session=SESSION_TOKEN_HERE to be passed through
function buildUpstreamUrl(path, query, apiKey) {
  const u = new URL(`${TILE_BASE}${path}`);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  u.searchParams.set('key', apiKey);
  return u.toString();
}

// GET /root-tileset — fetch the Photorealistic 3D Tiles root tileset manifest.
// Returns the JSON 3D Tiles manifest. Child tile URIs are relative paths that
// need the API key re-appended by the renderer (Cesium / three.js / Blender).
app.get('/root-tileset', async (req, res) => {
  try {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'GOOGLE_MAPS_API_KEY not configured' });

    const url = buildUpstreamUrl('/3dtiles/root.json', {}, apiKey);
    const response = await fetch(url);
    const text = await response.text();
    if (!response.ok) {
      return res.status(response.status).json({
        error: `Google Map Tiles API error: ${response.status}`,
        details: text.slice(0, 2000),
        hint: response.status === 403
          ? 'Enable Map Tiles API on your Google Cloud project and ensure Google Maps Platform Enterprise access for 3D Photorealistic Tiles.'
          : undefined
      });
    }
    let manifest;
    try { manifest = JSON.parse(text); } catch { return res.status(502).json({ error: 'Non-JSON response from upstream', body: text.slice(0, 500) }); }

    // Surface helpful metadata for agents that can't parse the full 3D Tiles schema
    const summary = {
      asset: manifest.asset || null,
      geometricError: manifest.geometricError || null,
      rootHasChildren: !!(manifest.root && Array.isArray(manifest.root.children) && manifest.root.children.length > 0),
      rootChildrenCount: (manifest.root && manifest.root.children) ? manifest.root.children.length : 0,
      copyright: manifest.asset && manifest.asset.copyright ? manifest.asset.copyright : null
    };

    res.json({
      proxy: PROXY_BASE,
      upstream: 'https://tile.googleapis.com/v1/3dtiles/root.json',
      summary,
      tileset: manifest,
      note: 'Child tile content.uri values are relative; render via Cesium 3D Tiles / three-tile / Blender Google Maps importer. Each root tileset request is valid for ~3 hours.'
    });
  } catch (err) {
    res.status(500).json({ error: 'Proxy error', details: err.message });
  }
});

// GET /fetch-child?uri=<relative-or-absolute-uri>
// Helper that fetches a single child tile or sub-manifest referenced from the root tileset.
// Accepts either a full tile.googleapis.com URL or the relative path Google returns in content.uri.
app.get('/fetch-child', async (req, res) => {
  try {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'GOOGLE_MAPS_API_KEY not configured' });

    const rawUri = req.query.uri;
    if (!rawUri) return res.status(400).json({ error: 'Query param "uri" is required' });

    let target;
    if (rawUri.startsWith('http://') || rawUri.startsWith('https://')) {
      target = new URL(rawUri);
    } else {
      target = new URL(rawUri.startsWith('/') ? `${TILE_BASE}${rawUri}` : `${TILE_BASE}/${rawUri}`);
    }
    target.searchParams.set('key', apiKey);

    const response = await fetch(target.toString());
    const contentType = response.headers.get('content-type') || 'application/octet-stream';

    if (!response.ok) {
      const body = await response.text();
      return res.status(response.status).json({
        error: `Upstream ${response.status}`,
        contentType,
        body: body.slice(0, 1000)
      });
    }

    // JSON sub-manifest → return parsed
    if (contentType.includes('application/json')) {
      const json = await response.json();
      return res.json({ contentType, body: json });
    }

    // Binary glTF / glb → return base64 (agents can't consume raw binary)
    const buf = Buffer.from(await response.arrayBuffer());
    res.json({
      contentType,
      sizeBytes: buf.length,
      base64: buf.toString('base64'),
      note: 'Binary glTF returned as base64. Decode and hand to your 3D renderer.'
    });
  } catch (err) {
    res.status(500).json({ error: 'Proxy error', details: err.message });
  }
});

// GET /health
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'google-maps-3d-tiles' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Google Maps 3D Tiles proxy on port ${PORT}`);
});
