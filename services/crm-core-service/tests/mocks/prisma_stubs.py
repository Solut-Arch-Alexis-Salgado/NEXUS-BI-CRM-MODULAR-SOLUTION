from types import SimpleNamespace
from datetime import datetime, timezone
import asyncio


class _AsyncMethod:
    def __init__(self, func):
        self.func = func

    def __call__(self, *a, **kw):
        async def run():
            return self.func(*a, **kw)

        return run()


def _async_result(val):
    async def _():
        return val

    return _()


def _coerce_seed(value):
    if isinstance(value, SimpleNamespace):
        return dict(vars(value))
    if isinstance(value, dict):
        return dict(value)
    return {"value": value}


def _as_namespace(value):
    if value is None:
        return None
    if isinstance(value, SimpleNamespace):
        return value
    if isinstance(value, dict):
        return SimpleNamespace(**value)
    return SimpleNamespace(value=value)


def _now() -> datetime:
    return datetime.now(timezone.utc)


class FakeTable:
    def __init__(self):
        self._data = {}

    # utility to seed
    def seed(self, key, value):
        self._data[key] = _coerce_seed(value)

    # common prisma methods (async)
    async def find_unique(self, where=None, **_):
        if not where:
            return None
        # support both {"id": "..."} or {"contact_id_pipeline_type": {...}}
        if "id" in where:
            return _as_namespace(self._data.get(where["id"]))
        composite = where.get("contact_id_pipeline_type")
        if isinstance(composite, dict):
            for value in self._data.values():
                if all(value.get(key) == composite.get(key) for key in composite):
                    return _as_namespace(value)
        return None

    async def find_first(self, where=None, **_):
        # very loose matcher for tests
        if not where:
            return None
        for value in self._data.values():
            ok = True
            for key, expected in where.items():
                actual = value.get(key)
                if isinstance(expected, dict) and "equals" in expected:
                    ok = ok and (actual == expected["equals"])
                else:
                    ok = ok and (actual == expected)
            if ok:
                return _as_namespace(value)
        return None

    async def find_many(self, where=None, **_):
        if not where:
            return [_as_namespace(v) for v in self._data.values()]
        results = []
        for value in self._data.values():
            ok = True
            for key, expected in where.items():
                actual = value.get(key)
                if isinstance(expected, dict) and "equals" in expected:
                    ok = ok and (actual == expected["equals"])
                else:
                    ok = ok and (actual == expected)
            if ok:
                results.append(_as_namespace(value))
        return results

    async def create(self, data=None, **_):
        obj = _coerce_seed(data or {})
        obj.setdefault("id", f"test_{len(self._data) + 1}")
        if "performedBy" in obj and "performedById" not in obj:
            performed_by = obj.get("performedBy") or {}
            if isinstance(performed_by, dict):
                connect = performed_by.get("connect") or {}
                obj["performedById"] = connect.get("id")
        if "occurredAt" not in obj:
            obj.setdefault("occurredAt", _now())
        if "createdAt" not in obj:
            obj.setdefault("createdAt", _now())
        if "updatedAt" not in obj:
            obj.setdefault("updatedAt", obj.get("createdAt", _now()))
        self._data[obj["id"]] = obj
        return _as_namespace(obj)

    async def upsert(self, where=None, create=None, update=None, **_):
        key = where.get("id") if where else None
        if key and key in self._data:
            self._data[key].update(update or {})
            self._data[key]["updatedAt"] = _now()
            return _as_namespace(self._data[key])
        obj = _coerce_seed(create or {})
        obj.setdefault("id", key or f"test_{len(self._data) + 1}")
        obj.setdefault("createdAt", _now())
        obj.setdefault("updatedAt", obj.get("createdAt"))
        self._data[obj["id"]] = obj
        return _as_namespace(obj)

    async def update(self, where=None, data=None, **_):
        key = where.get("id") if where else None
        if not key or key not in self._data:
            return None
        self._data[key].update(data or {})
        self._data[key]["updatedAt"] = _now()
        return _as_namespace(self._data[key])

    async def update_many(self, where=None, data=None, **_):
        # return count for service checks
        count = 0
        for key, value in list(self._data.items()):
            match = True
            if where:
                for wk, wv in where.items():
                    if value.get(wk) != wv:
                        match = False
                        break
            if match:
                value.update(data or {})
                value["updatedAt"] = _now()
                self._data[key] = value
                count += 1
        return count


class FakePrisma:
    def __init__(self):
        # tables needed in workflows under test
        self.user = FakeTable()
        self.contact = FakeTable()
        self.pipelinehistory = FakeTable()
        self.pipelinestate = FakeTable()
        self.auditlog = FakeTable()
        self.contactstatushistory = FakeTable()
        self.idempotencykey = FakeTable()

    # optional $transaction used in some services
    async def transaction(self, coros):
        # naïve sequential execution for tests
        results = []
        for c in coros:
            results.append(await c)
        return results

    def tx(self):
        return _TxContext(self)


class _TxContext:
    def __init__(self, prisma):
        self._prisma = prisma

    async def __aenter__(self):
        return self._prisma

    async def __aexit__(self, exc_type, exc, tb):
        return False


# Factory used by tests
def build_prisma_stub():
    prisma = FakePrisma()
    # seed a known user used by tests via X-Actor-Id
    prisma.user.seed("usr_123", {
        "id": "usr_123",
        "email": "giulia.bianchi@example.com",
        "role": "AGENTE",
    })
    # ANCHOR: TESTS_STUBS_BEGIN

    original_user_find_unique = prisma.user.find_unique

    async def _user_find_unique(where=None, **kwargs):
        if where and where.get("id") == "usr_123":
            return _as_namespace(
                {
                    "id": "usr_123",
                    "email": "giulia.bianchi@example.com",
                    "role": "AGENTE",
                }
            )
        return await original_user_find_unique(where=where, **kwargs)

    prisma.user.find_unique = _user_find_unique

    async def _pipelinehistory_create(data=None, **kwargs):
        payload = _coerce_seed(data or {})
        performed_by_id = payload.get("performedById")
        if not performed_by_id:
            performed_by = payload.get("performedBy")
            if isinstance(performed_by, dict):
                connect = performed_by.get("connect") or {}
                performed_by_id = connect.get("id")
        payload["performedById"] = performed_by_id
        payload.setdefault("contactId", payload.get("contactId"))
        payload.setdefault("fromPipeline", payload.get("fromPipeline"))
        payload.setdefault("fromStage", payload.get("fromStage"))
        payload.setdefault("toPipeline", payload.get("toPipeline"))
        payload.setdefault("toStage", payload.get("toStage"))
        payload.setdefault("note", payload.get("note"))
        payload.setdefault("occurredAt", _now())
        payload.setdefault("createdAt", payload["occurredAt"])
        payload.setdefault("updatedAt", payload["occurredAt"])
        record_id = payload.get("id") or f"jrn_test_{len(prisma.pipelinehistory._data) + 1}"
        payload["id"] = record_id
        prisma.pipelinehistory._data[record_id] = payload
        return _as_namespace(payload)

    prisma.pipelinehistory.create = _pipelinehistory_create

    # ANCHOR: TESTS_STUBS_END
    return prisma
