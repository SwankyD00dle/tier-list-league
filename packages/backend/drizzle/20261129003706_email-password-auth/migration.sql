CREATE TABLE "auth_attempt" (
	"key" text PRIMARY KEY,
	"attempts" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_credential" (
	"user_id" uuid PRIMARY KEY,
	"email" text NOT NULL UNIQUE,
	"password_hash" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "discord_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "email_credential" ADD CONSTRAINT "email_credential_user_id_user_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("user_id") ON DELETE CASCADE;