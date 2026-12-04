-- Preserve existing hashes, dates and sessions. Old links are captured only after validation.
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS token_ciphertext TEXT;
