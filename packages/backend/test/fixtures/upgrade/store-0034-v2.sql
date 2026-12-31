--
-- PostgreSQL database dump
--


-- Dumped from database version 16.16 (Debian 16.16-1.pgdg13+1)
-- Dumped by pg_dump version 16.16 (Debian 16.16-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_tokens (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    role text NOT NULL,
    token_hash text NOT NULL,
    created_by text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    CONSTRAINT api_tokens_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'editor'::text, 'admin'::text])))
);


--
-- Name: audit; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    duration_ms integer NOT NULL,
    source_id uuid,
    dashboard_id uuid,
    widget_id text,
    text text,
    sql text,
    params jsonb,
    model text,
    prompt_ids jsonb,
    trace_id text,
    actor_id text,
    actor_kind text,
    actor_label text,
    reason text,
    CONSTRAINT audit_kind_check CHECK ((kind = ANY (ARRAY['generate'::text, 'edit'::text, 'run'::text, 'delete'::text, 'chat'::text, 'replace'::text, 'export'::text, 'alert'::text, 'report'::text, 'notify'::text, 'job'::text, 'access'::text, 'settings'::text]))),
    CONSTRAINT audit_reason_check CHECK ((reason = ANY (ARRAY['budget_exceeded'::text, 'query_rejected'::text])))
);


--
-- Name: dashboard_grants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboard_grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    dashboard_id uuid NOT NULL,
    principal_kind text NOT NULL,
    principal_id text NOT NULL,
    principal_label text,
    level text NOT NULL,
    created_by_id text,
    created_by_label text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT dashboard_grants_level_check CHECK ((level = ANY (ARRAY['view'::text, 'edit'::text, 'manage'::text]))),
    CONSTRAINT dashboard_grants_principal_kind_check CHECK ((principal_kind = ANY (ARRAY['user'::text, 'group'::text, 'token'::text])))
);


--
-- Name: dashboard_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboard_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seq bigint NOT NULL,
    dashboard_id uuid NOT NULL,
    role text NOT NULL,
    text text NOT NULL,
    outcome text,
    widget_id text,
    version integer,
    detail jsonb,
    actor_id text,
    actor_kind text,
    actor_label text,
    at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    base_version integer,
    CONSTRAINT dashboard_messages_outcome_check CHECK ((outcome = ANY (ARRAY['changes'::text, 'clarify'::text, 'message'::text, 'propose_remove'::text, 'propose_merge'::text, 'merged'::text, 'propose_rows'::text, 'rows_decided'::text]))),
    CONSTRAINT dashboard_messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))
);


--
-- Name: dashboard_messages_seq_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.dashboard_messages ALTER COLUMN seq ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.dashboard_messages_seq_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: dashboard_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboard_versions (
    dashboard_id uuid NOT NULL,
    version integer NOT NULL,
    reason text NOT NULL,
    document jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    request text,
    widget_id text,
    change jsonb,
    actor_id text,
    actor_kind text,
    actor_label text,
    restored_from integer,
    restored_from_at timestamp with time zone,
    CONSTRAINT dashboard_versions_reason_check CHECK ((reason = ANY (ARRAY['create'::text, 'generate'::text, 'save'::text, 'edit'::text, 'revert'::text, 'merge'::text])))
);


--
-- Name: dashboards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    title text NOT NULL,
    current_version integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    access text DEFAULT 'open'::text NOT NULL,
    owner_id text,
    owner_kind text,
    chat_from_seq bigint,
    layout_revision integer DEFAULT 0 NOT NULL,
    CONSTRAINT dashboards_access_check CHECK ((access = ANY (ARRAY['open'::text, 'restricted'::text]))),
    CONSTRAINT dashboards_owner_kind_check CHECK ((owner_kind = ANY (ARRAY['user'::text, 'token'::text, 'static'::text]))),
    CONSTRAINT dashboards_owner_pair CHECK (((owner_id IS NULL) = (owner_kind IS NULL)))
);


--
-- Name: deliveries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deliveries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    run_id uuid NOT NULL,
    job_id uuid NOT NULL,
    channel text NOT NULL,
    target text NOT NULL,
    event text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    next_attempt_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    lease_owner text,
    lease_until timestamp with time zone,
    error_class text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    sent_at timestamp with time zone,
    http_status integer,
    CONSTRAINT deliveries_channel_check CHECK ((channel = ANY (ARRAY['email'::text, 'webhook'::text]))),
    CONSTRAINT deliveries_http_status_check CHECK (((http_status >= 100) AND (http_status <= 599))),
    CONSTRAINT deliveries_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text, 'blocked'::text, 'dropped'::text])))
);


--
-- Name: job_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_runs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL,
    scheduled_for timestamp with time zone NOT NULL,
    trigger text NOT NULL,
    status text NOT NULL,
    attempts integer DEFAULT 1 NOT NULL,
    error_class text,
    dashboard_version integer,
    outcome jsonb,
    trace_id text,
    started_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT job_runs_status_check CHECK ((status = ANY (ARRAY['ok'::text, 'no_data'::text, 'partial'::text, 'error'::text, 'skipped'::text]))),
    CONSTRAINT job_runs_trigger_check CHECK ((trigger = ANY (ARRAY['scheduled'::text, 'manual'::text])))
);


--
-- Name: job_webhooks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_webhooks (
    job_id uuid NOT NULL,
    destination_id uuid NOT NULL
);


--
-- Name: jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.jobs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    kind text NOT NULL,
    name text NOT NULL,
    dashboard_id uuid NOT NULL,
    widget_id text,
    config jsonb DEFAULT '{}'::jsonb NOT NULL,
    schedule jsonb NOT NULL,
    timezone text DEFAULT 'UTC'::text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    disabled_reason text,
    state text DEFAULT 'ok'::text NOT NULL,
    state_since timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    streak integer DEFAULT 0 NOT NULL,
    failures integer DEFAULT 0 NOT NULL,
    notified_trigger boolean DEFAULT false NOT NULL,
    last_trigger_at timestamp with time zone,
    last_notice_at timestamp with time zone,
    last_value double precision,
    last_checked_at timestamp with time zone,
    last_error_class text,
    anchor_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    next_run_at timestamp with time zone,
    lease_owner text,
    lease_until timestamp with time zone,
    recipients text[] DEFAULT '{}'::text[] NOT NULL,
    created_by_id text,
    created_by_kind text,
    created_by_label text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    created_by_groups text[] DEFAULT '{}'::text[] NOT NULL,
    created_by_role text,
    CONSTRAINT jobs_disabled_reason_check CHECK (((disabled_reason IS NULL) OR (disabled_reason ~ '^[a-z_]{1,40}$'::text))),
    CONSTRAINT jobs_kind_check CHECK ((kind = ANY (ARRAY['alert'::text, 'report'::text]))),
    CONSTRAINT jobs_state_check CHECK ((state = ANY (ARRAY['ok'::text, 'triggered'::text, 'error'::text])))
);


--
-- Name: people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.people (
    id text NOT NULL,
    label text NOT NULL,
    last_seen_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    role text,
    groups text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT people_role_check CHECK ((role = ANY (ARRAY['viewer'::text, 'editor'::text, 'admin'::text])))
);


--
-- Name: row_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.row_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    table_name text NOT NULL,
    column_name text NOT NULL,
    test text NOT NULL,
    value integer DEFAULT 0 NOT NULL,
    kind text NOT NULL,
    actor_id text,
    actor_kind text,
    actor_label text,
    dashboard_id uuid,
    version integer,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT row_rules_kind_check CHECK ((kind = ANY (ARRAY['leave_out'::text, 'keep'::text]))),
    CONSTRAINT row_rules_test_check CHECK ((test = ANY (ARRAY['after_today'::text, 'nines'::text])))
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version integer NOT NULL,
    name text NOT NULL,
    checksum text NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessions (
    sid text NOT NULL,
    person_id text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    actor_kind text DEFAULT 'user'::text NOT NULL
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    id integer NOT NULL,
    include_samples boolean DEFAULT false NOT NULL,
    redact_columns jsonb DEFAULT '[]'::jsonb NOT NULL,
    category_values boolean DEFAULT true NOT NULL,
    quality_signals boolean DEFAULT true NOT NULL,
    rp_logout boolean DEFAULT false NOT NULL,
    CONSTRAINT settings_id_check CHECK ((id = 1))
);


--
-- Name: source_grants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.source_grants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    principal_kind text NOT NULL,
    principal_id text NOT NULL,
    principal_label text,
    level text NOT NULL,
    created_by_id text,
    created_by_label text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT source_grants_level_check CHECK ((level = 'use'::text)),
    CONSTRAINT source_grants_principal_kind_check CHECK ((principal_kind = ANY (ARRAY['user'::text, 'group'::text, 'token'::text])))
);


--
-- Name: sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sources (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    type text NOT NULL,
    config_ciphertext text,
    pg_schema text,
    dataset_id text,
    dataset jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    currency text,
    ca_ciphertext text,
    role_warnings jsonb,
    flavor text,
    access text DEFAULT 'open'::text NOT NULL,
    table_count integer,
    CONSTRAINT sources_access_check CHECK ((access = ANY (ARRAY['open'::text, 'restricted'::text]))),
    CONSTRAINT sources_currency_check CHECK (((currency IS NULL) OR (currency ~ '^[A-Z]{3}$'::text))),
    CONSTRAINT sources_flavor_check CHECK (((flavor IS NULL) OR (flavor = ANY (ARRAY['mysql'::text, 'mariadb'::text])))),
    CONSTRAINT sources_table_count_check CHECK ((table_count >= 0)),
    CONSTRAINT sources_type_check CHECK ((type = ANY (ARRAY['postgres'::text, 'mysql'::text, 'csv'::text])))
);


--
-- Name: store_info; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.store_info (
    key text NOT NULL,
    value text NOT NULL
);


--
-- Name: usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usage (
    kind text NOT NULL,
    key text NOT NULL,
    bucket_start timestamp with time zone NOT NULL,
    amount bigint NOT NULL
);


--
-- Name: value_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.value_rules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    kind text NOT NULL,
    table_name text NOT NULL,
    column_name text NOT NULL,
    name text,
    "values" jsonb NOT NULL,
    actor_id text,
    actor_kind text,
    actor_label text,
    dashboard_id uuid,
    version integer,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    renamed_by_id text,
    renamed_by_kind text,
    renamed_by_label text,
    previous jsonb,
    CONSTRAINT value_rules_check CHECK (((kind <> 'merge'::text) OR (name IS NOT NULL))),
    CONSTRAINT value_rules_kind_check CHECK ((kind = ANY (ARRAY['merge'::text, 'kept'::text])))
);


--
-- Name: webhook_destinations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.webhook_destinations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    url_ciphertext text NOT NULL,
    host text NOT NULL,
    port integer NOT NULL,
    secret_ciphertext text NOT NULL,
    previous_secret_ciphertext text,
    previous_secret_until timestamp with time zone,
    secret_rotated_at timestamp with time zone,
    created_by_id text,
    created_by_kind text,
    created_by_label text,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);


--
-- Data for Name: api_tokens; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: audit; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.audit (id, at, kind, status, duration_ms, source_id, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_id, actor_kind, actor_label, reason) VALUES ('0177b6d2-a77f-413b-b213-d4fec2b4f0de', '2026-11-12 14:08:36.36726+00', 'run', 'ok', 14, 'e2e6f4f3-dec7-44ef-906c-c6a340d9fd64', '1915f88e-c27c-42d9-b6be-e268c5197a6d', 'leads-total', NULL, 'SELECT count(*) AS "lead_count" FROM "crm"."leads" LIMIT $1', '[1]', NULL, NULL, '5efd43e100efe95305efb17521607cbb', 'static', 'static', 'static token', NULL);


--
-- Data for Name: dashboard_grants; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: dashboard_messages; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: dashboard_versions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at, request, widget_id, change, actor_id, actor_kind, actor_label, restored_from, restored_from_at) VALUES ('1915f88e-c27c-42d9-b6be-e268c5197a6d', 1, 'create', '{"title": "CRM overview", "version": 2, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"sort": {"field": "created", "direction": "desc"}, "title": "Recent leads", "columns": [{"type": "text", "field": "name", "label": "Name", "priority": 1}, {"type": "text", "field": "stage", "label": "Stage", "priority": 1}, {"type": "text", "field": "created", "label": "Created", "priority": 1}]}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-12 14:08:36.322656+00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at, request, widget_id, change, actor_id, actor_kind, actor_label, restored_from, restored_from_at) VALUES ('1915f88e-c27c-42d9-b6be-e268c5197a6d', 2, 'save', '{"title": "CRM overview, second save", "version": 2, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"sort": {"field": "created", "direction": "desc"}, "title": "Recent leads", "columns": [{"type": "text", "field": "name", "label": "Name", "priority": 1}, {"type": "text", "field": "stage", "label": "Stage", "priority": 1}, {"type": "text", "field": "created", "label": "Created", "priority": 1}]}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-12 14:08:36.337391+00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at, request, widget_id, change, actor_id, actor_kind, actor_label, restored_from, restored_from_at) VALUES ('1915f88e-c27c-42d9-b6be-e268c5197a6d', 3, 'save', '{"title": "CRM overview, third save", "version": 2, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"sort": {"field": "created", "direction": "desc"}, "title": "Recent leads", "columns": [{"type": "text", "field": "name", "label": "Name", "priority": 1}, {"type": "text", "field": "stage", "label": "Stage", "priority": 1}, {"type": "text", "field": "created", "label": "Created", "priority": 1}]}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-12 14:08:36.349267+00', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);


--
-- Data for Name: dashboards; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.dashboards (id, source_id, title, current_version, updated_at, access, owner_id, owner_kind, chat_from_seq, layout_revision) VALUES ('1915f88e-c27c-42d9-b6be-e268c5197a6d', 'e2e6f4f3-dec7-44ef-906c-c6a340d9fd64', 'CRM overview, third save', 3, '2026-11-12 14:08:36.349267+00', 'open', NULL, NULL, NULL, 0);


--
-- Data for Name: deliveries; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: job_runs; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: job_webhooks; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: jobs; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: people; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: row_rules; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (1, 'baseline', '85e2d725d400c8417334e1480bcf08b05ca54064bd569c30a94eaab8df4b0c37', '2026-11-12 14:08:31.169063+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (2, 'app', '5bdc5d242d79817fe220fe9c575c364e0e87ed8b22ce7480607d59c92de1bf11', '2026-11-12 14:08:31.17186+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (3, 'usage', '7540ee3bc83dca8b7faa596e9029fd2f85664f2d57faf5bc5863196967af5dcd', '2026-11-12 14:08:31.176253+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (4, 'access', 'cfb2eb103c7415db194a7e067fd34df9cc1d70b1d13900c26387927c61188df1', '2026-11-12 14:08:31.17822+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (5, 'version_request', '91370af0599f3d6328cfe812b5a19d02a95dce1d02c519a0dc9df48551bf69b4', '2026-11-12 14:08:31.17973+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (6, 'category_values', '53cf999095cece8f9aad9ed18ae0de9a9efd4df6bc8c409892615b26f2db88b6', '2026-11-12 20:54:50.005051+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (7, 'version_change', '9a029b9abbb1513755c58cfa9ad6cbf57cef0aa477359c6aebc6706089ac0b84', '2026-11-12 21:23:03.081723+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (8, 'version_actor', 'ed99800561698f6eae25e6d11a466d0bba325f21d3c4a6a1276c950504b4fba3', '2026-11-12 22:18:26.497433+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (9, 'source_currency', 'd6771bcc1862a6f3a123ffefea5320a3ebaf4c3b3f9f1e54cc3f35b42009c54a', '2026-11-16 14:41:52.948048+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (10, 'audit_delete', '482c5026fbb6680586999df6fd2e523c71a5fe157743ea499d9ecdfe653c692c', '2026-11-16 15:42:20.817155+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (11, 'dashboard_messages', 'bd357bb48e73bd19d804e7c68b5cf3f248787721e62f8452ee5b56e0cc964a25', '2026-11-17 16:15:39.960725+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (12, 'source_ca', '4eb06e470b32e073274430d2b10d8528bab71ef7bc5629f846ff7ca55170c737', '2026-11-17 16:51:45.797078+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (13, 'audit_replace', 'bd417f67cc616644bb1dd13c85fcd02826b164bc4cdadabf8440a9feb9140ff6', '2026-11-17 18:00:50.083163+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (14, 'audit_export', 'eac897ba1e5558cc0f11fe3b6ffe9b65dd1f5ef1adf29e9b89bf58355458ddf8', '2026-11-17 20:51:24.68645+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (15, 'source_mysql', '679c4e398a0d88b42f99a5759bd8f2a50a7e53a4094557fa9b35fef2e7f8de70', '2026-11-18 08:24:40.428075+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (16, 'alerts_reports', '4cd99e2e9ffbb05cd48f453cb9e5a8a753e290b83d29b05f4ac86b0a0f054362', '2026-11-18 20:35:51.266257+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (17, 'resource_access', '155c85c1c938eef2a6caf13d18e58b9ce17b909ca554c702ab3baa1f9ec53649', '2026-11-19 22:03:43.859046+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (18, 'people_role', '3f38450e77895ea06a058be1ee9712b996d8f8bacf1fcf1ef05cda64e54fcd23', '2026-11-21 18:28:09.206193+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (19, 'version_restored', 'c893c910614c507886cbe7821bd9954ed105e01083a45c1f479bb303979b2e8e', '2026-11-21 22:44:13.538884+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (20, 'quality_signals', '4ec86758d6ea900b3dc7f326f4f29ab6246834f49a0b4ab5acdf5b97759d34cf', '2026-11-27 20:34:22.868475+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (21, 'delivery_http_status', '459cc430cb21456dd69b8a082122bcaa8a319c4c7bd906c9fd0a47f4eb967e96', '2026-12-02 08:06:05.004612+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (22, 'source_table_count', 'a0b5d3eb154a6cc947f2eb21a752934f81f858fbaf1b7b9ddc3d590a64a74a0a', '2026-12-02 11:09:56.840742+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (23, 'audit_reason', 'a6484a51ffb0832b70ebf9e918481f7578cdb7cc9d2360bf5add8c17aca858a8', '2026-12-06 23:27:20.886231+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (24, 'message_base_version', '27991d58587c7471bbe3b982fc0fc10dc61ae4206521d9276a832bfebbe5e57a', '2026-12-07 22:41:18.713595+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (25, 'audit_settings', '774b9e361e4e3288506396e88ddd7e3e129226c210bd490e3eb6b96218014bdd', '2026-12-08 11:23:24.833689+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (26, 'chat_cut', '92b857a26d2f9a06cbfff9f5804474eb4fd66516f04503042246e57bff582a24', '2026-12-09 17:25:35.708961+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (27, 'layout_revision', 'd4091c9378883c265f1e60dac4e0658ae5a4cf55ef61becb419e714225528f9a', '2026-12-11 16:48:48.514704+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (28, 'value_rules', '6ddbc8b8d4db5cac8d6c5b662a32bb00d355f63787d42b0f41b68531ccb7b756', '2026-12-17 20:36:03.128172+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (29, 'rp_logout', '49adaa4691de9cd50ad58b238b47ca4d3908b765168ef760838a95eb0377bab6', '2026-12-19 17:43:33.988263+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (30, 'sessions', '3047ab3d473501d606ba282128a72c1a05793594b4f8f28a690804e0e0afd051', '2026-12-19 22:01:01.111041+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (31, 'token_sessions', '7aa6d5558aa2718bf934293014a66e41173303ae2e4c2b8515c565bde9949ba3', '2026-12-28 11:47:34.064757+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (32, 'value_rule_renamer', 'adfe351f3f65e33ed0b7600477dd42f28d4183e83e2e9dc79f3bccba97c3776d', '2026-12-28 16:35:45.422682+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (33, 'row_rules', 'a3454862bbefa2459967a374dc1e2f99f3c393484c171178939f6dce9c158711', '2026-12-28 17:13:03.8161+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (34, 'value_rule_previous', 'f79b8c3e0cd371ea79948a0a669d8fe78c48010533297db8b303a42bee71cf29', '2026-12-31 17:21:21.022851+00');


--
-- Data for Name: sessions; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.settings (id, include_samples, redact_columns, category_values, quality_signals, rp_logout) VALUES (1, false, '[]', true, true, false);


--
-- Data for Name: source_grants; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: sources; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.sources (id, key, name, type, config_ciphertext, pg_schema, dataset_id, dataset, created_at, currency, ca_ciphertext, role_warnings, flavor, access, table_count) VALUES ('e2e6f4f3-dec7-44ef-906c-c6a340d9fd64', 'crm', 'CRM', 'postgres', 'v1.M_uoumGpKNe4rYzZ.ysp2mVjIzOd6TejLtqs-x0o63kwh28cP-rWAbPEdhGGxiVaggHTbCSAedLUGnc5ZRJx9Gfj5A0auuFfygcatjPXiMrZ0hjZbyPANPA', 'crm', NULL, NULL, '2026-11-12 14:08:36.301615+00', NULL, NULL, NULL, NULL, 'open', NULL);


--
-- Data for Name: store_info; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.store_info (key, value) VALUES ('schema_family', 'paneloom');


--
-- Data for Name: usage; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: value_rules; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: webhook_destinations; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Name: dashboard_messages_seq_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dashboard_messages_seq_seq', 1, false);


--
-- Name: api_tokens api_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_tokens
    ADD CONSTRAINT api_tokens_pkey PRIMARY KEY (id);


--
-- Name: api_tokens api_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_tokens
    ADD CONSTRAINT api_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: audit audit_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit
    ADD CONSTRAINT audit_pkey PRIMARY KEY (id);


--
-- Name: dashboard_grants dashboard_grants_dashboard_id_principal_kind_principal_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_grants
    ADD CONSTRAINT dashboard_grants_dashboard_id_principal_kind_principal_id_key UNIQUE (dashboard_id, principal_kind, principal_id);


--
-- Name: dashboard_grants dashboard_grants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_grants
    ADD CONSTRAINT dashboard_grants_pkey PRIMARY KEY (id);


--
-- Name: dashboard_messages dashboard_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_messages
    ADD CONSTRAINT dashboard_messages_pkey PRIMARY KEY (id);


--
-- Name: dashboard_versions dashboard_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_versions
    ADD CONSTRAINT dashboard_versions_pkey PRIMARY KEY (dashboard_id, version);


--
-- Name: dashboards dashboards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboards
    ADD CONSTRAINT dashboards_pkey PRIMARY KEY (id);


--
-- Name: deliveries deliveries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_pkey PRIMARY KEY (id);


--
-- Name: deliveries deliveries_run_id_target_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_run_id_target_key UNIQUE (run_id, target);


--
-- Name: job_runs job_runs_job_id_scheduled_for_trigger_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_runs
    ADD CONSTRAINT job_runs_job_id_scheduled_for_trigger_key UNIQUE (job_id, scheduled_for, trigger);


--
-- Name: job_runs job_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_runs
    ADD CONSTRAINT job_runs_pkey PRIMARY KEY (id);


--
-- Name: job_webhooks job_webhooks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_webhooks
    ADD CONSTRAINT job_webhooks_pkey PRIMARY KEY (job_id, destination_id);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: people people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.people
    ADD CONSTRAINT people_pkey PRIMARY KEY (id);


--
-- Name: row_rules row_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.row_rules
    ADD CONSTRAINT row_rules_pkey PRIMARY KEY (id);


--
-- Name: row_rules row_rules_source_id_table_name_column_name_test_value_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.row_rules
    ADD CONSTRAINT row_rules_source_id_table_name_column_name_test_value_key UNIQUE (source_id, table_name, column_name, test, value);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (sid);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


--
-- Name: source_grants source_grants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.source_grants
    ADD CONSTRAINT source_grants_pkey PRIMARY KEY (id);


--
-- Name: source_grants source_grants_source_id_principal_kind_principal_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.source_grants
    ADD CONSTRAINT source_grants_source_id_principal_kind_principal_id_key UNIQUE (source_id, principal_kind, principal_id);


--
-- Name: sources sources_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_key_key UNIQUE (key);


--
-- Name: sources sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sources
    ADD CONSTRAINT sources_pkey PRIMARY KEY (id);


--
-- Name: store_info store_info_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.store_info
    ADD CONSTRAINT store_info_pkey PRIMARY KEY (key);


--
-- Name: usage usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usage
    ADD CONSTRAINT usage_pkey PRIMARY KEY (kind, key, bucket_start);


--
-- Name: value_rules value_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.value_rules
    ADD CONSTRAINT value_rules_pkey PRIMARY KEY (id);


--
-- Name: webhook_destinations webhook_destinations_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_destinations
    ADD CONSTRAINT webhook_destinations_name_key UNIQUE (name);


--
-- Name: webhook_destinations webhook_destinations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.webhook_destinations
    ADD CONSTRAINT webhook_destinations_pkey PRIMARY KEY (id);


--
-- Name: audit_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_at_idx ON public.audit USING btree (at DESC, id DESC);


--
-- Name: dashboard_grants_principal_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX dashboard_grants_principal_idx ON public.dashboard_grants USING btree (principal_kind, principal_id);


--
-- Name: dashboard_messages_thread_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX dashboard_messages_thread_idx ON public.dashboard_messages USING btree (dashboard_id, seq);


--
-- Name: deliveries_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deliveries_due_idx ON public.deliveries USING btree (next_attempt_at) WHERE (status = 'pending'::text);


--
-- Name: job_webhooks_destination_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX job_webhooks_destination_idx ON public.job_webhooks USING btree (destination_id);


--
-- Name: jobs_dashboard_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_dashboard_idx ON public.jobs USING btree (dashboard_id);


--
-- Name: jobs_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX jobs_due_idx ON public.jobs USING btree (next_run_at) WHERE enabled;


--
-- Name: sessions_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_expires_idx ON public.sessions USING btree (expires_at);


--
-- Name: sessions_person_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessions_person_idx ON public.sessions USING btree (person_id);


--
-- Name: source_grants_principal_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX source_grants_principal_idx ON public.source_grants USING btree (principal_kind, principal_id);


--
-- Name: usage_bucket_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX usage_bucket_idx ON public.usage USING btree (bucket_start);


--
-- Name: value_rules_source_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX value_rules_source_idx ON public.value_rules USING btree (source_id, table_name, column_name);


--
-- Name: dashboard_grants dashboard_grants_dashboard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_grants
    ADD CONSTRAINT dashboard_grants_dashboard_id_fkey FOREIGN KEY (dashboard_id) REFERENCES public.dashboards(id) ON DELETE CASCADE;


--
-- Name: dashboard_messages dashboard_messages_dashboard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_messages
    ADD CONSTRAINT dashboard_messages_dashboard_id_fkey FOREIGN KEY (dashboard_id) REFERENCES public.dashboards(id) ON DELETE CASCADE;


--
-- Name: dashboard_versions dashboard_versions_dashboard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboard_versions
    ADD CONSTRAINT dashboard_versions_dashboard_id_fkey FOREIGN KEY (dashboard_id) REFERENCES public.dashboards(id) ON DELETE CASCADE;


--
-- Name: dashboards dashboards_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dashboards
    ADD CONSTRAINT dashboards_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE RESTRICT;


--
-- Name: deliveries deliveries_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deliveries
    ADD CONSTRAINT deliveries_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.job_runs(id) ON DELETE CASCADE;


--
-- Name: job_runs job_runs_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_runs
    ADD CONSTRAINT job_runs_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: job_webhooks job_webhooks_destination_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_webhooks
    ADD CONSTRAINT job_webhooks_destination_id_fkey FOREIGN KEY (destination_id) REFERENCES public.webhook_destinations(id) ON DELETE RESTRICT;


--
-- Name: job_webhooks job_webhooks_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_webhooks
    ADD CONSTRAINT job_webhooks_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: jobs jobs_dashboard_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_dashboard_id_fkey FOREIGN KEY (dashboard_id) REFERENCES public.dashboards(id) ON DELETE CASCADE;


--
-- Name: row_rules row_rules_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.row_rules
    ADD CONSTRAINT row_rules_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE CASCADE;


--
-- Name: source_grants source_grants_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.source_grants
    ADD CONSTRAINT source_grants_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE CASCADE;


--
-- Name: value_rules value_rules_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.value_rules
    ADD CONSTRAINT value_rules_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.sources(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


