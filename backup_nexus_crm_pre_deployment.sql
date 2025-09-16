--
-- PostgreSQL database dump
--

\restrict jPNDadgDufsIxcdmbvNgotGo0kSMw81nELcOrfXqtbjfRUPVfZ3nu57JhV6KABN

-- Dumped from database version 15.14
-- Dumped by pg_dump version 15.14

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

--
-- Name: InteractionType; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."InteractionType" AS ENUM (
    'EMAIL_SENT',
    'EMAIL_RECEIVED',
    'CALL_MADE',
    'CALL_RECEIVED',
    'VISIT_PLANNED',
    'VISIT_EXECUTED',
    'PROPOSAL_SENT',
    'NOTE_ADDED',
    'ORDER_PLACED',
    'ECOMMERCE_SESSION'
);


ALTER TYPE public."InteractionType" OWNER TO postgres;

--
-- Name: LeadStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."LeadStatus" AS ENUM (
    'NEW',
    'CONTACTED',
    'QUALIFIED',
    'PROPOSAL_SENT',
    'WON',
    'LOST',
    'NEGOTIATING',
    'FOLLOW_UP'
);


ALTER TYPE public."LeadStatus" OWNER TO postgres;

--
-- Name: OrderSource; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."OrderSource" AS ENUM (
    'MANUAL',
    'FROM_LEAD',
    'ECOMMERCE'
);


ALTER TYPE public."OrderSource" OWNER TO postgres;

--
-- Name: OrderStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."OrderStatus" AS ENUM (
    'PENDING_APPROVAL',
    'APPROVED',
    'PROCESSING',
    'SHIPPED',
    'DELIVERED',
    'INVOICED',
    'CANCELLED'
);


ALTER TYPE public."OrderStatus" OWNER TO postgres;

--
-- Name: ProposalStatus; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public."ProposalStatus" AS ENUM (
    'DRAFT',
    'SENT',
    'VIEWED',
    'NEGOTIATING',
    'ACCEPTED',
    'REJECTED'
);


ALTER TYPE public."ProposalStatus" OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: Contact; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Contact" (
    id text NOT NULL,
    "firstName" text NOT NULL,
    "lastName" text NOT NULL,
    email text NOT NULL,
    phone text,
    company text,
    "ownerId" text NOT NULL,
    "newsletterSubscribed" boolean DEFAULT false NOT NULL,
    "whatsappOptIn" boolean DEFAULT false NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Contact" OWNER TO postgres;

--
-- Name: Interaction; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Interaction" (
    id text NOT NULL,
    type public."InteractionType" NOT NULL,
    date timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notes text,
    outcome text,
    channel text,
    "ownerId" text NOT NULL,
    "contactId" text NOT NULL,
    "leadId" text,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Interaction" OWNER TO postgres;

--
-- Name: Lead; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Lead" (
    id text NOT NULL,
    status public."LeadStatus" DEFAULT 'NEW'::public."LeadStatus" NOT NULL,
    source text,
    "ownerId" text NOT NULL,
    "contactId" text NOT NULL,
    title text NOT NULL,
    value double precision,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Lead" OWNER TO postgres;

--
-- Name: Order; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Order" (
    id text NOT NULL,
    "orderDate" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status public."OrderStatus" DEFAULT 'PENDING_APPROVAL'::public."OrderStatus" NOT NULL,
    "totalValue" double precision NOT NULL,
    source public."OrderSource" DEFAULT 'MANUAL'::public."OrderSource" NOT NULL,
    "ownerId" text NOT NULL,
    "contactId" text NOT NULL,
    "generatedFromLeadId" text,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Order" OWNER TO postgres;

--
-- Name: OrderLine; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."OrderLine" (
    id text NOT NULL,
    quantity integer NOT NULL,
    "unitPrice" double precision NOT NULL,
    "orderId" text NOT NULL,
    "productId" text NOT NULL
);


ALTER TABLE public."OrderLine" OWNER TO postgres;

--
-- Name: Product; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Product" (
    id text NOT NULL,
    sku text NOT NULL,
    name text NOT NULL,
    description text,
    category text,
    price double precision NOT NULL,
    cost double precision,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Product" OWNER TO postgres;

--
-- Name: Proposal; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Proposal" (
    id text NOT NULL,
    version integer NOT NULL,
    status public."ProposalStatus" DEFAULT 'DRAFT'::public."ProposalStatus" NOT NULL,
    value double precision NOT NULL,
    "filePath" text,
    "sentDate" timestamp(3) without time zone,
    "expiresDate" timestamp(3) without time zone,
    "leadId" text NOT NULL,
    "ownerId" text NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Proposal" OWNER TO postgres;

--
-- Name: User; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."User" (
    id text NOT NULL,
    email text NOT NULL,
    password text NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."User" OWNER TO postgres;

--
-- Name: Visit; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."Visit" (
    id text NOT NULL,
    status text NOT NULL,
    "visitDate" timestamp(3) without time zone NOT NULL,
    outcome text,
    "durationMinutes" integer,
    "productsDiscussed" text,
    "nextStep" text,
    notes text,
    "ownerId" text NOT NULL,
    "contactId" text NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Visit" OWNER TO postgres;

--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


ALTER TABLE public._prisma_migrations OWNER TO postgres;

--
-- Data for Name: Contact; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Contact" (id, "firstName", "lastName", email, phone, company, "ownerId", "newsletterSubscribed", "whatsappOptIn", "deletedAt") FROM stdin;
cmephbpav00015xkidghpukdp	Mario	Rossi	mario.rossi@email.com	3331234567	Rossi SRL	cmepgih7p0001qwpncjavrmz2	f	f	\N
cmephpz5n00095xkib1l7k4xd	Luigi	Verdi	luigi.verdi@email.com	3331234325	Verdi SAS	cmepgih7p0001qwpncjavrmz2	f	f	\N
cmera38lf0002y4x4tb9tsg6s	Laura	Neri	laura.neri@email.com	3456789012	Neri Vaping	cmer9yhfq0000y4x4f44e0v11	f	f	\N
cmera56ky0004y4x4rrtcv354	Paolo	Gialli	paolo.gialli@email.com	3277109034	Gialli Vaping	cmer9yhfq0000y4x4f44e0v11	f	f	\N
cmerdp0ft0001jq4om5ialm1q	Anna	Griggi	anna.griggi@svapame.com	3297105622	svapa me	cmer9yhfq0000y4x4f44e0v11	f	f	\N
cmesc6q720001sqbby4fuoy0b	Tony	Salmone	tony.salmone@svapotony.com	3227891232	Svapo Tony srl	cmeqwwwhu00007burod565drn	f	f	\N
cmesce4n90003sqbbb6n0qnbr	Jenny	Lane	jenny.lane@svapolane.com	3239874523	Jenny Vape Lane SAS	cmeqwwwhu00007burod565drn	f	f	2025-08-26 09:28:57.702
\.


--
-- Data for Name: Interaction; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Interaction" (id, type, date, notes, outcome, channel, "ownerId", "contactId", "leadId", "deletedAt") FROM stdin;
\.


--
-- Data for Name: Lead; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Lead" (id, status, source, "ownerId", "contactId", title, value, "deletedAt") FROM stdin;
\.


--
-- Data for Name: Order; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Order" (id, "orderDate", status, "totalValue", source, "ownerId", "contactId", "generatedFromLeadId", "deletedAt") FROM stdin;
\.


--
-- Data for Name: OrderLine; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."OrderLine" (id, quantity, "unitPrice", "orderId", "productId") FROM stdin;
\.


--
-- Data for Name: Product; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Product" (id, sku, name, description, category, price, cost, "deletedAt") FROM stdin;
\.


--
-- Data for Name: Proposal; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Proposal" (id, version, status, value, "filePath", "sentDate", "expiresDate", "leadId", "ownerId", "deletedAt") FROM stdin;
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."User" (id, email, password, "deletedAt") FROM stdin;
cmdzsbsd5000011j6p2cy874e	inarastrategy@gmail.com	$2b$12$/4HI2Di/Yi.BpxRENtBKaO7Tc8zdb1IigybtittXNzNaoq1iCFb8W	\N
cmepgg9v30000qwpnvw3zpchh	gestione.inarastrategy@gmail.com	$2b$12$c4Rbf4osT5iI6eobOoyYOuTo3mpPgP7s4VG3KGUPXD042FFvHrjre	\N
cmepgih7p0001qwpncjavrmz2	venditemarketingtsvapo@gmail.com	$2b$12$l0bbYqLomwk8wo2DrPMyAusp03LVNDYcNND.OPm6stJIZNxz7cHRu	\N
cmeqwwwhu00007burod565drn	test.mvp@example.com	$2b$12$4CFk1FxnQy072hBHazqtwesHD5db/ez/DJ4GVGDfjBmo.as41Xs8i	\N
cmer9yhfq0000y4x4f44e0v11	agente.test@tsvapo.com	$2b$12$uSGfhK/TsXHtEKiROLsKEeKjxGxEFeOfqFDTylIzc9BGmWBcWnH8G	\N
cmerddbdb0000kdzxe3rgdk4a	test.reset@example.com	$2b$12$RVJoipGgxTGX3HAXHVoBo.6WLyimjJxqMdfqjyuooWg.dRh9Ni/BW	\N
\.


--
-- Data for Name: Visit; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public."Visit" (id, status, "visitDate", outcome, "durationMinutes", "productsDiscussed", "nextStep", notes, "ownerId", "contactId", "deletedAt") FROM stdin;
\.


--
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public._prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) FROM stdin;
184db960-e2e1-4075-a98a-02c5dfda0d0e	7a2352785068295a75e49378ba662b44f5688e2e50a27865b30f684a6ef5bf5c	2025-08-05 19:55:39.02623+00	20250805195538_init	\N	\N	2025-08-05 19:55:38.951352+00	1
61b4789c-06af-4045-9d4e-851631132996	fde5c0e56fe64d2aa325f4f79a0bad802cad1ce87851eb61338adb19909deaf1	2025-08-24 08:34:44.030453+00	20250824083443_add_contacts_and_leads	\N	\N	2025-08-24 08:34:43.944241+00	1
46852312-d37d-43ec-94d2-178479d2d2b9	f9183a8cbee2792977c060d4c32ee282d32ba04c973d073ab25af6563b4239ed	2025-08-25 15:20:07.647662+00	20250825152007_add_full_business_logic_schema	\N	\N	2025-08-25 15:20:07.487721+00	1
f06af021-3452-458f-ac0f-5d4b79829657	8c040370a041b009d21bc95d8bb2514fcff6e5dc10c6bdd7602652af48bc74d1	2025-08-25 16:51:33.845002+00	20250825165133_add_final_product_schema	\N	\N	2025-08-25 16:51:33.812866+00	1
8a637a86-d96e-4dbd-8d48-70dc66226efc	b57044b1b2039eefbfdb10b98c050c2b81fe408a2b4f7d9c358f95dec2de9b05	2025-08-26 09:11:54.742251+00	20250826091154_add_soft_delete_feature	\N	\N	2025-08-26 09:11:54.73201+00	1
\.


--
-- Name: Contact Contact_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Contact"
    ADD CONSTRAINT "Contact_pkey" PRIMARY KEY (id);


--
-- Name: Interaction Interaction_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Interaction"
    ADD CONSTRAINT "Interaction_pkey" PRIMARY KEY (id);


--
-- Name: Lead Lead_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_pkey" PRIMARY KEY (id);


--
-- Name: OrderLine OrderLine_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."OrderLine"
    ADD CONSTRAINT "OrderLine_pkey" PRIMARY KEY (id);


--
-- Name: Order Order_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_pkey" PRIMARY KEY (id);


--
-- Name: Product Product_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Product"
    ADD CONSTRAINT "Product_pkey" PRIMARY KEY (id);


--
-- Name: Proposal Proposal_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Proposal"
    ADD CONSTRAINT "Proposal_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: Visit Visit_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Visit"
    ADD CONSTRAINT "Visit_pkey" PRIMARY KEY (id);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: Contact_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX "Contact_email_key" ON public."Contact" USING btree (email);


--
-- Name: Order_generatedFromLeadId_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX "Order_generatedFromLeadId_key" ON public."Order" USING btree ("generatedFromLeadId");


--
-- Name: Product_sku_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX "Product_sku_key" ON public."Product" USING btree (sku);


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: Contact Contact_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Contact"
    ADD CONSTRAINT "Contact_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Interaction Interaction_contactId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Interaction"
    ADD CONSTRAINT "Interaction_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Interaction Interaction_leadId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Interaction"
    ADD CONSTRAINT "Interaction_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES public."Lead"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Interaction Interaction_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Interaction"
    ADD CONSTRAINT "Interaction_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Lead Lead_contactId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Lead Lead_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Lead"
    ADD CONSTRAINT "Lead_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: OrderLine OrderLine_orderId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."OrderLine"
    ADD CONSTRAINT "OrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES public."Order"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: OrderLine OrderLine_productId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."OrderLine"
    ADD CONSTRAINT "OrderLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES public."Product"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Order Order_contactId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Order Order_generatedFromLeadId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_generatedFromLeadId_fkey" FOREIGN KEY ("generatedFromLeadId") REFERENCES public."Lead"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Order Order_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Order"
    ADD CONSTRAINT "Order_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Proposal Proposal_leadId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Proposal"
    ADD CONSTRAINT "Proposal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES public."Lead"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Proposal Proposal_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Proposal"
    ADD CONSTRAINT "Proposal_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Visit Visit_contactId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Visit"
    ADD CONSTRAINT "Visit_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Visit Visit_ownerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."Visit"
    ADD CONSTRAINT "Visit_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict jPNDadgDufsIxcdmbvNgotGo0kSMw81nELcOrfXqtbjfRUPVfZ3nu57JhV6KABN

