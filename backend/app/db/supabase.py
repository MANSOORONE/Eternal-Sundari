"""
Eternal Sundari — Supabase Database Client
Provides server-side authenticated connection to Supabase PostgreSQL via the Supabase Python SDK.
Privileged credentials (SUPABASE_SECRET_KEY) are kept strictly server-side and never exposed.
"""

import logging
from typing import Optional
from supabase import create_client, Client
from app.core.config import settings

logger = logging.getLogger("eternal_sundari.db")

_supabase_client: Optional[Client] = None


def get_supabase_client() -> Optional[Client]:
    """
    Returns the singleton Supabase client instance using server-side service credentials.
    Returns None if SUPABASE_URL or SUPABASE_SECRET_KEY is not configured.
    """
    global _supabase_client

    if _supabase_client is not None:
        return _supabase_client

    if not settings.is_supabase_configured:
        logger.warning(
            "[Supabase] Credentials not configured (SUPABASE_URL / SUPABASE_SECRET_KEY). "
            "Backend will operate in local catalog mode."
        )
        return None

    try:
        _supabase_client = create_client(
            settings.SUPABASE_URL,
            settings.SUPABASE_SECRET_KEY
        )
        logger.info("[Supabase] Server-side Supabase client initialized successfully.")
        return _supabase_client
    except Exception as e:
        logger.error(f"[Supabase] Failed to initialize Supabase client: {e}")
        return None


def reset_supabase_client() -> None:
    """Resets the cached client instance (useful for testing)."""
    global _supabase_client
    _supabase_client = None
