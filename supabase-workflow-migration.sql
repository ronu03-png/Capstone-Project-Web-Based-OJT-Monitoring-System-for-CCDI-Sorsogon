-- =========================================================================
-- APPROVAL WORKFLOW MIGRATION
-- Run this in Supabase SQL Editor
-- =========================================================================

-- Add RESUBMITTED status to both approval enums
ALTER TYPE dtr_approval_status ADD VALUE IF NOT EXISTS 'RESUBMITTED';
ALTER TYPE weekly_report_status ADD VALUE IF NOT EXISTS 'RESUBMITTED';

-- DTR workflow columns
ALTER TABLE dtr_records
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Weekly report workflow columns (rejection_reason already exists)
ALTER TABLE weekly_reports
  ADD COLUMN IF NOT EXISTS reviewed_by UUID,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- Split shift: morning = schedule_time_in → schedule_break_start,
-- lunch break = the gap, afternoon = schedule_break_end → schedule_time_out
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS schedule_break_start TEXT,
  ADD COLUMN IF NOT EXISTS schedule_break_end TEXT,
  ADD COLUMN IF NOT EXISTS gmail_address_encrypted TEXT;

-- Afternoon session punches (morning uses the existing time_in/time_out)
ALTER TABLE dtr_records
  ADD COLUMN IF NOT EXISTS pm_time_in TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pm_time_out TIMESTAMPTZ;

-- Refresh Supabase API schema cache
NOTIFY pgrst, 'reload schema';

-- Verified attendance adjustments retain the prior punches and verification details.
ALTER TABLE public.dtr_records
  ADD COLUMN IF NOT EXISTS attendance_adjustments jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(attendance_adjustments) = 'array');
COMMENT ON COLUMN public.dtr_records.attendance_adjustments IS
  'Supervisor verified time adjustments, preserving each prior attendance snapshot, reviewer, timestamp and reason.';

-- Only explicitly classified CCDI offices/departments have Admin-managed calendars.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS is_school_placement boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.companies.is_school_placement IS
  'Explicitly marks CCDI-owned OJT offices or departments whose company holiday calendar administrators may manage. External placements default to false.';
