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
