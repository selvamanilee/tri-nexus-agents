CREATE TYPE "public"."run_status" AS ENUM('running', 'unapproved', 'approved', 'rejected', 'failed');--> statement-breakpoint
CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"problem_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" "run_status" DEFAULT 'running' NOT NULL,
	"content" text DEFAULT '' NOT NULL,
	"feedback" text,
	"based_on_run_id" uuid,
	"system_prompt" text NOT NULL,
	"user_prompt" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"model" varchar(80),
	"error" text,
	"review_note" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "agent_runs_problem_agent_version_unique" UNIQUE("problem_id","agent_id","version")
);
--> statement-breakpoint
CREATE TABLE "agent_suites" (
	"id" varchar(40) PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"brief_label" varchar(120) NOT NULL,
	"brief_placeholder" text NOT NULL,
	"system_template" text NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"suite_id" varchar(40) NOT NULL,
	"key" varchar(60) NOT NULL,
	"sort_order" integer NOT NULL,
	"group_name" varchar(120),
	"title" varchar(200) NOT NULL,
	"agent_name" varchar(120) NOT NULL,
	"role" varchar(200) NOT NULL,
	"summary" text NOT NULL,
	"short_name" varchar(40) NOT NULL,
	"instructions" text NOT NULL,
	"prompt_version" integer DEFAULT 1 NOT NULL,
	"icon" varchar(40) DEFAULT 'FileText' NOT NULL,
	"tone" varchar(20) DEFAULT 'blue' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agents_suite_key_unique" UNIQUE("suite_id","key")
);
--> statement-breakpoint
CREATE TABLE "problem_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"suite_id" varchar(40) NOT NULL,
	"title" varchar(200) NOT NULL,
	"brief" text NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(320) NOT NULL,
	"name" varchar(120) NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_problem_id_problem_statements_id_fk" FOREIGN KEY ("problem_id") REFERENCES "public"."problem_statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_suite_id_agent_suites_id_fk" FOREIGN KEY ("suite_id") REFERENCES "public"."agent_suites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problem_statements" ADD CONSTRAINT "problem_statements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "problem_statements" ADD CONSTRAINT "problem_statements_suite_id_agent_suites_id_fk" FOREIGN KEY ("suite_id") REFERENCES "public"."agent_suites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_runs_problem_idx" ON "agent_runs" USING btree ("problem_id");--> statement-breakpoint
CREATE INDEX "problem_statements_user_idx" ON "problem_statements" USING btree ("user_id");