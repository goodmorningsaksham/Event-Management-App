"""
Admin Audit Log router — query immutable audit trail.
"""
from fastapi import APIRouter, Query
from app.db.connection import db_pool
from app.dependencies import AdminUser

router = APIRouter()


@router.get("", summary="Get paginated system audit logs")
async def list_audit_logs(
    admin: AdminUser,
    action: str | None = Query(None),
    resource: str | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
):
    """Retrieve immutable audit records for compliance and security forensics."""
    offset = (page - 1) * page_size
    params = []
    where_clauses = []

    if action:
        params.append(action)
        where_clauses.append(f"a.action = ${len(params)}")

    if resource:
        params.append(resource)
        where_clauses.append(f"a.resource = ${len(params)}")

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    rows = await db_pool.fetch(
        f"""
        SELECT
            a.id,
            a.actor_id,
            p.full_name AS actor_name,
            p.email AS actor_email,
            a.action,
            a.resource,
            a.resource_id,
            a.old_data,
            a.new_data,
            a.created_at
        FROM public.audit_log a
        LEFT JOIN public.profiles p ON p.id = a.actor_id
        {where_sql}
        ORDER BY a.created_at DESC
        LIMIT ${len(params)+1} OFFSET ${len(params)+2}
        """,
        *params, page_size, offset,
    )

    total = await db_pool.fetchval(
        f"SELECT COUNT(*) FROM public.audit_log a {where_sql}", *params
    )

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }
