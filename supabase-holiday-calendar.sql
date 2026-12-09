-- Calendar entries use the existing system_settings table, under ojt-holiday: keys.
-- No company is assumed to close just because a reference holiday is listed.
ALTER TYPE public.dtr_status ADD VALUE IF NOT EXISTS 'HOLIDAY';
