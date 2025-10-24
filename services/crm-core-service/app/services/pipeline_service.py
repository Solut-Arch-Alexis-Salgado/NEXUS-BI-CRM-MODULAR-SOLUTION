"""Transactional pipeline operations on the CRM pipelines."""

from __future__ import annotations
import uuid

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Optional
import typing as t
from uuid import uuid4

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from prisma import Prisma
from prisma import errors as prisma_errors
from prisma.enums import ArchiveRequestStatus, AuditEventType, PipelineType
from prisma.errors import ForeignKeyViolationError, RecordNotFoundError, UniqueViolationError
from prisma.models import (
    ArchiveRequest,
    AuditLog,
    Contact,
    ContactStatusHistory,
    PipelineHistory,
    PipelineState,
)

from ..models.pipeline_domain import ArchiveOutcome, ArchiveReason
from ..rules import ADVANCE_REASONS, ALLOWED_TRANSITIONS, ARCHIVE_REASONS
from .permissions import ActorContext
from .pipeline_rules import get_stage_config, resolve_stage_alias
from .journal import record_event, to_event_code


logger = logging.getLogger(__name__)

# CODEX: helpers per serializzazione enum/str e gestione attore opzionale
def _enum_val(maybe_enum):
    """Ritorna la stringa anche se maybe_enum è un Enum; None -> None."""
    if maybe_enum is None:
        return None
    return getattr(maybe_enum, "value", maybe_enum)


_DEFAULT_STAGE_BY_PIPELINE: dict[PipelineType, str] = {
    PipelineType.PUSH: "NUOVI_LEAD",
    PipelineType.PULL: "NUOVO_ORDINE",
}

_CLIENT_TYPE_CANONICAL: dict[str, str] = {
    "TABACCHERIA": "Tabaccheria",
    "NEGOZIANTE": "Negoziante",
    "DISTRIBUTORE": "Distributore",
    "CORPORATE": "Corporate",
}

_LEGACY_ARCHIVE_REASON_ALIASES: dict[str, ArchiveReason] = {
    "NO_RESPONSE": ArchiveReason.NESSUNA_RISPOSTA,
    "BUDGET": ArchiveReason.BUDGET_INSUFFICIENTE,
    "NOT_INTERESTED": ArchiveReason.NON_INTERESSATO,
    "OTHER": ArchiveReason.ALTRO,
    "SUCCESSFULLY": ArchiveReason.SUCCESSO_CLIENTE_ATTIVO,
}


@dataclass(slots=True)
class PromotionResult:
    payload: dict[str, Any]
    idempotency_key: Optional[str]
    replayed: bool = False


@dataclass(slots=True)
class TransitionResult:
    payload: dict[str, Any]


@dataclass(slots=True)
class ArchiveResult:
    payload: dict[str, Any]


class PipelineServiceError(Exception):
    """Domain level exception raised for pipeline service violations."""

    def __init__(self, status_code: int, detail: Any):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


class PipelineService:
    """Encapsulates the transactional workflows for pipeline operations."""

    def __init__(self, client: Prisma, *, permissions_bypass: bool = False):
        self._client = client
        self._permissions_bypass = permissions_bypass

    # ANCHOR: AUDIT_HELPER_BEGIN
    async def _create_audit_log(
        self,
        *,
        prisma: Prisma,
        event_type: AuditEventType | str,
        payload: dict,
        actor_id: str | None,
    ) -> AuditLog | None:
        """Crea un AuditLog.
        1) tenta via prisma.auditlog.create (dict "normale")
        2) in fallback scrive con SQL grezzo su audit_log, poi rilegge.
        """
        from uuid import uuid4
        import json

        sanitized_actor_id = (actor_id or "").strip()
        user_exists = False
        if sanitized_actor_id:
            try:
                user_exists = (
                    await prisma.user.find_unique(where={"id": sanitized_actor_id})
                ) is not None
            except Exception as exc:
                logger.debug("Audit actor lookup failed (non-blocking): %s", exc)

        # normalizza enum → stringa
        evt = getattr(event_type, "value", event_type)
        body = jsonable_encoder(payload)

        # 1) tentativo standard con Prisma
        audit_data: dict[str, t.Any] = {
            "eventType": evt,
            "payload": body,
        }
        if user_exists:
            audit_data["actor"] = {"connect": {"id": sanitized_actor_id}}

        try:
            return await prisma.auditlog.create(data=audit_data)
        except prisma_errors.FieldNotFoundError as exc:
            logger.warning("AuditLog mismatch (create via client): %s", exc)
        except prisma_errors.DataError as exc:
            logger.warning("AuditLog DataError (create via client): %s", exc)
        except AttributeError as exc:
            logger.warning("AuditLog client accessor mancante: %s", exc)
        except Exception as exc:
            logger.warning("AuditLog unexpected failure (create via client): %s", exc)

        # 2) FALLBACK SQL GREZZO (PostgreSQL)
        # - generiamo noi l'UUID così evitiamo funzioni DB extra
        # - castiamo la stringa in JSONB server-side
        new_id = str(uuid4())
        payload_json = json.dumps(body, separators=(",", ":"))
        # NOTA: payload_json usa SOLO doppi apici → sicuro per $$...$$
        actor_sql = f"'{sanitized_actor_id}'" if user_exists else "NULL"

        insert_sql = f"""
        INSERT INTO audit_log (id, actor_id, event_type, payload, at)
        VALUES ('{new_id}', {actor_sql}, '{evt}'::"AuditEventType", $${payload_json}$$::jsonb, CURRENT_TIMESTAMP);
        """
        try:
            await prisma.execute_raw(insert_sql)
            # rileggi tramite client, così restituiamo un AuditLog tipizzato
            rec = await prisma.auditlog.find_unique(where={"id": new_id})
            if not rec:
                logger.warning(
                    "AuditLog fallback: insert ok ma find_unique ha restituito None (id=%s)",
                    new_id,
                )
            return rec
        except Exception as exc:
            logger.warning("AuditLog fallback SQL failed: %s", exc)
            return None
    # ANCHOR: AUDIT_HELPER_END


# ANCHOR: HISTORY_HELPER_BEGIN
    async def _create_history(
        self,
        *,
        contact_id: str,
        action: t.Optional[str] = None,
        pipeline: PipelineType | str | None = None,
        from_stage: t.Optional[str] = None,
        to_stage: t.Optional[str] = None,
        reason: t.Optional[str] = None,
        note: t.Optional[str] = None,
        actor_id: t.Optional[str] = None,
        prisma: Prisma | None = None,
        from_pipeline: PipelineType | str | None = None,
        to_pipeline: PipelineType | str | None = None,
    ) -> str:
        """Crea una entry di PipelineHistory e ritorna l'ID (journal_id)."""

        client = prisma or self._client

        resolved_from_pipeline = from_pipeline
        resolved_to_pipeline = to_pipeline

        if resolved_from_pipeline is None and pipeline is not None and from_stage is not None:
            resolved_from_pipeline = pipeline
        if resolved_to_pipeline is None and pipeline is not None:
            resolved_to_pipeline = pipeline

        data: dict[str, Any] = {"contactId": contact_id}
        if resolved_from_pipeline is not None:
            data["fromPipeline"] = resolved_from_pipeline
        if from_stage is not None:
            data["fromStage"] = from_stage
        if resolved_to_pipeline is not None:
            data["toPipeline"] = resolved_to_pipeline
        if to_stage is not None:
            data["toStage"] = to_stage
        if note is not None:
            data["note"] = note
        if actor_id:
            data["performedById"] = actor_id

        try:
            created = await client.pipelinehistory.create(data=data)
        except prisma_errors.ForeignKeyViolationError as exc:
            if "performed_by" in str(exc) or "PerformedBy" in str(exc) or "history_performed" in str(exc):
                raise HTTPException(status_code=400, detail="Invalid actor id") from exc
            raise

        # I parametri `action` e `reason` sono accettati per compatibilità futura.
        _ = action, reason

        return created.id
# ANCHOR: HISTORY_HELPER_END

    async def _ensure_actor_exists(self, prisma: Prisma, actor_id: str) -> None:
        user = await prisma.user.find_unique(where={"id": actor_id})
        if user is None:
            raise HTTPException(status_code=422, detail=f"Utente inesistente: {actor_id}")

    async def _create_history_entry(
        self,
        prisma: Prisma,
        *,
        data: dict[str, Any],
    ) -> PipelineHistory:
        try:
            return await prisma.pipelinehistory.create(data=data)
        except ForeignKeyViolationError as exc:
            raise HTTPException(
                status_code=422,
                detail="Actor non valido: impossibile collegare performed_by a User.id.",
            ) from exc
        except RecordNotFoundError as exc:
            raise HTTPException(
                status_code=404,
                detail="Record non trovato durante la transizione.",
            ) from exc

    async def get_contact_membership(self, contact_id: str) -> dict[str, Any]:
        """Return the active pipeline membership for a contact if available."""

        states = await self._client.pipelinestate.find_many(
            where={"contactId": contact_id},
            order={"updatedAt": "desc"},
        )

        if not states:
            return {"exists": False}

        if len(states) > 1:
            raise PipelineServiceError(409, "Membership conflict")

        state = states[0]
        normalized_stage = _normalize_stage(state.stageKey)

        contact = await self._client.contact.find_unique(where={"id": contact_id})
        owner_name: Optional[str] = None
        owner_id: Optional[str] = None
        client_type_value: Optional[str] = None
        if contact is not None:
            owner_id = getattr(contact, "ownerId", None)
            raw_client_type = getattr(contact, "clientType", None) or getattr(contact, "client_type", None)
            if isinstance(raw_client_type, str):
                client_type_value = _CLIENT_TYPE_CANONICAL.get(raw_client_type.strip().upper())

            if owner_id:
                owner = await self._client.user.find_unique(where={"id": owner_id})
                if owner is not None:
                    first_name = getattr(owner, "firstName", None)
                    last_name = getattr(owner, "lastName", None)
                    parts = [part for part in [first_name, last_name] if part]
                    if parts:
                        owner_name = " ".join(parts)
                    else:
                        owner_name = getattr(owner, "email", None)

        history = await self._client.pipelinehistory.find_first(
            where={
                "contactId": contact_id,
                "toPipeline": state.pipelineType,
            },
            order={"occurredAt": "desc"},
        )
        last_transition_ts = history.occurredAt if history is not None else None

        extras_payload = {
            "owner_id": owner_id,
            "owner_name": owner_name,
            "client_type": client_type_value,
            "last_transition_ts": last_transition_ts,
        }
        extras = extras_payload if any(value is not None for value in extras_payload.values()) else None

        return {
            "exists": True,
            # CODEX: serializza pipeline in modo enum-safe
            "pipeline": _enum_val(state.pipelineType),
            "stage": normalized_stage,
            "updatedAt": state.updatedAt,
            "extras": extras,
        }

    async def create_contact_membership(
        self,
        contact_id: str,
        pipeline: PipelineType,
        stage: Optional[str],
        actor: ActorContext,
        actor_id: str,
        note: Optional[str] = None,
    ) -> dict[str, Any]:
        """Create a pipeline membership for the contact enforcing uniqueness."""

        if not self._permissions_bypass and not (
            actor.permissions.promote or actor.permissions.transition
        ):
            raise PipelineServiceError(
                403,
                "L'utente non ha i permessi per aggiungere contatti alla pipeline.",
            )

        sanitized_actor_id = (actor_id or "").strip()
        valid_actor_id: Optional[str] = None
        if sanitized_actor_id:
            try:
                await self._ensure_actor_exists(self._client, sanitized_actor_id)
                valid_actor_id = sanitized_actor_id
            except HTTPException as exc:
                logger.debug("Actor lookup failed (non-blocking): %s", exc)

        normalized_stage = _normalize_stage(stage)
        if not normalized_stage:
            default_stage = _DEFAULT_STAGE_BY_PIPELINE.get(pipeline)
            if not default_stage:
                raise PipelineServiceError(422, "Stage non valido.")
            normalized_stage = _normalize_stage(default_stage)

        async with self._client.tx() as prisma:
            return await self._create_contact_membership(
                prisma=prisma,
                contact_id=contact_id,
                pipeline=pipeline,
                stage=normalized_stage,
                actor=actor,
                actor_id=valid_actor_id,
                note=note,
            )

    async def _create_contact_membership(
        self,
        *,
        prisma: Prisma,
        contact_id: str,
        pipeline: PipelineType,
        stage: str,
        actor: ActorContext,
        actor_id: Optional[str],
        note: Optional[str],
    ) -> dict[str, Any]:
        contact = await prisma.contact.find_unique(where={"id": contact_id})
        if contact is None:
            raise PipelineServiceError(404, "Contatto non trovato.")

        contact_update: dict[str, Any] = {"isActive": True}
        if getattr(contact, "deletedAt", None) is not None:
            contact_update["deletedAt"] = None

        await prisma.contact.update(where={"id": contact_id}, data=contact_update)

        existing_state = await prisma.pipelinestate.find_first(
            where={"contactId": contact_id, "pipelineType": pipeline}
        )

        if existing_state is not None:
            current_stage = _normalize_stage(existing_state.stageKey)
            if current_stage == stage:
                return {
                    "conflict": True,
                    "existing": {
                        "pipeline": _enum_val(existing_state.pipelineType),
                        "stage": existing_state.stageKey,
                        "updatedAt": existing_state.updatedAt,
                    },
                }

            updated_state = await prisma.pipelinestate.update(
                where={"id": existing_state.id},
                data={"stageKey": stage},
            )
            history_from_stage = current_stage
        else:
            try:
                updated_state = await prisma.pipelinestate.create(
                    data={
                        "contactId": contact_id,
                        "pipelineType": pipeline,
                        "stageKey": stage,
                    }
                )
            except UniqueViolationError as exc:
                raise PipelineServiceError(409, "Membership conflict") from exc
            history_from_stage = None

        journal_id = await self._create_history(
            contact_id=contact_id,
            action="membership_create",
            pipeline=pipeline,
            from_stage=history_from_stage,
            to_stage=stage,
            note=note,
            actor_id=actor_id,
            prisma=prisma,
            from_pipeline=pipeline if history_from_stage else None,
            to_pipeline=pipeline,
        )
        history = await prisma.pipelinehistory.find_unique(where={"id": journal_id})
        if history is None:
            raise PipelineServiceError(500, "Impossibile registrare l'evento di pipeline.")

        status_history: Optional[ContactStatusHistory] = None
        if hasattr(prisma, "contactstatushistory"):
            actor_id = (actor_id or "").strip()
            user = None
            if actor_id:
                try:
                    user = await prisma.user.find_unique(where={"id": actor_id})
                except Exception as exc:
                    logger.debug("User lookup failed (non-blocking): %s", exc)

            stage_key = stage
            note_value = note or f"Membership creata per pipeline {_enum_val(pipeline)}"
            data_status: dict[str, t.Any] = {
                "id": str(uuid.uuid4()),
                "contact": {"connect": {"id": contact_id}},
                "fromStatus": None,
                "toStatus": f"{_enum_val(pipeline)}:{stage_key}",
                "pipelineType": pipeline,
                "stage": stage_key,
                "note": note_value,
            }
            if user is not None:
                data_status["changedByUser"] = {"connect": {"id": user.id}}

            logger.debug("ContactStatusHistory.create data=%s", data_status)
            status_history = await prisma.contactstatushistory.create(data=data_status)

            audit_payload = {
                "contactId": contact_id,
                # CODEX: serializza pipeline in modo enum-safe
                "pipeline": _enum_val(pipeline),
                "stage": stage,
                "note": note_value,
            }
            event_type = to_event_code(AuditEventType.CONTACT_ADDED_TO_PIPELINE)
            actor_connect_id = user.id if user is not None else None

# ANCHOR: AUDITLOG_FIX_BEGIN
        logger.debug(
            "Creating audit log entry",
            extra={
                "event_type": event_type,
                "actor_present": bool(actor_connect_id),
            },
        )

        audit = None
        try:
            audit = await self._create_audit_log(
                prisma=prisma,
                event_type=event_type,
                payload=audit_payload,
                actor_id=actor_connect_id,
            )
        except Exception as exc:
            logger.warning("Audit creation failed (non-blocking): %s", exc)
# ANCHOR: AUDITLOG_FIX_END

        idempotency_key = str(uuid4())

        response_payload = {
            "conflict": False,
            "membership": {
                # CODEX: serializza pipeline in modo enum-safe
                "pipeline": _enum_val(updated_state.pipelineType),
                "stage": updated_state.stageKey,
                "updatedAt": updated_state.updatedAt,
            },
            "history": _serialize_history(history),
            "status_history": _serialize_status_history(status_history)
            if status_history
            else None,
            "audit": _serialize_audit(audit),
            "idempotencyKey": idempotency_key,
        }
        response_payload["journal_id"] = journal_id

        return response_payload

    async def promote_push_to_pull(
        self,
        *,
        contact_id: str,
        from_pipeline: PipelineType,
        from_stage: Optional[str],
        to_pipeline: PipelineType,
        to_stage: Optional[str],
        note: Optional[str],
        actor: ActorContext,
        actor_id: str,
        idempotency_key: str,
    ) -> PromotionResult:
        if not self._permissions_bypass and not actor.permissions.promote:
            raise PipelineServiceError(403, "L'utente non ha i permessi per promuovere contatti.")

        await self._ensure_actor_exists(self._client, actor_id)

        if from_pipeline != PipelineType.PUSH or to_pipeline != PipelineType.PULL:
            raise PipelineServiceError(422, "La promozione supporta esclusivamente PUSH → PULL.")

        normalized_from = _normalize_stage(from_stage) if from_stage else None
        normalized_to = _normalize_stage(to_stage) if to_stage else None

        default_pull_stage = _normalize_stage(_DEFAULT_STAGE_BY_PIPELINE[PipelineType.PULL])

        if normalized_to == "":
            raise PipelineServiceError(422, "Stage di destinazione non valido.")

        key = idempotency_key.strip()
        if not key:
            raise PipelineServiceError(422, "Idempotency-Key non valido.")
        if key:
            existing = await self._client.idempotencykey.find_unique(where={"key": key})
            if existing is not None:
                stored_payload = existing.response
                if isinstance(stored_payload, dict):
                    payload = dict(stored_payload)
                else:
                    payload = stored_payload
                return PromotionResult(payload=payload, idempotency_key=key, replayed=True)

        async with self._client.tx() as prisma:
            contact = await prisma.contact.find_unique(where={"id": contact_id})
            if contact is None or contact.deletedAt is not None:
                raise PipelineServiceError(404, "Contatto non trovato o già archiviato.")

            pull_state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PULL}
            )
            if pull_state is not None:
                raise PipelineServiceError(409, "Il contatto è già presente nella pipeline PULL.")

            push_state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PUSH}
            )
            if push_state is None:
                raise PipelineServiceError(422, "Nessuno stato PUSH attivo trovato per il contatto.")

            current_push_stage = _normalize_stage(push_state.stageKey)
            if normalized_from and current_push_stage != normalized_from:
                raise PipelineServiceError(
                    422,
                    "Lo stage corrente della pipeline PUSH non corrisponde alla richiesta.",
                )

            normalized_from = normalized_from or current_push_stage
            normalized_to = normalized_to or default_pull_stage
            if not normalized_to:
                raise PipelineServiceError(422, "Stage di destinazione non valido.")

            await prisma.pipelinestate.delete(where={"id": push_state.id})

            new_state = await prisma.pipelinestate.create(
                data={
                    "contactId": contact_id,
                    "pipelineType": PipelineType.PULL,
                    "stageKey": normalized_to,
                }
            )

            journal_id = await self._create_history(
                contact_id=contact_id,
                action="promote_to_pull",
                pipeline=PipelineType.PULL,
                from_stage=current_push_stage,
                to_stage=normalized_to,
                note=note,
                actor_id=actor_id,
                prisma=prisma,
                from_pipeline=PipelineType.PUSH,
                to_pipeline=PipelineType.PULL,
            )

            tag_applied = False
            tag_update_status: str = "not_applicable"
            contact_update_data: dict[str, Any] = {"isActive": True}
            existing_tags = getattr(contact, "tags", None)
            if isinstance(existing_tags, list):
                if "CLIENTE_ATTIVO" not in existing_tags:
                    contact_update_data["tags"] = existing_tags + ["CLIENTE_ATTIVO"]
                    tag_applied = True
                    tag_update_status = "applied"
                else:
                    tag_update_status = "already_present"
            else:
                tag_update_status = "missing_field"

            updated_contact = await prisma.contact.update(
                where={"id": contact_id},
                data=contact_update_data,
            )

            audit_payload = {
                "contactId": contact_id,
                "from": {
                    # CODEX: serializza pipeline in modo enum-safe
                    "pipeline": _enum_val(from_pipeline),
                    "stage": current_push_stage,
                },
                "to": {
                    # CODEX: serializza pipeline in modo enum-safe
                    "pipeline": _enum_val(to_pipeline),
                    "stage": normalized_to,
                },
                "note": note,
                "tagUpdate": tag_update_status,
            }
            if key:
                audit_payload["idempotencyKey"] = key

            event_type = to_event_code(AuditEventType.PROMOTION)
            actor_connect_id = getattr(actor, "id", None)

# ANCHOR: AUDITLOG_FIX_BEGIN
            audit_data = {
                "eventType": event_type,
                "payload": audit_payload,
            }
            if actor_connect_id:
                audit_data["actor"] = {"connect": {"id": actor_connect_id}}

            logger.info(
                "Creating audit log entry",
                extra={
                    "event_type": event_type,
                    "actor_present": bool(actor_connect_id),
                },
            )

            try:
                audit = await self._create_audit_log(
                    prisma=prisma,
                    event_type=event_type,
                    payload=audit_payload,
                    actor_id=actor_connect_id,
                )
            except ForeignKeyViolationError as exc:
                raise HTTPException(status_code=400, detail="Invalid actor id") from exc
            except prisma_errors.FieldNotFoundError as exc:
                logger.warning("AuditLog schema mismatch: actor relation", exc_info=True)
                raise HTTPException(
                    status_code=500,
                    detail="AuditLog schema mismatch: actor relation",
                ) from exc
# ANCHOR: AUDITLOG_FIX_END

            record_event(
                event_type="stage_transition",
                contact_id=contact_id,
                # CODEX: serializza pipeline in modo enum-safe
                from_pipeline=_enum_val(from_pipeline),
                from_stage=current_push_stage,
                # CODEX: serializza pipeline in modo enum-safe
                to_pipeline=_enum_val(to_pipeline),
                to_stage=normalized_to,
                performed_by=actor.id,
                payload=_compact_payload(
                    note=note,
                    source="promotion",
                    idempotency_key=key,
                ),
            )

            payload = {
                "ok": True,
                "from_pipeline": _enum_val(from_pipeline),
                "to_pipeline": _enum_val(to_pipeline),
                "journal_id": journal_id,
            }

            encoded_payload = jsonable_encoder(payload)

            if key:
                try:
                    await prisma.idempotencykey.create(
                        data={
                            "key": key,
                            "eventType": to_event_code(AuditEventType.PROMOTION),
                            "resourceId": contact_id,
                            "response": encoded_payload,
                        }
                    )
                except UniqueViolationError:
                    existing = await prisma.idempotencykey.find_unique(where={"key": key})
                    if existing is not None:
                        payload = (
                            dict(existing.response)
                            if isinstance(existing.response, dict)
                            else existing.response
                        )
                        return PromotionResult(
                            payload=payload,
                            idempotency_key=key,
                            replayed=True,
                        )
                    raise

        return PromotionResult(payload=payload, idempotency_key=key)

    async def transition(
        self,
        *,
        contact_id: str,
        pipeline_type: PipelineType,
        to_stage: str,
        reason: Optional[str],
        note: Optional[str],
        actor: ActorContext,
        actor_id: str,
    ) -> TransitionResult:
        if not self._permissions_bypass and not actor.permissions.transition:
            raise PipelineServiceError(403, "L'utente non ha i permessi per modificare lo stage.")

        await self._ensure_actor_exists(self._client, actor_id)

        normalized_stage = _normalize_stage(to_stage)
        # CODEX: serializza pipeline in modo enum-safe
        stage_config = get_stage_config(_enum_val(pipeline_type))
        # derived from docs/rules/pipeline_rules_map.ts
        if not normalized_stage or normalized_stage not in stage_config:
            raise PipelineServiceError(422, "Stage di destinazione non valido.")

        async with self._client.tx() as prisma:
            state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": pipeline_type}
            )
            if state is None:
                raise PipelineServiceError(404, "Stato della pipeline non trovato.")

            conflicting_state = await prisma.pipelinestate.find_first(
                where={
                    "contactId": contact_id,
                    "pipelineType": {"not": pipeline_type},
                }
            )
            if conflicting_state is not None:
                raise PipelineServiceError(409, "Membership conflict")

            current_stage_key = _normalize_stage(state.stageKey)
            if normalized_stage == current_stage_key:
                raise PipelineServiceError(422, "Il contatto è già nello stage selezionato.")

            stage_entry = stage_config.get(current_stage_key)
            if stage_entry is None:
                raise PipelineServiceError(
                    422,
                    "Lo stage corrente non supporta transizioni automatiche.",
                )

            pipeline_key = _enum_val(pipeline_type)
            allowed_transitions = ALLOWED_TRANSITIONS.get(pipeline_key, {})
            allowed_destinations = allowed_transitions.get(current_stage_key, [])
            if normalized_stage not in allowed_destinations:
                raise PipelineServiceError(
                    422,
                    f"Transizione non consentita: {current_stage_key} → {normalized_stage}",
                )

            _validate_transition_reason(
                pipeline_key=pipeline_key,
                from_stage=current_stage_key,
                to_stage=normalized_stage,
                reason=reason,
            )

            event_type = "stage_transition"
            if (
                pipeline_type == PipelineType.PUSH
                and current_stage_key == "LOST"
                and normalized_stage == "QUALIFICATI"
            ):
                event_type = "lead_recycle"

            # CODEX: Prisma update_many ritorna int
            updated = await prisma.pipelinestate.update_many(
                where={"id": state.id, "updatedAt": state.updatedAt},
                data={"stageKey": normalized_stage},
            )
            if updated == 0:
                raise PipelineServiceError(
                    409, "Lo stato della pipeline è stato aggiornato da un'altra operazione."
                )

            updated_state = await prisma.pipelinestate.find_unique(where={"id": state.id})

            journal_id = await self._create_history(
                contact_id=contact_id,
                action=event_type,
                pipeline=pipeline_type,
                from_stage=current_stage_key,
                to_stage=normalized_stage,
                note=note,
                actor_id=actor_id,
                prisma=prisma,
                from_pipeline=pipeline_type,
                to_pipeline=pipeline_type,
            )
            history = await prisma.pipelinehistory.find_unique(where={"id": journal_id})
            if history is None:
                raise PipelineServiceError(500, "Impossibile registrare l'evento di pipeline.")

            event_type = to_event_code(AuditEventType.TRANSITION)
            actor_connect_id = getattr(actor, "id", None)

# ANCHOR: AUDITLOG_FIX_BEGIN
            audit_data = {
                "eventType": event_type,
                "payload": {
                    "contactId": contact_id,
                    # CODEX: serializza pipeline in modo enum-safe
                    "pipeline": _enum_val(pipeline_type),
                    "fromStage": state.stageKey,
                    "toStage": normalized_stage,
                    "reason": reason,
                    "note": note,
                },
            }
            if actor_connect_id:
                audit_data["actor"] = {"connect": {"id": actor_connect_id}}

            logger.info(
                "Creating audit log entry",
                extra={
                    "event_type": event_type,
                    "actor_present": bool(actor_connect_id),
                },
            )

            try:
                audit = await self._create_audit_log(
                    prisma=prisma,
                    event_type=event_type,
                    payload=audit_data["payload"],
                    actor_id=actor_connect_id,
                )
            except ForeignKeyViolationError as exc:
                raise HTTPException(status_code=400, detail="Invalid actor id") from exc
            except prisma_errors.FieldNotFoundError as exc:
                logger.warning("AuditLog schema mismatch: actor relation", exc_info=True)
                raise HTTPException(
                    status_code=500,
                    detail="AuditLog schema mismatch: actor relation",
                ) from exc
# ANCHOR: AUDITLOG_FIX_END

            record_event(
                event_type=event_type,
                contact_id=contact_id,
                # CODEX: serializza pipeline in modo enum-safe
                from_pipeline=_enum_val(pipeline_type),
                from_stage=current_stage_key,
                # CODEX: serializza pipeline in modo enum-safe
                to_pipeline=_enum_val(pipeline_type),
                to_stage=normalized_stage,
                performed_by=actor.id,
                payload=_compact_payload(reason=reason, note=note),
            )

            payload = {
                "pipeline_state": _serialize_state(updated_state),
                "history_entry": _serialize_history(history),
                "audit_log": _serialize_audit_safe(audit),
            }
            payload["journal_id"] = journal_id

        return TransitionResult(payload=payload)

    async def archive_contact(
        self,
        *,
        contact_id: str,
        outcome: ArchiveOutcome,
        reason: Optional[str],
        note: Optional[str] = None,
        actor: ActorContext,
        actor_id: str,
    ) -> ArchiveResult:
        resolved_reason = _resolve_archive_reason(outcome, reason)

        await self._ensure_actor_exists(self._client, actor_id)

        async with self._client.tx() as prisma:
            contact = await prisma.contact.find_unique(where={"id": contact_id})
            if contact is None:
                raise PipelineServiceError(404, "Contatto non trovato.")

            pull_state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PULL}
            )
            push_state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PUSH}
            )
            state = pull_state or push_state
            if state is None:
                raise PipelineServiceError(422, "Il contatto non ha uno stato di pipeline attivo.")

            can_archive_immediate = actor.permissions.archive_immediate or self._permissions_bypass
            can_archive_request = actor.permissions.archive_request or self._permissions_bypass

            if can_archive_immediate:
                updated_state = await self._archive_immediately(
                    prisma=prisma,
                    state=state,
                    contact=contact,
                    actor=actor,
                    actor_id=actor_id,
                    reason=resolved_reason,
                    note=note,
                    archived_as=outcome,
                )
                payload = updated_state
            elif can_archive_request:
                payload = await self._request_archive(
                    prisma=prisma,
                    state=state,
                    contact=contact,
                    actor=actor,
                    actor_id=actor_id,
                    reason=resolved_reason,
                    note=note,
                    archived_as=outcome,
                )
            else:
                raise PipelineServiceError(403, "L'utente non ha i permessi per archiviare il contatto.")

        return ArchiveResult(payload=payload)

    async def approve_archive(
        self,
        *,
        contact_id: str,
        request_id: Optional[str],
        actor: ActorContext,
        note: Optional[str] = None,
        actor_id: str,
    ) -> ArchiveResult:
        if not actor.permissions.approve_archive:
            raise PipelineServiceError(403, "Permessi insufficienti per approvare la richiesta di archiviazione.")

        await self._ensure_actor_exists(self._client, actor_id)

        async with self._client.tx() as prisma:
            archive_request = await self._fetch_pending_request(prisma, contact_id, request_id)
            contact = await prisma.contact.find_unique(where={"id": contact_id})
            if contact is None:
                raise PipelineServiceError(404, "Contatto non trovato.")

            state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PULL}
            )
            if state is None:
                state = await prisma.pipelinestate.find_first(
                    where={"contactId": contact_id, "pipelineType": PipelineType.PUSH}
                )

            request_reason = _coerce_archive_reason(archive_request.reason)

            payload = await self._complete_archive(
                prisma=prisma,
                state=state,
                contact=contact,
                actor=actor,
                actor_id=actor_id,
                archive_request=archive_request,
                approved=True,
                note=note,
                reason=request_reason,
                archived_as=_archived_outcome_from_reason(request_reason),
            )

        return ArchiveResult(payload=payload)

    async def reject_archive(
        self,
        *,
        contact_id: str,
        request_id: Optional[str],
        actor: ActorContext,
        note: Optional[str] = None,
        actor_id: str,
    ) -> ArchiveResult:
        if not actor.permissions.reject_archive:
            raise PipelineServiceError(403, "Permessi insufficienti per rifiutare la richiesta di archiviazione.")

        await self._ensure_actor_exists(self._client, actor_id)

        async with self._client.tx() as prisma:
            archive_request = await self._fetch_pending_request(prisma, contact_id, request_id)
            contact = await prisma.contact.find_unique(where={"id": contact_id})
            if contact is None:
                raise PipelineServiceError(404, "Contatto non trovato.")

            state = await prisma.pipelinestate.find_first(
                where={"contactId": contact_id, "pipelineType": PipelineType.PULL}
            )
            if state is None:
                state = await prisma.pipelinestate.find_first(
                    where={"contactId": contact_id, "pipelineType": PipelineType.PUSH}
                )

            request_reason = _coerce_archive_reason(archive_request.reason)

            await prisma.archiverequest.update(
                where={"id": archive_request.id},
                data={
                    "status": ArchiveRequestStatus.REJECTED,
                    "decidedById": actor.id,
                    "decidedAt": datetime.now(timezone.utc),
                },
            )

            event_type = to_event_code(AuditEventType.ARCHIVE_REJECTED)
            actor_connect_id = getattr(actor, "id", None)

# ANCHOR: AUDITLOG_FIX_BEGIN
            audit_data = {
                "eventType": event_type,
                "payload": {
                    "contactId": contact_id,
                    "requestId": archive_request.id,
                    "decision": "REJECTED",
                    "reason": request_reason.value,
                    "note": note,
                },
            }
            if actor_connect_id:
                audit_data["actor"] = {"connect": {"id": actor_connect_id}}

            logger.info(
                "Creating audit log entry",
                extra={
                    "event_type": event_type,
                    "actor_present": bool(actor_connect_id),
                },
            )

            try:
                audit = await self._create_audit_log(
                    prisma=prisma,
                    event_type=event_type,
                    payload=audit_data["payload"],
                    actor_id=actor_connect_id,
                )
            except ForeignKeyViolationError as exc:
                raise HTTPException(status_code=400, detail="Invalid actor id") from exc
            except prisma_errors.FieldNotFoundError as exc:
                logger.warning("AuditLog schema mismatch: actor relation", exc_info=True)
                raise HTTPException(
                    status_code=500,
                    detail="AuditLog schema mismatch: actor relation",
                ) from exc
# ANCHOR: AUDITLOG_FIX_END

            current_stage = _normalize_stage(state.stageKey) if state else None
            journal_id = await self._create_history(
                contact_id=contact_id,
                action="archive_rejected",
                pipeline=state.pipelineType if state else None,
                from_stage=current_stage,
                to_stage="ARCHIVE_REJECTED",
                note=note,
                actor_id=actor_id,
                prisma=prisma,
                from_pipeline=state.pipelineType if state else None,
                to_pipeline=state.pipelineType if state else None,
            )
            history = await prisma.pipelinehistory.find_unique(where={"id": journal_id})
            if history is None:
                raise PipelineServiceError(500, "Impossibile registrare l'evento di pipeline.")

            payload = {
                "archive_request": _serialize_archive_request(archive_request, status_override="REJECTED"),
                "history_entry": _serialize_history(history),
                "audit_log": _serialize_audit_safe(audit),
                "contact": _serialize_contact(contact),
                "mode": "REJECTION",
                "archived_as": None,
            }
            payload["journal_id"] = journal_id
            record_event(
                event_type="archive_rejected",
                contact_id=contact_id,
                # CODEX: serializza pipeline in modo enum-safe
                from_pipeline=_enum_val(state.pipelineType) if state else None,
                from_stage=current_stage,
                # CODEX: serializza pipeline in modo enum-safe
                to_pipeline=_enum_val(state.pipelineType) if state else None,
                to_stage="ARCHIVE_REJECTED",
                performed_by=actor.id,
                payload=_compact_payload(
                    reason=request_reason.value,
                    note=note,
                    request_id=archive_request.id,
                    # CODEX: serializza pipeline in modo enum-safe
                    pipeline_type=_enum_val(state.pipelineType) if state else None,
                    stage=current_stage,
                ),
            )

        return ArchiveResult(payload=payload)

    async def _archive_immediately(
        self,
        *,
        prisma: Prisma,
        state: PipelineState,
        contact: Contact,
        actor: ActorContext,
        actor_id: str,
        reason: ArchiveReason,
        note: Optional[str],
        archived_as: ArchiveOutcome,
        request_id: Optional[str] = None,
        mode: str = "IMMEDIATE",
    ) -> dict[str, Any]:
        normalized_stage = _normalize_stage(state.stageKey)
        # CODEX: Prisma update_many ritorna int
        updated = await prisma.pipelinestate.update_many(
            where={"id": state.id, "updatedAt": state.updatedAt},
            data={"stageKey": "ARCHIVED"},
        )
        if updated == 0:
            raise PipelineServiceError(409, "Lo stato della pipeline è cambiato, riprovare.")

        updated_state = await prisma.pipelinestate.find_unique(where={"id": state.id})

        action = "archive_success" if archived_as == ArchiveOutcome.SUCCESS else "archive_lost"
        journal_id = await self._create_history(
            contact_id=contact.id,
            action=action,
            pipeline=state.pipelineType,
            from_stage=normalized_stage,
            to_stage="ARCHIVED",
            note=note,
            actor_id=actor_id,
            prisma=prisma,
            from_pipeline=state.pipelineType,
            to_pipeline=state.pipelineType,
        )
        history = await prisma.pipelinehistory.find_unique(where={"id": journal_id})
        if history is None:
            raise PipelineServiceError(500, "Impossibile registrare l'evento di pipeline.")

        updated_contact = await prisma.contact.update(
            where={"id": contact.id},
            data={
                "deletedAt": datetime.now(timezone.utc),
                "isActive": False,
            },
        )

        event_type = to_event_code(AuditEventType.ARCHIVE_APPROVED)
        actor_connect_id = getattr(actor, "id", None)

# ANCHOR: AUDITLOG_FIX_BEGIN
        audit_data = {
            "eventType": event_type,
            "payload": {
                "contactId": contact.id,
                "reason": reason.value,
                "note": note,
                "mode": mode,
                "archivedAs": archived_as.value,
                # CODEX: serializza pipeline in modo enum-safe
                "pipeline": _enum_val(state.pipelineType),
                "fromStage": normalized_stage,
            },
        }
        if actor_connect_id:
            audit_data["actor"] = {"connect": {"id": actor_connect_id}}

        logger.info(
            "Creating audit log entry",
            extra={
                "event_type": event_type,
                "actor_present": bool(actor_connect_id),
            },
        )

        try:
            audit = await self._create_audit_log(
                prisma=prisma,
                event_type=event_type,
                payload=audit_data["payload"],
                actor_id=actor_connect_id,
            )
        except ForeignKeyViolationError as exc:
            raise HTTPException(status_code=400, detail="Invalid actor id") from exc
        except prisma_errors.FieldNotFoundError as exc:
            logger.warning("AuditLog schema mismatch: actor relation", exc_info=True)
            raise HTTPException(
                status_code=500,
                detail="AuditLog schema mismatch: actor relation",
            ) from exc
# ANCHOR: AUDITLOG_FIX_END

        record_event(
            event_type="archive_approved",
            contact_id=contact.id,
            # CODEX: serializza pipeline in modo enum-safe
            from_pipeline=_enum_val(state.pipelineType),
            from_stage=normalized_stage,
            # CODEX: serializza pipeline in modo enum-safe
            to_pipeline=_enum_val(state.pipelineType),
            to_stage="ARCHIVED",
            performed_by=actor.id,
            payload=_compact_payload(
                reason=reason.value,
                note=note,
                mode=mode,
                archived_as=archived_as.value,
                request_id=request_id,
                # CODEX: serializza pipeline in modo enum-safe
                pipeline_type=_enum_val(state.pipelineType),
                stage=normalized_stage,
            ),
        )

        payload = {
            "pipeline_state": _serialize_state(updated_state),
            "history_entry": _serialize_history(history),
            "audit_log": _serialize_audit_safe(audit),
            "contact": _serialize_contact(updated_contact),
            "archive_request": None,
            "mode": "IMMEDIATE",
            "archived_as": archived_as.value,
        }
        payload["journal_id"] = journal_id

        return payload

    async def _request_archive(
        self,
        *,
        prisma: Prisma,
        state: PipelineState,
        contact: Contact,
        actor: ActorContext,
        actor_id: str,
        reason: ArchiveReason,
        note: Optional[str],
        archived_as: ArchiveOutcome,
    ) -> dict[str, Any]:
        normalized_stage = _normalize_stage(state.stageKey)

        archive_request = await prisma.archiverequest.create(
            data={
                "contactId": contact.id,
                "requestedById": actor.id,
                "reason": reason.value,
            }
        )

        journal_id = await self._create_history(
            contact_id=contact.id,
            action="archive_requested",
            pipeline=state.pipelineType,
            from_stage=normalized_stage,
            to_stage="ARCHIVE_REQUESTED",
            note=note,
            actor_id=actor_id,
            prisma=prisma,
            from_pipeline=state.pipelineType,
            to_pipeline=state.pipelineType,
        )
        history = await prisma.pipelinehistory.find_unique(where={"id": journal_id})
        if history is None:
            raise PipelineServiceError(500, "Impossibile registrare l'evento di pipeline.")

        event_type = to_event_code(AuditEventType.ARCHIVE_REQUESTED)
        actor_connect_id = getattr(actor, "id", None)

# ANCHOR: AUDITLOG_FIX_BEGIN
        audit_data = {
            "eventType": event_type,
            "payload": {
                "contactId": contact.id,
                "requestId": archive_request.id,
                "reason": reason.value,
                "note": note,
                # CODEX: serializza pipeline in modo enum-safe
                "pipeline": _enum_val(state.pipelineType),
                "stage": normalized_stage,
                "archivedAs": archived_as.value,
            },
        }
        if actor_connect_id:
            audit_data["actor"] = {"connect": {"id": actor_connect_id}}

        logger.info(
            "Creating audit log entry",
            extra={
                "event_type": event_type,
                "actor_present": bool(actor_connect_id),
            },
        )

        try:
            audit = await self._create_audit_log(
                prisma=prisma,
                event_type=event_type,
                payload=audit_data["payload"],
                actor_id=actor_connect_id,
            )
        except ForeignKeyViolationError as exc:
            raise HTTPException(status_code=400, detail="Invalid actor id") from exc
        except prisma_errors.FieldNotFoundError as exc:
            logger.warning("AuditLog schema mismatch: actor relation", exc_info=True)
            raise HTTPException(
                status_code=500,
                detail="AuditLog schema mismatch: actor relation",
            ) from exc
# ANCHOR: AUDITLOG_FIX_END

        record_event(
            event_type="archive_requested",
            contact_id=contact.id,
            # CODEX: serializza pipeline in modo enum-safe
            from_pipeline=_enum_val(state.pipelineType),
            from_stage=normalized_stage,
            # CODEX: serializza pipeline in modo enum-safe
            to_pipeline=_enum_val(state.pipelineType),
            to_stage="ARCHIVE_REQUESTED",
            performed_by=actor.id,
            payload=_compact_payload(
                reason=reason.value,
                note=note,
                archived_as=archived_as.value,
                request_id=archive_request.id,
                # CODEX: serializza pipeline in modo enum-safe
                pipeline_type=_enum_val(state.pipelineType),
                stage=normalized_stage,
            ),
        )

        payload = {
            "pipeline_state": _serialize_state(state),
            "history_entry": _serialize_history(history),
            "audit_log": _serialize_audit_safe(audit),
            "archive_request": _serialize_archive_request(archive_request),
            "contact": _serialize_contact(contact),
            "mode": "REQUEST",
            "archived_as": archived_as.value,
        }
        payload["journal_id"] = journal_id

        return payload

    async def _complete_archive(
        self,
        *,
        prisma: Prisma,
        state: Optional[PipelineState],
        contact: Contact,
        actor: ActorContext,
        actor_id: str,
        archive_request: ArchiveRequest,
        approved: bool,
        note: Optional[str],
        reason: ArchiveReason,
        archived_as: ArchiveOutcome,
    ) -> dict[str, Any]:
        decision_time = datetime.now(timezone.utc)

        await prisma.archiverequest.update(
            where={"id": archive_request.id},
            data={
                "status": ArchiveRequestStatus.APPROVED if approved else ArchiveRequestStatus.REJECTED,
                "decidedById": actor.id,
                "decidedAt": decision_time,
            },
        )

        if state is None:
            raise PipelineServiceError(422, "Nessuno stato di pipeline disponibile per il contatto.")

        payload = await self._archive_immediately(
            prisma=prisma,
            state=state,
            contact=contact,
            actor=actor,
            actor_id=actor_id,
            reason=reason,
            note=note,
            archived_as=archived_as,
            request_id=archive_request.id,
            mode="APPROVAL",
        )

        payload["archive_request"] = _serialize_archive_request(
            archive_request,
            status_override="APPROVED" if approved else "REJECTED",
            decided_by=actor.id,
            decided_at=decision_time,
        )
        payload["mode"] = "APPROVAL"
        return payload

    async def _fetch_pending_request(
        self,
        prisma: Prisma,
        contact_id: str,
        request_id: Optional[str],
    ) -> ArchiveRequest:
        if request_id:
            archive_request = await prisma.archiverequest.find_first(
                where={
                    "id": request_id,
                    "contactId": contact_id,
                    "status": ArchiveRequestStatus.PENDING,
                }
            )
            if archive_request is None:
                raise PipelineServiceError(404, "Richiesta di archiviazione non trovata o già gestita.")
            return archive_request

        archive_request = await prisma.archiverequest.find_first(
            where={"contactId": contact_id, "status": ArchiveRequestStatus.PENDING},
            order={"createdAt": "desc"},
        )
        if archive_request is None:
            raise PipelineServiceError(404, "Non ci sono richieste di archiviazione pendenti per il contatto.")
        return archive_request


def _normalize_stage(stage: Optional[str]) -> str:
    if not stage:
        return ""
    normalized = " ".join(stage.strip().upper().split())
    return resolve_stage_alias(normalized)


def _compact_payload(**kwargs: object) -> dict[str, object]:
    return {key: value for key, value in kwargs.items() if value is not None}


def _validate_transition_reason(
    *,
    pipeline_key: str,
    from_stage: str,
    to_stage: str,
    reason: Optional[str],
) -> None:
    """Ensure the provided reason complies with the configured catalog for PUSH transitions."""

    if pipeline_key != "PUSH":
        return

    required_catalog_key: Optional[str] = None
    if from_stage == "QUALIFICATI" and to_stage == "PROPOSTA":
        required_catalog_key = "PROPOSTA"
    elif from_stage == "PROPOSTA" and to_stage == "NEGOZIAZIONE":
        required_catalog_key = "PROPOSTA"
    elif to_stage in {"WON", "LOST"}:
        required_catalog_key = to_stage

    if not required_catalog_key:
        return

    allowed_reasons = ADVANCE_REASONS.get(required_catalog_key, [])
    if not reason or reason not in allowed_reasons:
        raise PipelineServiceError(
            422,
            f"Motivazione non valida per la transizione verso {to_stage}.",
        )


def _resolve_archive_reason(outcome: ArchiveOutcome, provided: Optional[str]) -> ArchiveReason:
    if provided:
        return _coerce_archive_reason(provided)
    if outcome == ArchiveOutcome.SUCCESS:
        return ArchiveReason.SUCCESSO_CLIENTE_ATTIVO
    return ArchiveReason.ALTRO


def _archived_outcome_from_reason(reason: ArchiveReason) -> ArchiveOutcome:
    if reason == ArchiveReason.SUCCESSO_CLIENTE_ATTIVO:
        return ArchiveOutcome.SUCCESS
    return ArchiveOutcome.NEGATIVE


def _coerce_archive_reason(value: Optional[str]) -> ArchiveReason:
    if not value:
        return ArchiveReason.ALTRO
    try:
        return ArchiveReason(value)
    except ValueError:
        normalized = value.strip().upper()
        if normalized in _LEGACY_ARCHIVE_REASON_ALIASES:
            return _LEGACY_ARCHIVE_REASON_ALIASES[normalized]
        try:
            return ArchiveReason(normalized)
        except ValueError:
            return ArchiveReason.ALTRO


def _serialize_state(state: PipelineState) -> dict[str, Any]:
    return {
        "id": state.id,
        "contact_id": state.contactId,
        # CODEX: serializza pipeline in modo enum-safe
        "pipeline_type": _enum_val(state.pipelineType),
        "stage_key": state.stageKey,
        "created_at": state.createdAt,
        "updated_at": state.updatedAt,
    }


def _serialize_history(history: PipelineHistory) -> dict[str, Any]:
    return {
        "id": history.id,
        "contact_id": history.contactId,
        # CODEX: serializza pipeline in modo enum-safe
        "from_pipeline": _enum_val(history.fromPipeline) if history.fromPipeline else None,
        "from_stage": history.fromStage,
        # CODEX: serializza pipeline in modo enum-safe
        "to_pipeline": _enum_val(history.toPipeline) if history.toPipeline else None,
        "to_stage": history.toStage,
        "performed_by": history.performedById,
        "note": history.note,
        "at": history.occurredAt,
    }


def _serialize_audit(audit: AuditLog) -> dict[str, Any]:
    return {
        "id": audit.id,
        "actor_id": audit.actorId,
        "event_type": getattr(audit.eventType, "value", audit.eventType),
        "payload": audit.payload,
        "created_at": audit.createdAt,
    }


def _serialize_contact(contact: Contact) -> dict[str, Any]:
    return {
        "id": contact.id,
        "first_name": contact.firstName,
        "last_name": contact.lastName,
        "email": contact.email,
        "is_active": contact.isActive,
        "deleted_at": contact.deletedAt,
    }


def _serialize_archive_request(
    archive_request: ArchiveRequest,
    *,
    status_override: Optional[str] = None,
    decided_by: Optional[str] = None,
    decided_at: Optional[datetime] = None,
) -> dict[str, Any]:
    return {
        "id": archive_request.id,
        "contact_id": archive_request.contactId,
        "requested_by": archive_request.requestedById,
        "reason": archive_request.reason,
        "status": status_override or archive_request.status.value,
        "decided_by": decided_by or archive_request.decidedById,
        "decided_at": decided_at or archive_request.decidedAt,
        "created_at": archive_request.createdAt,
    }


def _serialize_status_history(entry: ContactStatusHistory) -> dict[str, Any]:
    return {
        "id": entry.id,
        "contact_id": entry.contactId,
        "changed_by_user_id": entry.changedByUserId,
        "from_status": entry.fromStatus,
        "to_status": entry.toStatus,
        # CODEX: serializza pipeline in modo enum-safe
        "pipeline_type": _enum_val(entry.pipelineType),
        "stage": entry.stage,
        "note": entry.note,
        "created_at": entry.createdAt,
    }

# === ANCHOR: AUDIT_SERIALIZER_SAFE_BEGIN ===
def _serialize_audit_safe(audit):
    """
    Safe serializer per AuditLog:
    - Se 'audit' è None (audit disabilitato o schema mismatch) ritorna None.
    - Gestisce sia camelCase (actorId, eventType, createdAt) che snake_case (actor_id, event_type, at).
    """
    if audit is None:
        return None

    # prova a leggere le varianti dei campi
    actor_id = getattr(audit, "actorId", getattr(audit, "actor_id", None))
    event_type = getattr(audit, "eventType", getattr(audit, "event_type", None))
    created_at = getattr(audit, "createdAt", getattr(audit, "at", None))

    # _enum_val() esiste già nel file; se event_type è Enum lo converte in string
    return {
        "id": getattr(audit, "id", None),
        "actor_id": actor_id,
        "event_type": _enum_val(event_type),
        "payload": getattr(audit, "payload", None),
        "created_at": created_at,
    }
# === ANCHOR: AUDIT_SERIALIZER_SAFE_END ===
