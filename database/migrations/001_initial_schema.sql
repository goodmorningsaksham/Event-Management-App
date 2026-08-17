-- ============================================================
-- Astronomy Society Event Management Platform
-- Initial Database Schema
-- Migration: 001_initial_schema.sql
-- ============================================================

-- ── Extensions ───────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Auth Schema Fallback (for vanilla PostgreSQL / Docker compatibility) ─────
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email       TEXT UNIQUE,
    created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
    SELECT NULL::UUID;
$$ LANGUAGE SQL STABLE;

-- ── Enums ─────────────────────────────────────────────────────────────────────

CREATE TYPE user_role AS ENUM (
    'member',
    'admin',
    'super_admin'
);

CREATE TYPE event_status AS ENUM (
    'draft',
    'published',
    'registration_open',
    'registration_closed',
    'ongoing',
    'completed',
    'cancelled'
);

CREATE TYPE event_category AS ENUM (
    'talk',
    'observation',
    'workshop',
    'competition',
    'social',
    'trip',
    'meeting',
    'other'
);

CREATE TYPE booking_status AS ENUM (
    'reserved',     -- seat held (future: payment flow)
    'confirmed',    -- active ticket
    'checked_in',   -- scanned and admitted
    'cancelled',    -- cancelled by user or admin
    'expired',      -- reserved but not confirmed in time
    'reissued'      -- superseded by a new booking
);

CREATE TYPE waitlist_status AS ENUM (
    'waiting',
    'offered',
    'accepted',
    'expired',
    'removed'
);

-- ── Sequence for human-readable ticket numbers ─────────────────────────────
CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START 1000 INCREMENT 1;

-- ── Profiles (extends Supabase auth.users) ────────────────────────────────
CREATE TABLE public.profiles (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email           TEXT NOT NULL UNIQUE,
    full_name       TEXT NOT NULL,
    student_id      TEXT,
    department      TEXT,
    year_of_study   SMALLINT CHECK (year_of_study BETWEEN 1 AND 6),
    avatar_url      TEXT,
    phone           TEXT,
    bio             TEXT,
    role            user_role NOT NULL DEFAULT 'member',
    is_active       BOOLEAN NOT NULL DEFAULT true,
    email_verified  BOOLEAN NOT NULL DEFAULT false,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Events ────────────────────────────────────────────────────────────────────
CREATE TABLE public.events (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title                   TEXT NOT NULL,
    slug                    TEXT NOT NULL UNIQUE,
    description             TEXT,
    short_description       TEXT,
    category                event_category NOT NULL DEFAULT 'other',
    tags                    TEXT[] DEFAULT '{}',
    status                  event_status NOT NULL DEFAULT 'draft',

    -- Location
    location_name           TEXT NOT NULL,
    location_address        TEXT,
    location_url            TEXT,
    is_online               BOOLEAN DEFAULT false,
    online_url              TEXT,

    -- Timing
    starts_at               TIMESTAMPTZ NOT NULL,
    ends_at                 TIMESTAMPTZ NOT NULL,
    registration_opens_at   TIMESTAMPTZ NOT NULL,
    registration_closes_at  TIMESTAMPTZ NOT NULL,
    cancellation_deadline   INTERVAL NOT NULL DEFAULT '24 hours',

    -- Capacity
    capacity                INTEGER NOT NULL CHECK (capacity > 0),
    registered_count        INTEGER NOT NULL DEFAULT 0 CHECK (registered_count >= 0),
    waitlist_count          INTEGER NOT NULL DEFAULT 0 CHECK (waitlist_count >= 0),
    waitlist_enabled        BOOLEAN NOT NULL DEFAULT true,

    -- Display
    is_featured             BOOLEAN NOT NULL DEFAULT false,
    cover_image_url         TEXT,
    gallery_urls            TEXT[] DEFAULT '{}',

    -- Metadata
    created_by              UUID NOT NULL REFERENCES public.profiles(id),
    updated_by              UUID REFERENCES public.profiles(id),
    published_at            TIMESTAMPTZ,
    cancelled_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Constraints
    CONSTRAINT ends_after_starts CHECK (ends_at > starts_at),
    CONSTRAINT registration_window_valid CHECK (registration_closes_at > registration_opens_at),
    CONSTRAINT registered_not_over_capacity CHECK (registered_count <= capacity)
);

-- ── Bookings ─────────────────────────────────────────────────────────────────
CREATE TABLE public.bookings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES public.profiles(id),
    event_id        UUID NOT NULL REFERENCES public.events(id),
    status          booking_status NOT NULL DEFAULT 'confirmed',
    ticket_number   TEXT NOT NULL UNIQUE,
    booked_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    cancelled_at    TIMESTAMPTZ,
    cancel_reason   TEXT,
    cancelled_by    UUID REFERENCES public.profiles(id),
    checked_in_at   TIMESTAMPTZ,
    check_in_by     UUID REFERENCES public.profiles(id),
    notes           TEXT,
    metadata        JSONB DEFAULT '{}'
    -- NOTE: duplicate prevention is enforced by a PARTIAL UNIQUE INDEX below,
    -- not a full UNIQUE constraint, so that cancelled users can re-register.
);

-- ── Tickets ──────────────────────────────────────────────────────────────────
-- Immutable after issuance. One per booking. Reissue creates a new ticket.
CREATE TABLE public.tickets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      UUID NOT NULL UNIQUE REFERENCES public.bookings(id),
    qr_payload      TEXT NOT NULL UNIQUE,   -- HMAC-signed opaque string
    qr_secret_ver   SMALLINT NOT NULL DEFAULT 1,
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    pdf_url         TEXT,
    scan_count      INTEGER NOT NULL DEFAULT 0
);

-- ── Waitlist ─────────────────────────────────────────────────────────────────
CREATE TABLE public.waitlist (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES public.profiles(id),
    event_id    UUID NOT NULL REFERENCES public.events(id),
    position    INTEGER NOT NULL,
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    notified_at TIMESTAMPTZ,
    expires_at  TIMESTAMPTZ,
    status      waitlist_status NOT NULL DEFAULT 'waiting',

    CONSTRAINT unique_waitlist_entry UNIQUE (user_id, event_id)
);

-- ── Notifications ────────────────────────────────────────────────────────────
CREATE TABLE public.notifications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES public.profiles(id),
    type        TEXT NOT NULL,
    title       TEXT NOT NULL,
    body        TEXT,
    data        JSONB DEFAULT '{}',
    read_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Audit Log ────────────────────────────────────────────────────────────────
-- Immutable. No UPDATE or DELETE policies. Append-only.
CREATE TABLE public.audit_log (
    id          BIGSERIAL PRIMARY KEY,
    actor_id    UUID REFERENCES public.profiles(id),
    action      TEXT NOT NULL,          -- e.g. 'booking.cancelled', 'event.published'
    resource    TEXT NOT NULL,          -- e.g. 'booking', 'event'
    resource_id TEXT,                   -- UUID of affected resource
    old_data    JSONB,
    new_data    JSONB,
    ip_address  INET,
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Support Requests ─────────────────────────────────────────────────────────
CREATE TABLE public.support_requests (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES public.profiles(id),
    email       TEXT NOT NULL,
    subject     TEXT NOT NULL,
    body        TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open',
    assigned_to UUID REFERENCES public.profiles(id),
    resolved_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Feedback ─────────────────────────────────────────────────────────────────
CREATE TABLE public.feedback (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES public.profiles(id),
    event_id    UUID REFERENCES public.events(id),
    rating      SMALLINT CHECK (rating BETWEEN 1 AND 5),
    body        TEXT,
    is_public   BOOLEAN DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════════════════════════════
-- INDEXES
-- ═══════════════════════════════════════════════════════════════

-- Events — common query patterns
CREATE INDEX idx_events_status_starts ON public.events(status, starts_at);
CREATE INDEX idx_events_slug ON public.events(slug);
CREATE INDEX idx_events_category ON public.events(category);
CREATE INDEX idx_events_featured ON public.events(is_featured) WHERE is_featured = true;
CREATE INDEX idx_events_created_by ON public.events(created_by);

-- Bookings — critical paths
CREATE INDEX idx_bookings_user ON public.bookings(user_id);
CREATE INDEX idx_bookings_event_status ON public.bookings(event_id, status);
CREATE INDEX idx_bookings_ticket_number ON public.bookings(ticket_number);

-- FIX-SCHEMA-01: Partial unique index instead of full UNIQUE constraint.
-- Prevents duplicate ACTIVE bookings while allowing re-registration after cancellation.
-- A user who cancels can register again; this index won't block them because
-- the cancelled row is excluded from the unique constraint scope.
CREATE UNIQUE INDEX idx_bookings_one_active_per_user_event
    ON public.bookings(user_id, event_id)
    WHERE status NOT IN ('cancelled', 'expired', 'reissued');

-- Tickets — QR scan path must be instant
CREATE UNIQUE INDEX idx_tickets_qr_payload ON public.tickets(qr_payload);
CREATE INDEX idx_tickets_booking ON public.tickets(booking_id);

-- Waitlist — position ordering
CREATE INDEX idx_waitlist_event_position ON public.waitlist(event_id, position)
    WHERE status = 'waiting';

-- Notifications — unread inbox
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, created_at)
    WHERE read_at IS NULL;

-- Audit log — admin queries
CREATE INDEX idx_audit_actor ON public.audit_log(actor_id, created_at DESC);
CREATE INDEX idx_audit_resource ON public.audit_log(resource, resource_id);
CREATE INDEX idx_audit_created ON public.audit_log(created_at DESC);

-- ═══════════════════════════════════════════════════════════════
-- TRIGGERS — auto-update updated_at
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_events_updated_at
    BEFORE UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ═══════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY (RLS)
-- These are the DB-level backstop policies.
-- The application layer also enforces these — defense in depth.
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read their own; admins can read all
CREATE POLICY "profiles_own_read" ON public.profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "profiles_admin_read" ON public.profiles
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
            AND p.role IN ('admin', 'super_admin')
        )
    );

CREATE POLICY "profiles_own_update" ON public.profiles
    FOR UPDATE USING (auth.uid() = id);

-- Events: anyone can read published events; only admins can write
CREATE POLICY "events_public_read" ON public.events
    FOR SELECT USING (status NOT IN ('draft'));

CREATE POLICY "events_admin_all" ON public.events
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
            AND p.role IN ('admin', 'super_admin')
        )
    );

-- Bookings: users can only read their own; all writes go through FastAPI service role
CREATE POLICY "bookings_own_read" ON public.bookings
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "bookings_admin_read" ON public.bookings
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
            AND p.role IN ('admin', 'super_admin')
        )
    );

-- All booking mutations are done by FastAPI using service_role key
-- No direct client inserts/updates allowed
CREATE POLICY "bookings_no_direct_write" ON public.bookings
    FOR INSERT WITH CHECK (false);

-- Tickets: users can only read their own (via booking join)
CREATE POLICY "tickets_own_read" ON public.tickets
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.bookings b
            WHERE b.id = tickets.booking_id
            AND b.user_id = auth.uid()
        )
    );

-- Notifications: own only
CREATE POLICY "notifications_own" ON public.notifications
    FOR ALL USING (auth.uid() = user_id);

-- Audit log: super_admin read only, append-only
CREATE POLICY "audit_super_admin_read" ON public.audit_log
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
            AND p.role = 'super_admin'
        )
    );

-- No updates or deletes on audit_log — ever
CREATE POLICY "audit_no_update" ON public.audit_log
    FOR UPDATE USING (false);

CREATE POLICY "audit_no_delete" ON public.audit_log
    FOR DELETE USING (false);
