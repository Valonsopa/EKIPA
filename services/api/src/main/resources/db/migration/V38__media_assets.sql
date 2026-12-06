-- T13: metadata of uploaded files. The bytes live in the configured MediaStorage, never in the database.
CREATE TABLE media_assets (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES users(id),
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('PORTRAIT')),
    content_type VARCHAR(40) NOT NULL,
    byte_size INTEGER NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    background_removed BOOLEAN NOT NULL DEFAULT FALSE,
    storage_key VARCHAR(200) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE UNIQUE INDEX media_assets_one_portrait_idx ON media_assets(owner_user_id, kind);
