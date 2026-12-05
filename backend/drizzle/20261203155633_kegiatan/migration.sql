CREATE TABLE [event_committee_members] (
	[committee_member_id] uniqueidentifier CONSTRAINT [event_committee_members_committee_member_id_default] DEFAULT (NEWID()),
	[event_id] uniqueidentifier NOT NULL,
	[member_name] nvarchar(100) NOT NULL,
	[committee_role] nvarchar(50) NOT NULL,
	[section] nvarchar(50),
	[phone] nvarchar(20),
	CONSTRAINT [event_committee_members_pkey] PRIMARY KEY([committee_member_id])
);
--> statement-breakpoint
CREATE TABLE [event_registrations] (
	[registration_id] uniqueidentifier CONSTRAINT [event_registrations_registration_id_default] DEFAULT (NEWID()),
	[event_id] uniqueidentifier NOT NULL,
	[reg_code] nvarchar(30) NOT NULL,
	[participant_name] nvarchar(100) NOT NULL,
	[participant_phone] nvarchar(20) NOT NULL,
	[participant_email] nvarchar(150),
	[status] nvarchar(20) NOT NULL CONSTRAINT [event_registrations_status_default] DEFAULT ('TERDAFTAR'),
	[attended] bit NOT NULL CONSTRAINT [event_registrations_attended_default] DEFAULT ((0)),
	[created_at] datetime2 NOT NULL CONSTRAINT [event_registrations_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [event_registrations_pkey] PRIMARY KEY([registration_id]),
	CONSTRAINT [event_registrations_reg_code_key] UNIQUE([reg_code])
);
--> statement-breakpoint
CREATE TABLE [event_reports] (
	[report_id] uniqueidentifier CONSTRAINT [event_reports_report_id_default] DEFAULT (NEWID()),
	[event_id] uniqueidentifier NOT NULL,
	[summary] nvarchar(2000) NOT NULL,
	[realization_amount] decimal(15,2) NOT NULL CONSTRAINT [event_reports_realization_amount_default] DEFAULT ((0)),
	[attachment_path] nvarchar(500),
	[status] nvarchar(20) NOT NULL CONSTRAINT [event_reports_status_default] DEFAULT ('DIAJUKAN'),
	[review_note] nvarchar(500),
	[submitted_by] uniqueidentifier NOT NULL,
	[submitted_at] datetime2 NOT NULL CONSTRAINT [event_reports_submitted_at_default] DEFAULT (SYSUTCDATETIME()),
	[reviewed_by] uniqueidentifier,
	[reviewed_at] datetime2,
	CONSTRAINT [event_reports_pkey] PRIMARY KEY([report_id]),
	CONSTRAINT [event_reports_event_id_key] UNIQUE([event_id])
);
--> statement-breakpoint
CREATE TABLE [events] (
	[event_id] uniqueidentifier CONSTRAINT [events_event_id_default] DEFAULT (NEWID()),
	[period_id] int NOT NULL,
	[event_name] nvarchar(150) NOT NULL,
	[event_type] nvarchar(20) NOT NULL,
	[description] nvarchar(500),
	[location] nvarchar(150),
	[start_at] datetime2 NOT NULL,
	[end_at] datetime2 NOT NULL,
	[pic_name] nvarchar(100) NOT NULL,
	[pic_phone] nvarchar(20),
	[budget] decimal(15,2),
	[quota] int,
	[registration_deadline] date,
	[is_public] bit NOT NULL CONSTRAINT [events_is_public_default] DEFAULT ((0)),
	[program_order] int,
	[status] nvarchar(20) NOT NULL CONSTRAINT [events_status_default] DEFAULT ('DRAFT'),
	[created_by] uniqueidentifier NOT NULL,
	[created_at] datetime2 NOT NULL CONSTRAINT [events_created_at_default] DEFAULT (SYSUTCDATETIME()),
	[updated_at] datetime2,
	CONSTRAINT [events_pkey] PRIMARY KEY([event_id])
);
--> statement-breakpoint
ALTER TABLE [event_committee_members] ADD CONSTRAINT [event_committee_members_event_id_events_event_id_fk] FOREIGN KEY ([event_id]) REFERENCES [events]([event_id]);--> statement-breakpoint
ALTER TABLE [event_registrations] ADD CONSTRAINT [event_registrations_event_id_events_event_id_fk] FOREIGN KEY ([event_id]) REFERENCES [events]([event_id]);--> statement-breakpoint
ALTER TABLE [event_reports] ADD CONSTRAINT [event_reports_event_id_events_event_id_fk] FOREIGN KEY ([event_id]) REFERENCES [events]([event_id]);--> statement-breakpoint
ALTER TABLE [event_reports] ADD CONSTRAINT [event_reports_submitted_by_users_user_id_fk] FOREIGN KEY ([submitted_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [event_reports] ADD CONSTRAINT [event_reports_reviewed_by_users_user_id_fk] FOREIGN KEY ([reviewed_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [events] ADD CONSTRAINT [events_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);--> statement-breakpoint
ALTER TABLE [events] ADD CONSTRAINT [events_created_by_users_user_id_fk] FOREIGN KEY ([created_by]) REFERENCES [users]([user_id]);