-- Catalog: the Khmer lesson hierarchy served by the API and the AI tutor.
-- source_documents is created here because lessons reference it; ingestion run
-- bookkeeping lives in 000003.

CREATE TABLE grades (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       TEXT        NOT NULL UNIQUE,
    name_km    TEXT        NOT NULL,
    name_en    TEXT        NOT NULL,
    sort_order INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT grades_code_not_blank CHECK (length(btrim(code)) > 0)
);

CREATE TABLE subjects (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code       TEXT        NOT NULL UNIQUE,
    name_km    TEXT        NOT NULL,
    name_en    TEXT        NOT NULL,
    sort_order INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subjects_code_not_blank CHECK (length(btrim(code)) > 0)
);

CREATE TABLE curricula (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    grade_id      BIGINT      NOT NULL REFERENCES grades (id) ON DELETE RESTRICT,
    subject_id    BIGINT      NOT NULL REFERENCES subjects (id) ON DELETE RESTRICT,
    academic_year TEXT        NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT curricula_unique_scope UNIQUE (grade_id, subject_id, academic_year)
);

CREATE INDEX curricula_grade_id_idx ON curricula (grade_id);
CREATE INDEX curricula_subject_id_idx ON curricula (subject_id);

CREATE TABLE chapters (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    curriculum_id BIGINT      NOT NULL REFERENCES curricula (id) ON DELETE CASCADE,
    number        INTEGER     NOT NULL,
    title_km      TEXT        NOT NULL,
    title_en      TEXT        NULL,
    sort_order    INTEGER     NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chapters_unique_number UNIQUE (curriculum_id, number),
    CONSTRAINT chapters_number_positive CHECK (number > 0)
);

CREATE INDEX chapters_curriculum_id_idx ON chapters (curriculum_id);

CREATE TABLE source_documents (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    external_ref     TEXT        NOT NULL UNIQUE,
    title            TEXT        NOT NULL,
    mime_type        TEXT        NOT NULL,
    content_hash     TEXT        NOT NULL,
    last_ingested_at TIMESTAMPTZ NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lessons (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chapter_id         BIGINT      NOT NULL REFERENCES chapters (id) ON DELETE CASCADE,
    number             INTEGER     NOT NULL,
    title_km           TEXT        NOT NULL,
    summary_km         TEXT        NULL,
    source_document_id BIGINT      NULL REFERENCES source_documents (id) ON DELETE SET NULL,
    content_hash       TEXT        NOT NULL DEFAULT '',
    status             TEXT        NOT NULL DEFAULT 'draft',
    sort_order         INTEGER     NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lessons_status_valid CHECK (status IN ('draft', 'published')),
    CONSTRAINT lessons_unique_number UNIQUE (chapter_id, number),
    CONSTRAINT lessons_title_not_blank CHECK (length(btrim(title_km)) > 0)
);

CREATE INDEX lessons_chapter_id_idx ON lessons (chapter_id);
CREATE INDEX lessons_source_document_id_idx ON lessons (source_document_id);
CREATE INDEX lessons_status_idx ON lessons (status);

CREATE TABLE lesson_sections (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lesson_id  BIGINT      NOT NULL REFERENCES lessons (id) ON DELETE CASCADE,
    type       TEXT        NOT NULL,
    heading_km TEXT        NULL,
    body_km    TEXT        NOT NULL,
    sort_order INTEGER     NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lesson_sections_type_valid CHECK (type IN ('text', 'example', 'exercise', 'summary'))
);

CREATE INDEX lesson_sections_lesson_id_idx ON lesson_sections (lesson_id, sort_order);
