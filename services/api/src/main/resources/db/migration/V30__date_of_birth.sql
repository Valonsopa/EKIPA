-- Date of birth of the player, asked at sign-up. Nullable: accounts made before this column have none.
ALTER TABLE player_profiles ADD COLUMN date_of_birth DATE;
