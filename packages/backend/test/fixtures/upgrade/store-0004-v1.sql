--
-- PostgreSQL database dump
--

-- Dumped from database version 16.9 (Debian 16.9-1.pgdg130+1)
-- Dumped by pg_dump version 16.9 (Debian 16.9-1.pgdg130+1)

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
    CONSTRAINT audit_kind_check CHECK ((kind = ANY (ARRAY['generate'::text, 'edit'::text, 'run'::text])))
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
    CONSTRAINT dashboard_versions_reason_check CHECK ((reason = ANY (ARRAY['create'::text, 'generate'::text, 'save'::text, 'edit'::text, 'revert'::text])))
);


--
-- Name: dashboards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dashboards (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source_id uuid NOT NULL,
    title text NOT NULL,
    current_version integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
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
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    id integer NOT NULL,
    include_samples boolean DEFAULT false NOT NULL,
    redact_columns jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT settings_id_check CHECK ((id = 1))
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
    CONSTRAINT sources_type_check CHECK ((type = ANY (ARRAY['postgres'::text, 'csv'::text])))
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
-- Data for Name: api_tokens; Type: TABLE DATA; Schema: public; Owner: -
--



--
-- Data for Name: audit; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.audit (id, at, kind, status, duration_ms, source_id, dashboard_id, widget_id, text, sql, params, model, prompt_ids, trace_id, actor_id, actor_kind, actor_label) VALUES ('a7db8e67-640e-4e0d-b01b-312324060e8b', '2026-11-09 05:55:12.16639+00', 'run', 'ok', 28, '09b3440d-ee3e-4190-9939-e373cc49110b', 'a413afcb-cef6-4a48-800e-b434d0a513b7', 'leads-total', NULL, 'SELECT count(*) AS "lead_count" FROM "crm"."leads" LIMIT $1', '[1]', NULL, NULL, 'c244a7de562d1a5ff308519e6354b3f5', 'static', 'static', 'static token');


--
-- Data for Name: dashboard_versions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at) VALUES ('a413afcb-cef6-4a48-800e-b434d0a513b7', 1, 'create', '{"title": "CRM overview", "version": 1, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage", "variant": "horizontal"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"title": "Recent leads", "pageSize": 10}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-09 05:55:12.069819+00');
INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at) VALUES ('a413afcb-cef6-4a48-800e-b434d0a513b7', 2, 'save', '{"title": "CRM overview, second save", "version": 1, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage", "variant": "horizontal"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"title": "Recent leads", "pageSize": 10}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-09 05:55:12.101157+00');
INSERT INTO public.dashboard_versions (dashboard_id, version, reason, document, created_at) VALUES ('a413afcb-cef6-4a48-800e-b434d0a513b7', 3, 'save', '{"title": "CRM overview, third save", "version": 1, "widgets": [{"id": "leads-total", "props": {"title": "Leads", "format": "number"}, "query": {"limit": 1, "table": "leads", "source": "crm", "filters": [], "orderBy": [], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": []}, "layout": {"h": 2, "w": 3, "col": 0, "row": 0}, "component": "KpiCard", "confidence": 0.95}, {"id": "leads-per-month", "props": {"title": "Leads per month", "yFormat": "number"}, "query": {"limit": 120, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "month", "dir": "asc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "month", "field": "created_at", "bucket": "month"}]}, "layout": {"h": 4, "w": 9, "col": 3, "row": 0}, "component": "LineChart", "confidence": 0.9}, {"id": "leads-by-stage", "props": {"title": "Leads by stage", "variant": "horizontal"}, "query": {"limit": 20, "table": "leads", "source": "crm", "filters": [{"op": "gte", "field": "created_at", "value": "2026-01-01"}], "orderBy": [{"by": "lead_count", "dir": "desc"}], "measures": [{"agg": "count", "alias": "lead_count"}], "dimensions": [{"alias": "stage", "field": "stage"}]}, "layout": {"h": 3, "w": 6, "col": 0, "row": 4}, "pinned": ["/props/title"], "component": "BarChart", "confidence": 0.85}, {"id": "recent-leads", "props": {"title": "Recent leads", "pageSize": 10}, "query": {"limit": 100, "table": "leads", "source": "crm", "filters": [], "orderBy": [{"by": "created", "dir": "desc"}], "measures": [], "dimensions": [{"alias": "name", "field": "name"}, {"alias": "stage", "field": "stage"}, {"alias": "created", "field": "created_at"}]}, "layout": {"h": 4, "w": 6, "col": 6, "row": 4}, "component": "DataTable", "confidence": 0.8}]}', '2026-11-09 05:55:12.127673+00');


--
-- Data for Name: dashboards; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.dashboards (id, source_id, title, current_version, updated_at) VALUES ('a413afcb-cef6-4a48-800e-b434d0a513b7', '09b3440d-ee3e-4190-9939-e373cc49110b', 'CRM overview, third save', 3, '2026-11-09 05:55:12.127673+00');


--
-- Data for Name: schema_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (1, 'baseline', '85e2d725d400c8417334e1480bcf08b05ca54064bd569c30a94eaab8df4b0c37', '2026-11-09 05:55:11.307782+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (2, 'app', '5bdc5d242d79817fe220fe9c575c364e0e87ed8b22ce7480607d59c92de1bf11', '2026-11-09 05:55:11.316922+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (3, 'usage', '7540ee3bc83dca8b7faa596e9029fd2f85664f2d57faf5bc5863196967af5dcd', '2026-11-09 05:55:11.341348+00');
INSERT INTO public.schema_migrations (version, name, checksum, applied_at) VALUES (4, 'access', 'cfb2eb103c7415db194a7e067fd34df9cc1d70b1d13900c26387927c61188df1', '2026-11-09 05:55:11.354376+00');


--
-- Data for Name: settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.settings (id, include_samples, redact_columns) VALUES (1, false, '[]');


--
-- Data for Name: sources; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.sources (id, key, name, type, config_ciphertext, pg_schema, dataset_id, dataset, created_at) VALUES ('09b3440d-ee3e-4190-9939-e373cc49110b', 'crm', 'CRM', 'postgres', 'v1.57Wswb_EtpTHBNuw.vr3HCo7lh9D4RMKp98EnpHa41ShWF-BjqUhmGxQKdyeDl1yjwp7qY7uoOxTsgI5l_FEpB4gCoeEsRtyqMMbIHeSNoXk1RdgjrV806w', 'crm', NULL, NULL, '2026-11-09 05:55:12.031128+00');


--
-- Data for Name: store_info; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.store_info (key, value) VALUES ('schema_family', 'paneloom');


--
-- Data for Name: usage; Type: TABLE DATA; Schema: public; Owner: -
--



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
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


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
-- Name: audit_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_at_idx ON public.audit USING btree (at DESC, id DESC);


--
-- Name: usage_bucket_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX usage_bucket_idx ON public.usage USING btree (bucket_start);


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
-- PostgreSQL database dump complete
--

