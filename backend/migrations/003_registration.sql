-- Registration (FR-6): users also have a mobile number, it is optinal in the schema so that 
-- users created before this migration (and by POST /users) stay valid, but two users can never 
-- share one (FR-6.3). Registratons always stores it, in a normalised from (see account-input.js)

ALTER TABLE users ADD COLUMN mobile TEXT;

CREATE UNIQUE INDEX idx_users_mobile ON users (mobile) WHERE mobile IS NOT NULL;
