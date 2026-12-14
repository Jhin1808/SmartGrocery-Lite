import { useEffect, useState } from "react";
import { Container, Spinner, Alert, Form, Button, ListGroup, Badge } from "react-bootstrap";
import {
  apiKrogerStatus,
  apiStoreSearch,
  apiConnectStore,
  apiDisconnectStore,
  FEATURE_KROGER,
} from "../api";

function StatusRow({ krogerConfigured, connected, onDisconnect, connecting }) {
  if (!krogerConfigured) {
    return (
      <Alert variant="warning" className="mb-3">
        Store lookup is unavailable right now. You can still use your shopping lists.
      </Alert>
    );
  }
  if (connected) {
    return (
      <Alert variant="success" className="mb-3 d-flex align-items-center justify-content-between">
        <div>
          <strong>Connected to {connected.chain}</strong> · {connected.name}
          {connected.address ? <div className="text-muted small">{connected.address}</div> : null}
        </div>
        <Button
          size="sm"
          variant="outline-danger"
          disabled={connecting}
          onClick={onDisconnect}
        >
          Disconnect
        </Button>
      </Alert>
    );
  }
  return null;
}

function StoreResults({ results, onConnect, connecting }) {
  if (!results || results.length === 0) {
    return null;
  }
  return (
    <ListGroup className="mt-2">
      {results.map((r) => (
        <ListGroup.Item
          key={r.location_id}
          className="d-flex align-items-center justify-content-between"
        >
          <div>
            <div className="fw-semibold">
              {r.name} <Badge bg="secondary" className="ms-2">{r.chain}</Badge>
            </div>
            {r.address ? <div className="text-muted small">{r.address}</div> : null}
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={connecting}
            onClick={() =>
              onConnect({
                chain: r.chain,
                location_id: r.location_id,
                name: r.name,
                address: r.address,
                lat: r.lat,
                lng: r.lng,
              })
            }
          >
            {connecting ? "Connecting..." : "Connect"}
          </Button>
        </ListGroup.Item>
      ))}
    </ListGroup>
  );
}

export default function Stores() {
  const [status, setStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [zip, setZip] = useState("");
  const [radius, setRadius] = useState(10);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");

  const loadStatus = async () => {
    setLoadingStatus(true);
    setError("");
    try {
      const s = await apiKrogerStatus();
      setStatus(s);
    } catch (e) {
      setError(e.message || "Failed to load status");
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const onSearch = async (e) => {
    e.preventDefault();
    setError("");
    setResults([]);
    if (!zip.trim() || !/^[0-9A-Za-z\- ]{3,10}$/.test(zip.trim())) {
      setError("Please enter a valid ZIP or postal code.");
      return;
    }
    setSearching(true);
    try {
      const rows = await apiStoreSearch({ zip: zip.trim(), radius });
      setResults(rows);
      if (rows.length === 0) {
        setError("No Kroger-family stores found nearby. Try a wider radius.");
      }
    } catch (e) {
      setError(e.message || "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const onConnect = async (payload) => {
    setConnecting(true);
    setError("");
    try {
      await apiConnectStore(payload);
      await loadStatus();
      setResults([]);
    } catch (e) {
      setError(e.message || "Failed to connect store");
    } finally {
      setConnecting(false);
    }
  };

  if (!FEATURE_KROGER) {
    return (
      <Container className="py-4">
        <Alert variant="secondary">Kroger integration is disabled.</Alert>
      </Container>
    );
  }

  return (
    <Container className="lm-container store-page">
      <header className="lm-hero">
        <h1 className="lm-hero__title">Stores</h1>
        <p className="lm-hero__subtitle">Choose a nearby Kroger family store for local product information.</p>
      </header>
      <section className="lm-card store-search">
      {loadingStatus ? (
        <div className="d-flex align-items-center gap-2">
          <Spinner size="sm" /> <span>Loading status...</span>
        </div>
      ) : status && (
        <StatusRow
          krogerConfigured={status?.configured}
          connected={status?.connected_store}
          connecting={connecting}
          onDisconnect={async () => {
            setConnecting(true);
            try {
              await apiDisconnectStore();
              await loadStatus();
            } catch {
              setError("Couldn’t disconnect the store. Try again.");
            } finally {
              setConnecting(false);
            }
          }}
        />
      )}

      {status?.configured && !status?.connected_store && (
        <Form onSubmit={onSearch} className="mb-3">
          <Form.Group controlId="store-postal" className="mb-3">
            <Form.Label>ZIP / Postal code</Form.Label>
            <Form.Control
              type="text"
              autoComplete="postal-code"
              placeholder="e.g. 94110"
              disabled={searching || connecting}
              value={zip}
              onChange={(e) => { setZip(e.target.value); setResults([]); }}
              maxLength={10}
              required
            />
          </Form.Group>
          <Form.Group controlId="store-radius" className="mb-3">
            <Form.Label>Search radius (miles): {radius}</Form.Label>
            <Form.Range
              min={1}
              max={30}
              disabled={searching || connecting}
              value={radius}
              onChange={(e) => { setRadius(Number(e.target.value)); setResults([]); }}
            />
          </Form.Group>
          <Button type="submit" disabled={searching || connecting}>
            {searching ? "Searching..." : "Find stores"}
          </Button>
        </Form>
      )}

      {error && <Alert variant="danger" className="mt-2">{error}</Alert>}

      <StoreResults results={results} onConnect={onConnect} connecting={connecting} />
      {!status && error && <Button onClick={loadStatus}>Try again</Button>}
      </section>
    </Container>
  );
}
