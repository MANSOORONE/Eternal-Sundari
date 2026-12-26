"""Server-derived RBAC. Caller supplies a validated identity and verified claims."""
from fastapi import HTTPException


def evaluate_admin(db, profile, claims):
    uid = str(profile.get("id") or "")
    if (not uid or profile.get("role") != "admin" or profile.get("account_status") != "active"
            or str(claims.get("sub")) != uid or claims.get("aal") != "aal2"):
        raise HTTPException(403, "Active administrator and MFA verification required.")
    try:
        memberships = (db.table("admin_memberships").select("role_id,status")
                       .eq("profile_id", uid).eq("status", "active").limit(2).execute().data or [])
        if len(memberships) != 1:
            raise HTTPException(403, "Active administrator membership required.")
        rid = memberships[0]["role_id"]
        roles = db.table("admin_roles").select("role_key").eq("id", rid).limit(2).execute().data or []
        if len(roles) != 1:
            raise HTTPException(403, "Administrator role is unavailable.")
        perms = (db.table("admin_role_permissions").select("permission_key")
                 .eq("role_id", rid).execute().data or [])
        return {"id": uid, "role": roles[0]["role_key"], "permissions": sorted({p["permission_key"] for p in perms})}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Administrator authorization is unavailable.") from None


def enforce_permission(access, permission):
    if permission not in access.get("permissions", []):
        raise HTTPException(403, "Administrator permission required.")
    return access
