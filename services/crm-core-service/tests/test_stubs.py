import os
import sys
from importlib import util
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Ensure stub mode before importing app
os.environ.setdefault("STUB_MODE", "true")

MODULE_PATH = Path(__file__).resolve().parents[1] / "main.py"
sys.path.append(str(Path(__file__).resolve().parents[1]))


@pytest.fixture(scope="session")
def test_client():
    spec = util.spec_from_file_location("stub_main", MODULE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError("Impossibile caricare main.py per i test stub")
    module = util.module_from_spec(spec)
    sys.modules["stub_main"] = module
    spec.loader.exec_module(module)
    client = TestClient(module.app)
    yield client


def test_kpis_shape(test_client: TestClient):
    response = test_client.get("/analytics/kpis")
    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload, list)
    assert payload, "Expected at least one KPI"
    first = payload[0]
    for key in ("code", "label", "value", "unit", "deltaPct"):
        assert key in first


def test_contacts_list_shape(test_client: TestClient):
    response = test_client.get("/crm/contacts", params={"page": 1, "pageSize": 5})
    assert response.status_code == 200
    payload = response.json()
    assert payload["page"] == 1
    assert payload["pageSize"] == 5
    assert "items" in payload
    assert isinstance(payload["items"], list)
    assert payload["items"], "Expected contacts in fixture"
    first = payload["items"][0]
    for key in ("id", "firstName", "lastName", "territory", "ownerId"):
        assert key in first
    assert "rfm" in first and "clusters" in first


def test_get_contact_by_id(test_client: TestClient):
    listing = test_client.get("/crm/contacts", params={"page": 1, "pageSize": 1})
    assert listing.status_code == 200
    contact_id = listing.json()["items"][0]["id"]

    detail = test_client.get(f"/crm/contacts/{contact_id}")
    assert detail.status_code == 200
    contact = detail.json()
    assert contact["id"] == contact_id
    assert contact["firstName"]


def test_patch_contact_updates_nested_structures(
    test_client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("STUB_FIXED_NOW", "2025-02-01T00:00:00Z")
    create_payload = {
        "ownerId": "user-john",
        "territory": "JOHN",
        "firstName": "Luca",
        "lastName": "Modificabile",
        "email": "luca.mod@example.it",
        "rfm": {
            "recencyDays": 12,
            "frequency": 3,
            "monetary": 4200.0,
            "segment": "A",
        },
        "clusters": {
            "clienti": "C4",
            "prodotti": "P1",
        },
        "tags": ["LOYAL"],
    }
    created = test_client.post("/crm/contacts", json=create_payload)
    assert created.status_code == 201
    contact_id = created.json()["id"]
    assert created.json()["updatedAt"] == "2025-02-01T00:00:00Z"

    monkeypatch.setenv("STUB_FIXED_NOW", "2025-02-02T00:00:00Z")
    patch_payload = {
        "company": "Nuova Azienda",
        "rfm": {"segment": "B"},
        "clusters": None,
        "tags": ["VIP"],
    }
    updated = test_client.patch(f"/crm/contacts/{contact_id}", json=patch_payload)
    assert updated.status_code == 200
    body = updated.json()
    assert body["company"] == "Nuova Azienda"
    assert body["rfm"]["recencyDays"] == create_payload["rfm"]["recencyDays"]
    assert body["rfm"]["segment"] == "B"
    assert body["clusters"] is None
    assert body["tags"] == ["VIP"]
    assert body["updatedAt"] == "2025-02-02T00:00:00Z"


def test_delete_contact_soft_removes_from_listing(
    test_client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("STUB_FIXED_NOW", "2025-03-01T00:00:00Z")
    create_payload = {
        "ownerId": "user-john",
        "territory": "JOHN",
        "firstName": "Sofia",
        "lastName": "DaEliminare",
        "email": "sofia.delete@example.it",
    }
    created = test_client.post("/crm/contacts", json=create_payload)
    assert created.status_code == 201
    contact_id = created.json()["id"]

    # Ensure the contact is discoverable before deletion
    before = test_client.get(
        "/crm/contacts", params={"q": create_payload["lastName"], "pageSize": 50}
    )
    assert before.status_code == 200
    assert any(item["id"] == contact_id for item in before.json()["items"])

    monkeypatch.setenv("STUB_FIXED_NOW", "2025-03-02T00:00:00Z")
    deleted = test_client.delete(f"/crm/contacts/{contact_id}")
    assert deleted.status_code == 204

    detail = test_client.get(f"/crm/contacts/{contact_id}")
    assert detail.status_code == 404

    after = test_client.get(
        "/crm/contacts", params={"q": create_payload["lastName"], "pageSize": 50}
    )
    assert after.status_code == 200
    assert not any(item["id"] == contact_id for item in after.json()["items"])
