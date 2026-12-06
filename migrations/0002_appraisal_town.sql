-- Existing requests keep an empty public town until explicitly entered by an administrator.
ALTER TABLE appraisal_requests ADD COLUMN town TEXT NOT NULL DEFAULT '';
