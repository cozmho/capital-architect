-- Migration: Add ownerId column to prospects table for IDOR protection
-- This column stores the Clerk user ID who owns the prospect record

-- Add ownerId column (nullable for backward compatibility during migration)
ALTER TABLE prospects ADD COLUMN IF NOT EXISTS owner_id TEXT;

-- Create index for faster lookups on ownerId
CREATE INDEX IF NOT EXISTS idx_prospects_owner_id ON prospects(owner_id);

-- Add foreign key constraint to link to users table (if it exists)
-- This ensures only valid Clerk user IDs can be stored
ALTER TABLE prospects ADD CONSTRAINT IF NOT EXISTS fk_prospects_owner_id
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL;