-- Reference data: grades and subjects.
-- Seeders are idempotent and hold reference data only, per CONVENTIONS.md §4.

INSERT INTO grades (code, name_km, name_en, sort_order) VALUES
    ('grade_7',  'ថ្នាក់ទី៧',  'Grade 7',  7),
    ('grade_8',  'ថ្នាក់ទី៨',  'Grade 8',  8),
    ('grade_9',  'ថ្នាក់ទី៩',  'Grade 9',  9),
    ('grade_10', 'ថ្នាក់ទី១០', 'Grade 10', 10),
    ('grade_11', 'ថ្នាក់ទី១១', 'Grade 11', 11),
    ('grade_12', 'ថ្នាក់ទី១២', 'Grade 12', 12)
ON CONFLICT (code) DO UPDATE
    SET name_km = EXCLUDED.name_km,
        name_en = EXCLUDED.name_en,
        sort_order = EXCLUDED.sort_order,
        updated_at = now();

INSERT INTO subjects (code, name_km, name_en, sort_order) VALUES
    ('khmer',       'ខ្មែរ',        'Khmer',       1),
    ('mathematics', 'គណិតវិទ្យា',   'Mathematics', 2),
    ('physics',     'រូបវិទ្យា',    'Physics',     3),
    ('chemistry',   'គីមីវិទ្យា',   'Chemistry',   4),
    ('biology',     'ជីវវិទ្យា',    'Biology',     5),
    ('history',     'ប្រវត្តិវិទ្យា', 'History',     6),
    ('geography',   'ភូមិវិទ្យា',    'Geography',   7),
    ('english',     'អង់គ្លេស',     'English',     8)
ON CONFLICT (code) DO UPDATE
    SET name_km = EXCLUDED.name_km,
        name_en = EXCLUDED.name_en,
        sort_order = EXCLUDED.sort_order,
        updated_at = now();
